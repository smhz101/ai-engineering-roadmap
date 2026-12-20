# 05. Deployment and Architecture

How an AI feature sits in a real system, and how it gets to production without surprises.

## Reference architecture

```
                  ┌──────────────┐
   client ───────>│  API gateway │  auth, rate limit, request ID
                  └──────┬───────┘
                         │
              ┌──────────┴──────────┐
              │   application       │  your existing Laravel or Node app
              │   (domain, auth,    │  owns users, permissions, business data
              │    business logic)  │
              └──────────┬──────────┘
                         │
        ┌────────────────┼────────────────┐
        │                │                │
  ┌─────▼─────┐   ┌──────▼──────┐  ┌──────▼──────┐
  │ AI service│   │    queue    │  │  vector DB  │
  │ streaming │   │  workers    │  │  / pgvector │
  │ agents    │   │  batch      │  └─────────────┘
  │ retrieval │   └──────┬──────┘
  └─────┬─────┘          │
        │                │
  ┌─────▼────────────────▼─────┐
  │    model providers         │  with fallback
  └────────────────────────────┘
```

Key boundaries:

- **The application owns identity and permissions.** The AI service never decides who someone is.
- **The AI service is stateless** apart from caches. All durable state is in the database.
- **Workers are separate from the API.** A backlog of slow jobs must not affect request latency.
- **The browser never talks to a model provider.** Ever.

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

## Capacity and rate limits

Your provider rate limits are your real capacity ceiling. Know them, monitor your usage against them, and request increases before you need them, since approval is not instant.

Plan for the backlog case: what happens when you are rate limited and 500 jobs are queued? The answer should be "they process more slowly" and not "they all fail".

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
