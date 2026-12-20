# 03. Webhooks, Queues, and Long Running Jobs

AI steps are slow. Everything around them has to be built for that.

## The rule

**Never put a model call in a synchronous request path unless the user is watching it stream.**

Model calls take seconds to minutes. HTTP has timeouts. Webhook senders retry. PHP FPM has a finite worker pool. Put all three facts together and a synchronous AI call is an outage waiting for traffic.

## The standard shape

The inbound side does only cheap, fast work; everything slow happens in the worker:

```mermaid
sequenceDiagram
    participant C as Sender
    participant H as Inbound handler
    participant DB as Jobs table
    participant Q as Queue
    participant W as Worker
    participant M as Model
    C->>H: Webhook, form, upload, or schedule
    H->>H: Validate and authenticate
    H->>DB: Deduplicate by idempotency key
    H->>DB: Persist the job as pending
    H-->>C: ACK immediately
    H->>Q: Enqueue the job ID
    Q->>W: Deliver
    W->>DB: Claim the job
    W->>M: Run the AI work
    M-->>W: Result
    W->>DB: Persist the result
    W-->>C: Notify by webhook out, email, websocket, or channel message
    W->>DB: Mark complete
```

The job record in your own database is the important part. It gives you status for a polling client, a retry target, an audit trail, and a place to attach cost.

```sql
CREATE TABLE ai_jobs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text UNIQUE NOT NULL,
  type          text NOT NULL,
  status        text NOT NULL DEFAULT 'pending',  -- pending|running|completed|failed|needs_review
  input         jsonb NOT NULL,
  output        jsonb,
  error         text,
  attempts      integer NOT NULL DEFAULT 0,
  cost_usd      numeric(10,6) NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  started_at    timestamptz,
  completed_at  timestamptz
);
```

> [!TIP]
> Let several workers claim jobs from this table without stepping on each other: `UPDATE ai_jobs SET status = 'running', started_at = now(), attempts = attempts + 1 WHERE id = (SELECT id FROM ai_jobs WHERE status = 'pending' ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *;`. `SKIP LOCKED` is what Postgres recommends for queue like tables. And because the row is written before the ACK, a small sweeper that re-enqueues `pending` jobs older than a minute recovers anything lost between the ACK and the enqueue.

## Webhook hygiene

Every inbound webhook needs the same five things:

1. **Signature verification.** Reject anything unsigned or mismatched. Use a constant time comparison.
2. **Timestamp check.** Reject anything older than a few minutes, to limit replay.
3. **Deduplication** by the sender's event ID, with a TTL.
4. **Immediate acknowledgement**, before any real work.
5. **Size limits** on the payload.

```ts
import { createHmac, timingSafeEqual } from "node:crypto";

function verify(rawBody: Buffer, signature: string, secret: string): boolean {
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
```

Note that you need the raw body, not the parsed JSON. Configure your framework to preserve it on webhook routes or signature verification will fail in ways that are annoying to debug.

> [!WARNING]
> This `verify` signs the body only, so the timestamp check in item 2 proves nothing: an attacker who captured one valid request can replay the same body with a fresh timestamp header. Senders that defend against replay put the timestamp inside the signed string (Slack signs `v0:timestamp:body`, Stripe signs `timestamp.body`); verify against that exact string. Many senders also prefix the hex digest (`v0=`, `sha256=`), so strip the prefix before comparing.

## Queue choices

- **Laravel**: the built in queue with Redis or a database driver. Set `tries`, `backoff`, `timeout`, and implement `failed()`. Use a dedicated queue and worker pool for AI jobs so a backlog of slow model calls does not starve your transactional jobs.
- **Node**: BullMQ with Redis. Concurrency, rate limiting, repeatable jobs, and a dashboard.
- **n8n**: queue mode with worker processes for anything production.

> [!WARNING]
> In Laravel, a job's `timeout` must be lower than the connection's `retry_after`, or the queue hands the job to a second worker while the first is still running. The Redis connection's `retry_after` defaults to 90 seconds in `config/queue.php`, so a 120 second document extraction on default settings gets processed, and billed, twice. Give AI jobs their own connection with a longer `retry_after`.

> [!NOTE]
> In n8n, the Webhook node's response mode decides whether the caller waits. "Immediately" returns "Workflow got started" at once; "When Last Node Finishes" holds the HTTP request open for the whole run, which is the synchronous AI call this module warns against. For a custom immediate reply, put a Respond to Webhook node before the AI step. Payloads above 16 MB are rejected unless you raise `N8N_PAYLOAD_SIZE_MAX` on a self hosted instance.

Separate queues by latency class. A 90 second document extraction and a 2 second notification should not share workers.

## Long running jobs and progress

For jobs taking minutes, give the client visibility:

