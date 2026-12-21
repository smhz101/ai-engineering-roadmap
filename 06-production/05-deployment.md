# 05. Deployment and Architecture

How an AI feature sits in a real system, and how it gets to production without surprises.

## Reference architecture

```mermaid
flowchart TD
    CL[Client] --> GW["API gateway: auth, rate limit, request id"]
    GW --> APP["Application: domain, auth, permissions, business data"]
    APP --> AI["AI service: streaming, agents, retrieval"]
    APP --> Q[Queue]
    APP --> VDB[("Vector store, pgvector")]
    Q --> W["Workers: batch and long running"]
    AI --> VDB
    AI --> P[Primary model provider]
    W --> P
    P -. on failure .-> P2[Secondary provider]
    AI --> OBS[("Traces, usage, cost")]
    W --> OBS
```

Key boundaries:

- **The application owns identity and permissions.** The AI service never decides who someone is.
- **The AI service is stateless** apart from caches. All durable state is in the database.
- **Workers are separate from the API.** A backlog of slow jobs must not affect request latency.
- **The browser never talks to a model provider.** Ever.

> [!WARNING]
> In Next.js, any environment variable prefixed `NEXT_PUBLIC_` is inlined into the JavaScript bundle sent to the browser (the same goes for `VITE_` in Vite). A provider key under that prefix is public the moment you deploy, whatever the rest of your architecture looks like.

## Deployment choices

**Monolith with AI inside.** Simplest. Right for a Laravel or Node app with a few AI features and modest load. Watch the worker pool for streaming.

**Separate AI service.** Right when you have streaming at scale, agents, a vector index, or you want to reuse the service across client projects. This is my default for agency work, because the service becomes an asset rather than a per project cost.

**Serverless functions.** Appealing for sporadic load. Watch for: execution duration limits that a long agent run exceeds, cold starts on the critical path, streaming support, and the cost of keeping a connection open while a model generates. Workable, with care.

**Fully managed platform.** Fastest, least control, per seat or per call pricing. Reasonable for a client who wants an outcome and not an architecture.

## Environments

- **Separate API keys per environment.** A development key with a low spend cap is a safety feature.
- **Separate vector indexes.** Never develop against the production index.
- **Seeded test data** that does not contain real customer information.
- **A staging environment that uses the real model.** Testing with a mock model and shipping to the real one is how you discover prompt problems in production.

## Secrets

- Secrets manager or environment variables injected at runtime. Never in the repository, never in a client's CMS options table.
- Rotate on a schedule and on staff change.
- Scope keys per project, so a leak is contained.
- Set spend limits on the provider side as well as in your code. Two independent caps.

## Rollout

Prompt and model changes are code changes and need the same discipline.

- **Version prompts** and log which version produced each output.
- **Canary.** Route a small percentage of traffic to the new prompt, compare quality and cost metrics, then ramp.
- **Feature flags** on AI features, so you can disable one instantly without a deploy. This is the single most valuable operational control you can have: when a client reports something wrong at 9pm, you turn it off and fix it properly in the morning.
- **A kill switch** that degrades to a human handoff message rather than erroring.

The rollout of a new prompt version, with the flag as the way out:

```mermaid
flowchart TD
    A["New prompt version, logged with its version ID"] --> B["Canary: route a small percentage of traffic to it"]
    B --> C{"Quality and cost metrics as good as the current version?"}
    C -->|yes| D["Ramp up traffic"]
    C -->|no| E["Stop the canary, keep the current version"]
    D --> F["New version serves all traffic"]
    K["Client reports a problem at 9pm"] --> L["Flip the feature flag off, no deploy"]
    L --> M["Kill switch shows a human handoff message"]
    M --> N["Fix it properly in the morning"]
```

> [!TIP]
> A kill switch only works without a deploy if the flag is read at request time (from the database, a cache with a short expiry, or a flag service). In Laravel, a value read from `.env` through `config()` is frozen by `php artisan config:cache` until the next cache rebuild, which in practice means the next deploy.

