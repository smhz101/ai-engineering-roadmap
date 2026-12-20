# 02. Observability and Tracing

When a client says "it gave a wrong answer on Tuesday", you need to be able to open that exact interaction and see everything. Without that you are guessing, and guessing in front of a client is expensive.

## What to capture

For every model call:

```
trace_id, span_id, parent_span_id
conversation_id, user_id, tenant_id
feature, prompt_version, model, provider
system_prompt_hash, input_messages, output
input_tokens, output_tokens, cached_tokens, cost_usd
latency_ms, time_to_first_token_ms
stop_reason, temperature, max_tokens
tool_calls [{ name, arguments, result_summary, latency_ms, error }]
retrieval [{ query, chunk_ids, scores, reranked }]
error, retry_attempt
user_feedback
```

The parent and child span relationship is what lets you see an agent run or a RAG pipeline as a tree rather than a pile of unrelated calls.

One RAG request with a tool call, as a span tree (every node is a row with the same `trace_id`, and each arrow points from a parent span to its child):

```mermaid
flowchart TD
    T["Root span: one conversation turn (trace_id, conversation_id, user_id, tenant_id)"]
    T --> R["Retrieval span (query, chunk_ids, scores, reranked)"]
    R --> R1["Embed query"]
    R --> R2["Vector search"]
    R --> R3["Rerank"]
    T --> L1["LLM call span 1 (model, prompt_version, tokens, cost_usd, latency_ms, stop_reason)"]
    L1 --> TC["Tool call span (name, arguments, result_summary, latency_ms, error)"]
    T --> L2["LLM call span 2: final answer after the tool result"]
    T --> FB["user_feedback attached to the trace"]
```

> [!NOTE]
> If you want to export traces to a standard backend instead of your own table, OpenTelemetry has semantic conventions for generative AI spans (model, token usage, operation names). They are still marked as in development and attribute names have changed between releases, so pin the version you emit and map it to your own column names.

Store the actual prompt and output, subject to the client's data policy. You cannot build evals, debug a complaint, or improve a prompt without real examples. Agree retention and redaction with the client in writing during scoping, and redact personal data at write time rather than hoping nobody queries it.

## Build or buy

**Buy** an LLM observability platform if you want traces, cost dashboards, prompt management, eval integration, and user feedback linking without building them. For a team shipping multiple AI products this pays for itself quickly.

**Build** when data cannot leave the client's infrastructure, or when your needs are simple. A `llm_calls` table, structured logs with a trace ID, and a Grafana or Metabase dashboard covers a lot.

The minimum viable version, which you should have on day one of every project regardless:

```sql
CREATE TABLE llm_calls (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trace_id        uuid NOT NULL,
  parent_span_id  uuid,
  conversation_id uuid,
  user_id         uuid,
  tenant_id       uuid,
  feature         text NOT NULL,
  prompt_version  text NOT NULL,
  model           text NOT NULL,
  input_tokens    integer NOT NULL,
  output_tokens   integer NOT NULL,
  cost_usd        numeric(10,6) NOT NULL,
  latency_ms      integer NOT NULL,
  ttft_ms         integer,
  stop_reason     text,
  error           text,
  attempt         smallint NOT NULL DEFAULT 1,
  payload         jsonb,          -- prompt, output, tool calls, retrieval
  feedback        smallint,       -- -1, 0, 1
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ON llm_calls (trace_id);
CREATE INDEX ON llm_calls (feature, created_at DESC);
CREATE INDEX ON llm_calls (tenant_id, created_at DESC);
```

> [!WARNING]
> `payload jsonb` is where the table grows. A full prompt with retrieved chunks can be tens of kilobytes per row, so a busy feature adds gigabytes a month. Partition by month (or move payloads to object storage keyed by `id`) so the retention job can drop whole partitions instead of running a huge `DELETE` against a live table.

> [!TIP]
> Write the log row off the request path, after the response is sent or through a queue, and never let a failed insert fail the user's request. Observability that can take the feature down is worse than none.

## The dashboards that matter

**Operational**: request rate, error rate, p50 and p95 latency, time to first token, retry rate, rate limit hits.

**Cost**: spend per day, per feature, per tenant, per conversation. Projected month end. Top 10 most expensive conversations, which is where you find the agent that looped 40 times.

**Quality**: feedback rate and ratio, refusal rate, escalation rate, schema failure rate, sampled judge scores.

**Business**: resolution rate, deflection rate for a support bot, time saved, conversations per day. These are the numbers you put in the monthly client report, and they are what justifies the retainer.

## Alerts

Set them on rates and on money, not only on exceptions.

- error rate above a threshold over 5 minutes
- p95 latency above a threshold
- daily spend above a threshold, and a hard monthly cap that degrades the feature rather than continuing to spend
- refusal rate doubling week on week, which usually means retrieval broke
- schema validation failure rate rising, which usually means the provider changed something
- zero traffic on a feature that should have traffic

