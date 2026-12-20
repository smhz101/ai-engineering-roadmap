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

The table as a decision tree, split along that line:

```mermaid
flowchart TD
    E["Call failed or returned a bad result"] --> Q{"Which signal?"}
    subgraph T["Retryable transport failures"]
        RL["Rate limit: 429 with Retry-After"] --> RL1["Back off, honour the header, queue"]
        OV["Overloaded: 429 or 529"] --> OV1["Exponential backoff with jitter, then fallback model"]
        SE["Server error: 500, 502, 503"] --> SE1["Retry up to 3 times"]
        TO["Client timeout"] --> TO1["Retry once, then fail loudly"]
    end
    subgraph D["Deterministic request failures"]
        CT["400: context too long"] --> CT1["Trim context, then retry"]
        IR["400: invalid request"] --> IR1["Do not retry. Fix the code."]
        AU["401 or 403"] --> AU1["Do not retry. Alert."]
        CR["Content refusal"] --> CR1["Do not retry the same prompt. Route to a human."]
        MT["stop_reason: max_tokens"] --> MT1["Raise the limit or continue. Not a success."]
        MS["Structured output fails validation"] --> MS1["Retry with the error fed back, max 2 extra attempts"]
    end
    Q --> RL & OV & SE & TO & CT & IR & AU & CR & MT & MS
```

The last three rows on the deterministic side still lead to another call, but never to the same call: you change the context, the limit, or the prompt first.

> [!IMPORTANT]
> Not every 429 is a rate limit. On Anthropic, a 429 can also mean a spend cap was reached; that one carries no `retry-after` header and keeps failing until access resumes, so check `error.details.error_code` before you back off. Also read the `x-should-retry` header when present: Anthropic's own SDKs follow it over the status code.

## Rate limits in practice

Providers limit on requests per minute and tokens per minute, usually separately, and often per model. You will hit the token limit first on RAG workloads because each request carries a large prompt.

> [!NOTE]
> Anthropic counts input tokens per minute and output tokens per minute as separate limits, and refills them continuously with a token bucket rather than resetting each minute. Cache reads do not count toward the input limit, so prompt caching also raises your effective throughput. OpenAI notes that failed requests can count toward the per minute limit, which is why a tight retry loop makes a 429 storm worse.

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

> [!WARNING]
> `take(n)` loops forever when `n` is larger than `capacity`, because `refill()` never lets `tokens` exceed `capacity`. One unusually large RAG prompt can hang a worker silently. Reject or split requests whose estimated tokens exceed the bucket size before calling `take`. The bucket is also per process, so divide the limit by the number of workers or move the counter into Redis.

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

The chain, including the degradation path described below:

```mermaid
flowchart TD
    A["Request"] --> B["Primary: withRetry, 2 attempts"]
    B -- success --> R["Return result"]
    B -- fails --> C["Count llm.fallback from primary"]
    C --> D["Secondary: withRetry, 2 attempts"]
    D -- success --> R
    D -- fails --> E["Count llm.fallback from secondary"]
    E --> F["Throw last error"]
    F --> G["Graceful degradation, e.g. offer a human handoff"]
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

The states this class moves through:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Closed: recordSuccess resets failures to 0
    Closed --> Closed: recordFailure, failures below threshold
    Closed --> Open: 5th consecutive failure, openedAt = now
    Open --> Open: canCall returns false during the 60s cooldown
    Open --> Closed: canCall after cooldown resets failures to 0
```

> [!NOTE]
> This breaker has no half open state. After the cooldown it resets to fully closed and lets all traffic through, and it takes five fresh failures to open again. The classic pattern (popularised by Release It!, described in Martin Fowler's article below) lets one trial call through first and reopens immediately if it fails, which protects a provider that is still recovering.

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

## From the books

- **Release It!** (Michael T. Nygard, Pragmatic Bookshelf, 2nd ed. 2018), Chapter 5 "Stability Patterns": the original source for timeouts, circuit breakers, bulkheads and fail fast as named patterns. Read it after this module; it explains why each pattern exists in terms of the failure it stops from spreading.
- **Site Reliability Engineering** (Betsy Beyer, Chris Jones, Jennifer Petoff and Niall Richard Murphy, eds., O'Reilly, 2016), Chapter 21 "Handling Overload": adds two ideas this module does not have, client side adaptive throttling and a per client retry budget that stops retries once they become a large share of traffic.
- **Site Reliability Engineering** (same editors), Chapter 22 "Addressing Cascading Failures": shows how naive retries amplify an outage, recommends randomised exponential backoff, and covers deadlines and deadline propagation, which is the reasoning behind setting timeouts at every layer.
- **Designing Data-Intensive Applications** (Martin Kleppmann, O'Reilly, 2017), Chapter 8 "The Trouble with Distributed Systems": explains why a timeout cannot tell you whether the other side failed or is just slow. That is why a timed out side effecting call must be idempotent: it may have succeeded.

## Exercise

1. Write a retry wrapper that correctly distinguishes retryable from non retryable errors, with tests for each row of the table above.
2. Add a token bucket and prove it prevents 429s on a batch of 500 calls.
3. Implement the fallback chain and force the primary to fail, verifying the secondary takes over.
4. Take one tool that has a side effect and make it idempotent. Replay the same call twice and confirm one effect.

## You are done when

- Your retry logic never retries a 400.
- You have a fallback model configured in a real project.
- Every side effecting tool in your agents has an idempotency key.

## References

**Official docs**

- [Claude API errors](https://platform.claude.com/docs/en/api/errors) - every status code with its meaning, the spend cap 429, `x-should-retry`, and the SDK's default retry rules.
- [Rate limits - Claude Platform Docs](https://platform.claude.com/docs/en/api/rate-limits) - RPM, input and output token limits, the token bucket model, and `retry-after`.
- [Rate limits | OpenAI API](https://developers.openai.com/api/docs/guides/rate-limits) - OpenAI's limits and its advice on backoff with jitter.
- [Idempotent requests (Stripe API)](https://docs.stripe.com/api/idempotent_requests) - the clearest public design of idempotency keys, worth copying for side effecting tools.

**Articles and guides**

- [Exponential Backoff and Jitter (AWS Architecture Blog, Marc Brooker)](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/) - why jitter matters, with simulations of the main variants.
- [Timeouts, retries, and backoff with jitter (Amazon Builders' Library, Marc Brooker)](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter) - how Amazon picks timeouts and limits retries so they do not cause overload.
- [Making retries safe with idempotent APIs (Amazon Builders' Library, Malcolm Featonby)](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) - the server side of idempotency, using client request tokens.
- [Circuit Breaker (Martin Fowler)](https://martinfowler.com/bliki/CircuitBreaker.html) - the pattern with the half open state, and a short code example.