## Capacity and rate limits

Your provider rate limits are your real capacity ceiling. Know them, monitor your usage against them, and request increases before you need them, since approval is not instant.

Plan for the backlog case: what happens when you are rate limited and 500 jobs are queued? The answer should be "they process more slowly" and not "they all fail".

> [!IMPORTANT]
> Not every 429 means "wait and retry". On Anthropic's API, a 429 caused by hitting your spend limit carries no `retry-after` header and keeps failing until access resumes. Treat a 429 without `retry-after` as a stop condition that pauses the queue and alerts you, or the backlog retries forever.

> [!WARNING]
> In Laravel, a job's `timeout` must be shorter than the queue connection's `retry_after`. If a slow model call runs past `retry_after`, the job is released and picked up by a second worker while the first is still running, so you pay for the call twice and any side effect (an email, a CRM update) happens twice.

## Data and compliance

Agree these with the client in writing, during scoping:

- Where data is processed, and in which jurisdictions
- Whether the provider may train on it, which for business tiers is normally no, and get it in writing
- Retention of prompts, outputs, and traces
- Redaction policy
- Deletion on request, including from your traces and your vector index
- Subprocessor disclosure, since the model provider is a subprocessor and the client's own privacy policy may need updating

For clients serving EU or UK customers this is not optional, and being the supplier who raises it first is a credibility advantage.

## Runbook

Write one per project. Contents:

- How to disable the AI feature
- How to find a conversation by user and time
- What each alert means and the first action for it
- How to reindex the corpus and how long it takes
- Provider status page links
- Escalation contacts
- Known failure modes and their fixes

Hand it to the client with the project. It is also what makes a support retainer deliverable rather than ad hoc.

## From the books

- **Release It!** (Michael T. Nygard, Pragmatic Bookshelf, 2nd ed. 2018), Chapter 5 "Stability Patterns": timeouts, circuit breakers, bulkheads, fail fast, shed load, create back pressure, and the governor. A model provider is a slow, rate limited integration point, and these patterns are how you stop it taking your application down with it.
- **Designing Machine Learning Systems** (Chip Huyen, O'Reilly, 2022), Chapter 9 "Continual Learning and Test in Production": the test in production part covers shadow deployment, A/B testing, canary release, interleaving experiments, and bandits. Shadow deployment is worth adding to your canary toolkit for prompt changes: run the new prompt on live traffic without showing its output.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 10 "AI Engineering Architecture and User Feedback": builds the architecture up one step at a time (context, guardrails, router and gateway, caches, agent patterns), which is a useful order for adding components to the reference architecture above.

## Exercise

1. Deploy one AI feature to a real environment with separate keys, separate index, and a staging environment that uses the real model.
2. Add a feature flag and a kill switch, and test disabling the feature in production without a deploy.
3. Implement canary routing by prompt version and compare metrics between versions.
4. Write the runbook for that project.
5. Write the data processing section you would include in a client proposal.

## You are done when

- Every AI feature you ship has a kill switch.
- Prompt versions are logged and you can canary a change.
- Every project has a runbook and a written data policy.

## References

**Official docs**

- [Rate limits (Anthropic)](https://platform.claude.com/docs/en/api/rate-limits) - the token bucket model, the rate limit response headers, and how the spend limit 429 differs from an ordinary one.
- [Batch processing (Anthropic)](https://platform.claude.com/docs/en/build-with-claude/batch-processing) - when queued work can move to the batch API instead of competing with live traffic for rate limit.

**Articles and guides**

- [Feature Toggles (aka Feature Flags)](https://www.martinfowler.com/articles/feature-toggles.html) - Pete Hodgson's article on release, experiment, ops, and permission toggles; your kill switch is a long lived ops toggle.
- [Chapter 16 - Canarying Releases](https://sre.google/workbook/canarying-releases/) - Google's SRE Workbook on comparing a small slice of production traffic against the rest before continuing a rollout.
- [Chapter 6 - Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/) - background for the runbook section: alerts a human can act on, and what each one should mean.
