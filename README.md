# AI Engineering Roadmap

A self-study repository for a senior full stack developer moving into AI engineering: LLM APIs, RAG, agents, chatbots, automation, and shipping AI systems for paying clients.

This is written for someone who already knows how to build software. It skips "what is a variable" and goes straight to the things that are actually new: how models behave, how retrieval works, how agents loop, how to evaluate output you cannot unit test, and how to sell and price this work.

## Who this is for

- Backend and full stack developers (PHP, Laravel, Node, Next.js, React)
- Freelancers and agency owners who need to deliver AI features to clients
- Anyone who can already ship a web app and now needs to ship an AI product

## How to use this repo

1. Read `CURRICULUM.md` for the full module index.
2. Work through the modules in order. Each module has: concepts, code, a small exercise, and a "you are done when" checklist.
3. After every two modules, build the matching project in `projects/`.
4. Track progress in `progress/PROGRESS.md`.
5. Keep your own notes in each folder. Fork this and make it yours.

Do not read the whole thing first. Read one module, build the thing, then move on. Reading without building is the main way people waste six months on this.

## The 12 week plan

| Week | Focus | Deliverable |
|------|-------|-------------|
| 1 | Foundations: how LLMs work, tokens, context, cost | A prompt library and a cost calculator |
| 2 | Prompting and structured output | A classifier that returns strict JSON |
| 3 | APIs and SDKs: Node and Laravel integration | A streaming chat endpoint in your own stack |
| 4 | RAG part 1: chunking and embeddings | An embedding pipeline over real documents |
| 5 | RAG part 2: vector search, reranking, evaluation | A document Q and A API with citations |
| 6 | Project: production RAG chatbot | Project 03 shipped and deployed |
| 7 | Agents part 1: tool calling and the agent loop | An agent that queries your own database |
| 8 | Agents part 2: memory, planning, multi agent, MCP | A multi step research agent |
| 9 | Chatbots and channels: web, WhatsApp, Slack, voice | A WooCommerce support bot |
| 10 | Automation with n8n: AI nodes and agent workflows | An automated lead handling workflow |
| 11 | Production: evals, observability, guardrails, cost | An eval suite and a dashboard |
| 12 | Business: packaging, pricing, discovery | Three productized AI offers and a pitch |

The same plan as a timeline, so you can see where the projects land:

```mermaid
timeline
    title 12 week plan
    section Foundations and APIs
        Week 1 : How LLMs work, tokens, cost : Prompt library and cost calculator
        Week 2 : Prompting and structured output : Strict JSON classifier
        Week 3 : Node and Laravel integration : Streaming chat endpoint
    section RAG
        Week 4 : Chunking and embeddings : Embedding pipeline
        Week 5 : Vector search, reranking, evaluation : Document Q and A API with citations
        Week 6 : Project week : Production RAG chatbot shipped
    section Agents and channels
        Week 7 : Tool calling and the agent loop : Agent over your own database
        Week 8 : Memory, planning, multi agent, MCP : Multi step research agent
        Week 9 : Web, WhatsApp, Slack, voice : WooCommerce support bot
        Week 10 : n8n AI nodes and agent workflows : Lead handling workflow
    section Production and business
        Week 11 : Evals, observability, guardrails, cost : Eval suite and dashboard
        Week 12 : Packaging, pricing, discovery : Three productized offers and a pitch
```

How the sections build on each other:

```mermaid
flowchart LR
    F["00 Foundations"] --> A["01 APIs and SDKs"]
    A --> R["02 RAG"]
    A --> G["03 Agents"]
    R --> G
    G --> C["04 Chatbots and bots"]
    G --> N["05 Automation with n8n"]
    R --> C
    C --> P["06 Production"]
    N --> P
    P --> X["07 Advanced"]
    P --> B["08 Business"]
```

> [!TIP]
> Every module now ends with three extra parts: diagrams inline where the concept is explained, a "From the books" section that points to the matching book chapters, and a "References" section with the official docs and papers. Read the module first, build the exercise, and only then open the references.

Twelve weeks assumes roughly 10 to 15 focused hours per week. If you have less time, stretch it but do not skip the projects.

## Repository layout

```
00-foundations/        How models actually work, prompting, structured output
01-apis-and-sdks/      Calling models from Node, TypeScript, PHP, Laravel
02-rag/                Retrieval augmented generation end to end
03-agents/             Tool calling, agent loops, memory, multi agent, MCP
04-chatbots-and-bots/  Chat UX, WhatsApp, Slack, Telegram, voice, WordPress
05-automation-n8n/     n8n AI nodes, agent workflows, queues and webhooks
06-production/         Evals, observability, guardrails, cost, deployment
07-advanced/           Fine tuning, local models, embeddings training
08-business/           Productizing, pricing, discovery calls, proposals
projects/              Ten build briefs, from a CLI chat to a full agent platform
templates/             Starter code: Node agent, Laravel service, n8n workflow
resources/             Glossary, reading list, checklists
progress/              Your progress tracker
```

## Ground rules

- Build in public where you can. A shipped demo beats a certificate.
- Every module ends with working code, not notes.
- Prefer the official provider docs over tutorials. Model behaviour and pricing change often, so treat every number in this repo as "check it before you quote it".
- Keep a running cost log. AI projects die on surprise token bills.

## License

MIT. Use it, fork it, sell the services you learn here.
