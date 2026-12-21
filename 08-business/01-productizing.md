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

How the pieces fit: one shared core, with each client reduced to configuration and a short list of per client work:

```mermaid
flowchart TD
    subgraph Core["Reusable core: one codebase, multi tenant"]
        Ingest["Ingestion"] --> Retrieve["Hybrid retrieval"]
        Retrieve --> Rerank["Reranking"]
        Rerank --> Cite["Citations"]
        Cite --> Widget["Widget"]
    end
    subgraph Tenant["Per client configuration"]
        Conf["Branding, scope statement, tone, sources, tools enabled, escalation rules, spend caps"]
    end
    subgraph Delivery["Per client delivery"]
        Onb["Onboarding checklist"] --> Evals["Adapt the standard eval set"]
        Evals --> Hand["Handover pack: runbook, diagram, training recording"]
    end
    Conf --> Core
    Onb --> Conf
```

> [!WARNING]
> Multi tenant means one client's documents must never reach another client's answers. Filter every retrieval query by tenant in the data layer (for example PostgreSQL row level security on the chunks table), not only in application code, and keep a test that tries to retrieve across tenants.

## Pricing shape

```
Setup fee          one off, covers onboarding, configuration, content ingestion, tuning
Monthly platform   hosting, monitoring, updates, support allowance
Usage              model costs, passed through transparently or with a known markup, with a cap
```

The setup fee should cover your delivery cost. The monthly is the business. Usage must never be absorbed into a fixed fee without a ceiling.

> [!NOTE]
> A productized offer still needs a fit check before you sell it. Run the discovery questions and red flags from module 03 first: a prospect whose data or process does not fit the standard scope turns a product delivery back into a bespoke project at a product price.

## Positioning against the market

You are competing with: cheap marketplace freelancers, no code AI chatbot SaaS, and large agencies.

Your position against each:

- **Against cheap freelancers**: you ship something that works in production, with evals, monitoring, and a support path. Show the runbook and the eval report. That is a conversation a price bidder cannot have.
- **Against no code SaaS**: you integrate with their actual systems, their order data, their permissions, their brand. The SaaS answers from a scraped website and cannot look up an order.
- **Against large agencies**: you are faster, you talk to the owner directly, and you cost less.

Pick the comparison the client is actually making and address that one.

As a decision you make on the call:

```mermaid
flowchart TD
    Q{"Which comparison is the client making?"}
    Q -->|"Cheap marketplace freelancers"| F["Show the runbook and the eval report: production, evals, monitoring, support path"]
    Q -->|"No code AI chatbot SaaS"| N["Show integration with their order data, permissions, and brand"]
    Q -->|"Large agencies"| L["Faster, direct contact with the owner, lower cost"]
```

## The proof you need

- One case study per product line, with a measured outcome
- A live demo you can run in 5 minutes on their own content
- A reference client willing to take a call

The demo on their own content is the single most effective sales asset in this business. Build the capability to ingest a prospect's public website and show them a working bot within an hour. That is a very strong pitch and almost nobody does it.

> [!TIP]
> Keep the prospect demo private and temporary: ingest public pages only, share it by an unlisted link or on the call, and delete the index if they do not buy. Check its answers on their returns and pricing pages before the call, because a confident wrong answer about their own policy ends the meeting.

## From the books

- **Built to Sell** (John Warrillow, Portfolio, 2011): a short business fable about turning a service agency that depends on its owner into a standardised, repeatable offer with a fixed scope and a fixed price. It is the clearest argument for picking one or two product lines and saying no to the rest (chapter not verified).
- **The Mom Test** (Rob Fitzpatrick, 2013), Chapter 7 "Choosing Your Customers": argues for a narrow customer segment you can actually find and talk to, instead of a broad market. That is the same move as "WooCommerce stores doing over 500 orders a month" instead of "AI for business".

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

## References

**Articles and guides**

- [How do you productize consulting services?](https://chrislema.com/how-do-you-productize-consulting-services) - Chris Lema, from the WordPress world, on fixed scope, fixed price offers and setting scope and margin correctly.
- [Episode 208, How To Productize Your Service with Brian Casel](https://startupsfortherestofus.com/episodes/episode-208-how-to-productize-your-service-with-brian-casel) - Startups for the Rest of Us on standardising one service for one customer type, then documenting and delegating it.
- [The Stair Step Approach to Bootstrapping](https://microconf.com/latest/the-stairstep-approach-to-bootstrapping) - Rob Walling's path from a first small product in an existing ecosystem to recurring revenue; a useful frame for where a productized service leads.

**Official docs**

- [Row Security Policies (PostgreSQL)](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) - enforcing tenant isolation in the database, for the multi tenant core.
