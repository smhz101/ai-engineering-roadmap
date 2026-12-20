# 05. Rate Limits, Retries, and Failure Handling

AI APIs fail more often than your database. Design for it from the start.

## The failure modes

| Failure | Typical signal | Correct response |
|---|---|---|
| Rate limit | 429 with `Retry-After` | Back off, honour the header, queue |
| Overloaded | 429 or 529 | Exponential backoff with jitter, then fallback model |
| Server error | 500, 502, 503 | Retry up to 3 times |
| Timeout | client timeout | Retry once, then fail loudly |
| Context too long | 400 with a specific message | Trim context and retry, do not blind retry |
| Invalid request | 400 | Do not retry. Fix the code. |
| Auth failure | 401, 403 | Do not retry. Alert. |
| Content refusal | 200 with a refusal, or a stop reason | Do not retry the same prompt. Route to a human. |
| Truncated output | `stop_reason: max_tokens` | Raise the limit or continue, do not treat as success |
| Malformed structured output | validation error | Retry with the error fed back, max 2 extra attempts |

The critical distinction: **retryable transport failures** versus **deterministic request failures**. Retrying the second category is pure waste and it is the most common mistake in naive retry wrappers.

## Rate limits in practice

Providers limit on requests per minute and tokens per minute, usually separately, and often per model. You will hit the token limit first on RAG workloads because each request carries a large prompt.

Strategies:

- **Client side token bucket.** Track tokens per minute yourself and queue above the threshold. Cheaper than discovering the limit via 429s.
- **Concurrency cap.** A semaphore around model calls. For batch jobs, 5 to 10 concurrent is usually plenty and keeps you under limits.
- **Queue with a dedicated worker count.** Let the queue depth absorb the burst rather than hammering the API.
- **Spread over time.** For nightly batch jobs, there is no reason to run them all in one minute.

```ts
class TokenBucket {
  private tokens: number;
  private lastRefill = Date.now();

  constructor(private capacity: number, private refillPerSec: number) {
    this.tokens = capacity;
  }

  async take(n: number): Promise<void> {
    for (;;) {
      this.refill();
      if (this.tokens >= n) { this.tokens -= n; return; }
      const needed = n - this.tokens;
      await new Promise((r) => setTimeout(r, (needed / this.refillPerSec) * 1000));
    }
  }

  private refill(): void {
    const elapsed = (Date.now() - this.lastRefill) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerSec);
    this.lastRefill = Date.now();
  }
}
```

## Fallbacks

Have a second path for when the primary model is unavailable.

```ts
async function completeWithFallback(opts: CompleteOptions): Promise<CompleteResult> {
  const chain = [providers.primary, providers.secondary];
  let lastErr: unknown;

  for (const p of chain) {
    try {
      return await withRetry(() => p.complete(opts), { attempts: 2 });
    } catch (err) {
      lastErr = err;
      metrics.increment("llm.fallback", { from: p.name });
    }
  }

  throw lastErr;
}
```

Also define a graceful degradation path for when everything fails. For a support bot, that is a message offering a human handoff, not a stack trace. Decide this with the client during scoping, because "what happens when the AI is down" is a question they should answer, not you.

## Circuit breaker

If the provider is down, stop sending requests for a minute rather than queueing thousands of doomed calls.

```ts
class CircuitBreaker {
  private failures = 0;
  private openedAt = 0;

  constructor(private threshold = 5, private cooldownMs = 60_000) {}

  canCall(): boolean {
    if (this.failures < this.threshold) return true;
    if (Date.now() - this.openedAt > this.cooldownMs) { this.failures = 0; return true; }
    return false;
  }

  recordSuccess(): void { this.failures = 0; }
  recordFailure(): void {
    this.failures++;
    if (this.failures === this.threshold) this.openedAt = Date.now();
  }
}
```

## Idempotency

An AI call that creates a side effect, such as sending an email or refunding an order, must be idempotent. A retried agent step that sends the email twice is a client incident.

Rules:

- Give every tool call an idempotency key and store the result against it.
- Make writes conditional: check whether the action was already performed before performing it.
- Separate the deciding step from the acting step, so you can replay the decision without replaying the action.

## Timeouts

Set them explicitly at every layer: HTTP client, queue job, and user facing request. A reasoning model can legitimately take minutes. A classification call should never take 30 seconds, so a tight timeout there is a useful failure signal.

Suggested starting points:

- classification and extraction: 30s
- standard generation: 60s
- streaming: 300s
- reasoning or long agent runs: queue them, no HTTP timeout at all

## Exercise

1. Write a retry wrapper that correctly distinguishes retryable from non retryable errors, with tests for each row of the table above.
2. Add a token bucket and prove it prevents 429s on a batch of 500 calls.
3. Implement the fallback chain and force the primary to fail, verifying the secondary takes over.
4. Take one tool that has a side effect and make it idempotent. Replay the same call twice and confirm one effect.

## You are done when

- Your retry logic never retries a 400.
- You have a fallback model configured in a real project.
- Every side effecting tool in your agents has an idempotency key.
