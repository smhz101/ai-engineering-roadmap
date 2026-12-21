# 03. Webhooks, Queues, and Long Running Jobs

AI steps are slow. Everything around them has to be built for that.

## The rule

**Never put a model call in a synchronous request path unless the user is watching it stream.**

Model calls take seconds to minutes. HTTP has timeouts. Webhook senders retry. PHP FPM has a finite worker pool. Put all three facts together and a synchronous AI call is an outage waiting for traffic.

## The standard shape

```mermaid
stateDiagram-v2
    [*] --> pending: webhook accepted and enqueued
    pending --> running: worker claims the job
    running --> completed: output validated
    running --> needs_review: validation failed after retries
    running --> failed: permanent error
    running --> pending: transient provider error, retry with backoff
    needs_review --> completed: a human corrects and approves
    failed --> [*]
    completed --> [*]
    note right of needs_review
        This state is what makes AI
        automation acceptable to a business.
        Never silently drop a failure.
    end note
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

## Queue choices

- **Laravel**: the built in queue with Redis or a database driver. Set `tries`, `backoff`, `timeout`, and implement `failed()`. Use a dedicated queue and worker pool for AI jobs so a backlog of slow model calls does not starve your transactional jobs.
- **Node**: BullMQ with Redis. Concurrency, rate limiting, repeatable jobs, and a dashboard.
- **n8n**: queue mode with worker processes for anything production.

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

The `needs_review` state is what makes AI automation acceptable to a business. The honest promise is not "it is always right", it is "when it is not sure, a person sees it".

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
