# 01. Productizing AI Services

Custom projects are a treadmill. Productized services are the way off it.

## The problem with bespoke work

Every custom project starts from zero: discovery, scoping, architecture, build, support. You are paid once and you carry the maintenance. Marketplace bidding makes it worse, because you compete on price with people who have not understood the problem.

A productized service is the same work, scoped and priced in advance, delivered repeatedly. The second delivery is faster than the first. The tenth is mostly configuration.

## What makes a good AI product line

- **A problem many businesses in one segment share.** Not "AI for business". "Order status and returns automation for WooCommerce stores doing over 500 orders a month."
- **A repeatable technical core.** The same retrieval pipeline, the same tool set, the same widget, reconfigured.
- **A measurable outcome.** Tickets deflected, hours saved, leads responded to within 5 minutes.
- **A natural recurring component.** Hosting, model usage, monitoring, content updates.

## Candidate product lines

Based on what sells and what reuses well:

**1. Document question answering.** A client's manuals, policies, or knowledge base, made askable, with citations. Reusable core: ingestion, hybrid retrieval, reranking, citations, widget. Per client work: connect their sources, tune, brand it.

**2. Support assistant for e commerce.** RAG over products and policies, plus order status and product search tools. Strongly reusable if you standardise on one platform first. Start with WooCommerce, since you already know it, then add Shopify.

**3. Document extraction.** Invoices, purchase orders, delivery notes, forms, into their system of record, with a human review queue. Almost entirely reusable. The per client work is the schema and the destination integration.

**4. Lead response automation.** Inbound lead scored, enriched, replied to within minutes, routed in the CRM. Reusable workflow, per client scoring criteria and templates.

**5. Call and meeting intelligence.** Transcribe, summarise, extract action items and objections, push to the CRM. Highly reusable.

**6. Internal knowledge assistant.** The same as product 1, but for employees, in Slack. Easier sale in some ways because the buyer is also the user.

Pick two. Not six. Depth in two beats shallowness in six, because depth is what makes the second delivery cheap.

## Building the reusable core

The discipline that makes this work:

- One codebase, multi tenant, configuration driven. Not a fork per client.
- Configuration covers: branding, scope statement, tone, sources, tools enabled, escalation rules, spend caps.
- An onboarding checklist that turns a new client into a configured tenant.
- A standard eval set template you adapt per client.
- A standard handover pack: runbook, diagram, training recording.

Track how long delivery number 1, 3, and 5 take. If the time is not falling, your core is not actually reusable and you are doing bespoke work with a product label on it.

## Pricing shape

```
Setup fee          one off, covers onboarding, configuration, content ingestion, tuning
Monthly platform   hosting, monitoring, updates, support allowance
Usage              model costs, passed through transparently or with a known markup, with a cap
```

The setup fee should cover your delivery cost. The monthly is the business. Usage must never be absorbed into a fixed fee without a ceiling.

## Positioning against the market

You are competing with: cheap marketplace freelancers, no code AI chatbot SaaS, and large agencies.

Your position against each:

- **Against cheap freelancers**: you ship something that works in production, with evals, monitoring, and a support path. Show the runbook and the eval report. That is a conversation a price bidder cannot have.
- **Against no code SaaS**: you integrate with their actual systems, their order data, their permissions, their brand. The SaaS answers from a scraped website and cannot look up an order.
- **Against large agencies**: you are faster, you talk to the owner directly, and you cost less.

Pick the comparison the client is actually making and address that one.

## The proof you need

- One case study per product line, with a measured outcome
- A live demo you can run in 5 minutes on their own content
- A reference client willing to take a call

The demo on their own content is the single most effective sales asset in this business. Build the capability to ingest a prospect's public website and show them a working bot within an hour. That is a very strong pitch and almost nobody does it.

## Exercise

1. Choose two product lines. Write the one paragraph description of each, naming the segment, the problem, the outcome, and the price.
2. For one, write the full delivery checklist from signed contract to handover.
3. Identify which parts of your existing code are already the reusable core and which are per client. Refactor one thing toward reusability.
4. Build the prospect demo pipeline: a URL in, a working branded bot out, inside an hour.
5. Write the case study template so you capture outcomes from the next project rather than reconstructing them later.

## You are done when

- You have two named product lines with prices, not a general AI services offering.
- You can demo on a prospect's own content within an hour.
- Your delivery time is measurably falling across projects.