## Debugging workflow

When a complaint arrives:

1. Find the conversation by user and time.
2. Open the trace. Read the retrieval step: was the right chunk retrieved?
3. If not, the problem is ingestion or retrieval. Check whether the source content even exists in the index.
4. If it was retrieved, read the prompt actually sent. Was the chunk in the context, or truncated out by the budget?
5. Read the output. Was it a hallucination, a refusal, or a formatting failure?
6. Add the case to your eval set before you fix it. Then fix it. Then confirm the eval passes.

Step 6 is the one that stops the bug recurring.

The same workflow as a decision path:

```mermaid
flowchart TD
    A["Step 1: Find the conversation by user and time"] --> B["Step 2: Open the trace and read the retrieval step"]
    B --> C{"Was the right chunk retrieved?"}
    C -->|no| D["Step 3: Ingestion or retrieval problem: check the source content exists in the index"]
    C -->|yes| E["Step 4: Read the prompt actually sent: was the chunk in context, or truncated by the budget?"]
    E --> F{"Step 5: Read the output"}
    F --> F1["Hallucination"]
    F --> F2["Refusal"]
    F --> F3["Formatting failure"]
    D --> G["Step 6: Add the case to the eval set"]
    F1 --> G
    F2 --> G
    F3 --> G
    G --> H["Fix it"]
    H --> I["Confirm the eval passes"]
```

## Privacy

- Redact personal data at write time: emails, phone numbers, card numbers, national IDs. A regex pass plus a named entity pass.

> [!WARNING]
> Redacting `input_messages` is not enough. Personal data also sits in tool call arguments and results, in retrieved chunks, and in the model's output (which often repeats the customer's details back). Run the redaction over the whole `payload`, not just the user's message.

- Set a retention period and actually enforce it with a scheduled delete.
- Scope access to traces. Not everyone on the team needs to read customer conversations.
- Document all of this for the client, because for anything touching EU or UK users it will be asked about.

## From the books

- **Site Reliability Engineering** (Beyer, Jones, Petoff and Murphy, O'Reilly, 2016), Chapter 6 "Monitoring Distributed Systems": introduces the four golden signals (latency, traffic, errors, saturation) and the distinction between symptoms (what is broken) and causes (why). Your alerts should fire on symptoms such as refusal rate and spend, and the trace is where you find the cause.
- **Site Reliability Engineering**, Chapter 4 "Service Level Objectives": how to pick a small set of indicators and targets that users actually feel. Useful when you turn the threshold alerts above into agreed numbers you can put in a client contract.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 10 "AI Engineering Architecture and User Feedback": has sections on monitoring and observability for AI systems and on designing and extracting user feedback, including the limits of feedback signals like thumbs up and down.
- **Designing Machine Learning Systems** (Chip Huyen, O'Reilly, 2022), Chapter 8 "Data Distribution Shifts and Monitoring": separates software failures from ML specific failures and covers monitoring versus observability. The distribution shift material explains why quality can drift while every request still returns 200.

## Exercise

1. Add the `llm_calls` table and instrument every call in a real project, including trace and parent span IDs.
2. Build a trace viewer that renders one conversation as a tree with retrieval and tool steps visible.
3. Build the four dashboards. Use real data, even a week of it.
4. Set up the alerts, including the hard spend cap with graceful degradation.
5. Implement redaction and a retention job.
6. Run the debugging workflow on a real complaint, end to end, including adding the eval case.

## You are done when

- You can answer "what happened in this conversation" in under two minutes.
- You have a spend cap that degrades rather than overspends.
- Your monthly client report is generated from your own dashboards.

## References

**Specifications**

- [Semantic Conventions for Generative AI (open-telemetry/semantic-conventions-genai)](https://github.com/open-telemetry/semantic-conventions-genai) - the current home of the OpenTelemetry spans, metrics, and events conventions for model calls.
- [OpenTelemetry for Generative AI](https://opentelemetry.io/blog/2024/otel-generative-ai/) - the OpenTelemetry project's introduction to how traces, metrics, and events apply to model calls.

**Official docs**

- [AI Observability & Application Tracing](https://langfuse.com/docs/observability/overview) - Langfuse's overview of traces with nested observations for LLM calls, retrieval, and tool steps; a good model of what a bought platform gives you.

**Articles and guides**

- [Chapter 6 - Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/) - free online chapter of the Google SRE book on golden signals, symptoms versus causes, and alerts a human should act on.
- [A Field Guide to Rapidly Improving AI Products](https://hamel.dev/blog/posts/field-guide/) - Hamel Husain on error analysis and building a simple custom trace viewer, which is exercise 2 of this module.