- **Polling**: simplest. A status endpoint returning the job record. Fine for most cases.
- **Server Sent Events**: push status updates. Better experience, more infrastructure.
- **Websockets**: when you also need bidirectional interaction.
- **Webhook callback**: when the consumer is another system rather than a browser.

Include a progress field for multi stage jobs, such as `{"stage":"extracting","step":3,"of":7}`. Clients and client stakeholders both value this more than you expect.

## Scheduled and batch work

Plenty of AI automation is a nightly job rather than a request: reindex documents, score yesterday's leads, summarise the week's tickets.

- Spread the work rather than firing it all at once, to stay under rate limits.
- Use the provider's batch API where latency does not matter, for a large discount.
- Make every batch job resumable. A job that fails at item 4,800 of 5,000 must not restart from zero.
- Record a run summary: items processed, items failed, total cost, duration. This becomes your monthly client report.

## Failure handling

| Failure | Handling |
|---|---|
| Transient provider error | Retry with backoff, same job |
| Invalid model output | Retry with the error fed back, max 2 extra attempts |
| Validation failure after retries | Move to `needs_review`, notify a human, do not silently drop |
| Permanent error, such as a corrupt file | Mark failed with a clear reason, notify |
| Budget exceeded | Pause the queue, alert, do not keep spending |

Put together, the `status` column moves through these states:

```mermaid
stateDiagram-v2
    [*] --> pending: persisted on arrival
    pending --> running: worker claims the job
    running --> completed: result persisted
    running --> pending: transient provider error, retry with backoff
    running --> pending: invalid model output, retry with the error fed back, max 2 extra
    running --> needs_review: validation still failing after retries
    running --> failed: permanent error, such as a corrupt file
    note right of pending
        Budget exceeded pauses the whole queue.
        Jobs wait here until it is resumed.
    end note
    completed --> [*]
    needs_review --> [*]: a human is notified and handles it
    failed --> [*]: clear reason recorded, notify
```

The `needs_review` state is what makes AI automation acceptable to a business. The honest promise is not "it is always right", it is "when it is not sure, a person sees it".

## From the books

- **Designing Data-Intensive Applications** (Martin Kleppmann, O'Reilly, 2017), Chapter 11 "Stream Processing": compares message brokers with log based queues and explains acknowledgement, redelivery, and why at least once delivery forces idempotent consumers. The `idempotency_key` column is the practical answer to that chapter's problem.
- **Release It!** (Michael T. Nygard, Pragmatic Bookshelf, 2nd ed. 2018), Chapter 4 "Stability Antipatterns": integration points, blocked threads, and slow responses are the named failure modes behind "never put a model call in a synchronous request path". It explains how one slow dependency exhausts a worker pool and takes down unrelated requests.
- **Release It!** (Michael T. Nygard, Pragmatic Bookshelf, 2nd ed. 2018), Chapter 5 "Stability Patterns": bulkheads are the formal name for separate queues per latency class, and the chapter's timeouts and circuit breakers belong on every provider call your workers make.

## Exercise

1. Build the job table, webhook handler with all five hygiene items, queue, and worker for one real integration.
2. Add a status endpoint and a progress field, and build a minimal UI that polls it.
3. Implement the `needs_review` path and a simple review queue a non technical person could use.
4. Build a resumable batch job over 1,000 items. Kill it halfway and resume it.
5. Add a budget check that pauses the queue, and test it.

## You are done when

- No model call in your code runs inside a synchronous request unless it is streaming to a watching user.
- Every AI job has an idempotency key, a status, a cost, and a review path.
- Your batch jobs are resumable and produce a run summary.

## References

**Official docs**

- [Receive Stripe events in your webhook endpoint](https://docs.stripe.com/webhooks) - a mature sender's rules: quick 2xx, duplicate events, no ordering guarantee, signed timestamps, and a 5 minute tolerance.
- [Webhook](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/) - n8n response modes, authentication options, and the payload size limit.
- [Respond to Webhook](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.respondtowebhook/) - controlling exactly when and what an n8n webhook answers.
- [Queues](https://laravel.com/docs/12.x/queues) - Laravel's `tries`, `backoff`, `timeout`, `failed()`, and the `retry_after` rule.
- [Idempotent jobs](https://docs.bullmq.io/patterns/idempotent-jobs) - BullMQ's guidance on jobs that are safe to run twice after a worker crash.
- [SELECT](https://www.postgresql.org/docs/current/sql-select.html) - the locking clause, including `FOR UPDATE SKIP LOCKED` for queue like tables.
- [Batch processing](https://platform.claude.com/docs/en/build-with-claude/batch-processing) - Anthropic's Message Batches API at half price, with most batches finishing within an hour and a 24 hour limit.

**Articles and guides**

- [Designing robust and predictable APIs with idempotency](https://stripe.com/blog/idempotency) - Brandur Leach on idempotency keys, retries, and backoff from the sender's side.
