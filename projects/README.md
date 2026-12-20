# Projects

Ten build briefs, in increasing difficulty. Each one is a portfolio piece and several are directly sellable.

Rules for all of them:

- Ship it. Deployed, with a URL, or a repository with a README and a demo recording.
- Log tokens and cost from the first commit.
- Write an eval set, however small.
- Write a README that explains the architecture decision, not just the setup steps.
- Where it touches a real system, use a real system. A demo on fake data proves nothing to a client.

---

## Project 01: CLI Chat With History

**After:** 00-foundations, 01-apis-and-sdks modules 1 to 3

A terminal chat client. Deliberately small, deliberately from scratch.

Requirements:

- Raw HTTP, no provider SDK
- Conversation history with a token budget and trimming
- Streaming output
- Token count and running cost printed after every turn
- `/reset`, `/tokens`, `/cost`, `/save`, `/model` commands
- Two providers behind one interface, switchable at runtime

**You learn:** the API shape, statelessness, streaming, cost awareness.

---

## Project 02: Structured Extraction Service

**After:** 00-foundations module 4

An API that takes a document and returns validated structured data.

Requirements:

- Accepts PDF, docx, and image
- A schema per document type, at least three types
- Retry with validation errors fed back
- Business rule validation beyond the schema, including arithmetic checks
- A confidence field, with low confidence routed to a review queue
- A review UI a non technical person could use
- 20 case eval set with field level accuracy measurement

**You learn:** structured output, validation layers, human in the loop.

**Sellable as:** document extraction, product line 3.

---

## Project 03: Production RAG Support Bot

**After:** 02-rag

The core commercial project. Do this one properly.

Requirements:

- Ingestion from at least two source types, with incremental reindexing by content hash and correct handling of deletes
- Structure aware chunking with contextual headers and parent document retrieval
- Hybrid search with reciprocal rank fusion
- Reranking with a calibrated relevance threshold
- Grounded answers with verifiable citations, including quote verification
- An honest "I do not have that information" path
- Multi tenant with a test proving isolation
- Streaming chat UI with a source panel and feedback
- Human handoff carrying the transcript
- 60 case eval set with recall at 5, MRR, and faithfulness measured
- Cost logging per conversation

**You learn:** everything in the RAG section, integrated.

**Sellable as:** document question answering, product line 1.

---

## Project 04: Document Extraction Pipeline

**After:** 07-advanced module 3

Project 02 scaled into a pipeline.

Requirements:

- Watches a source: a folder, an inbox, or an upload endpoint
- Routes by file type and whether a text layer exists
- Vision model for scans, direct extraction for text PDFs
- Queued and resumable, with progress reporting
- Writes to a real system of record
- Review queue for low confidence
- Source file and page reference retained for every extracted field
- Per document cost tracking
- Batch run summary report

**You learn:** multimodal, queues, resumability, production document handling.

---

## Project 05: Operations Agent

**After:** 03-agents modules 1 to 4

An agent over a real system with real tools.

Requirements:

- At least five tools, including one that writes
- Tool registry with schema validation, authorisation against the session user, idempotency, and timeouts
- Iteration, cost, and wall clock limits with graceful partial answers
- Loop detection
- Human approval for the write tool
- Durable run state, resumable after a process restart
- Full trace, with a viewer
- An authorisation attack test that proves a user cannot act as another user
- 30 case eval set including adversarial cases

**You learn:** the whole agents section, safely.

---

## Project 06: MCP Server For A Vertical

**After:** 03-agents module 7

A reusable MCP server for a system you work with.

Requirements:

- At least six tools, read and write, with the write tools gated
- At least two resources
- At least one prompt template
- Per request authorisation against the calling user
- Audit log of every invocation
- Rate limits per caller
- Narrowest possible backend credential
- Published, documented, and actually used by you for real work for a week
- A written security review against the checklist in the module

**You learn:** MCP, and you end up with a productisable asset.

---

## Project 07: WhatsApp Support Bot

**After:** 04-chatbots-and-bots

Project 03, delivered on the channel that matters commercially in your market.

Requirements:

- Webhook with signature verification, deduplication, immediate ACK, and a queue
- Business verification and at least three approved templates
- Interactive buttons and list messages for structured choices
- Inbound image handling, with a vision model reading a photo of a product or receipt
- Inbound voice note transcription
- Session management keyed correctly per user, with a concurrency test
- 24 hour window handling, falling back to templates
- Human handoff with the transcript
- Per conversation cost tracking including channel fees
- Multilingual, including the local language, with right to left tested if relevant

**You learn:** channels, constraints, real world messaging.

**Sellable as:** support assistant, product line 2.

---

## Project 08: Lead Handling Automation

**After:** 05-automation-n8n

A complete automation, built to be handed over.

Requirements:

- Trigger from a real source
- Dedupe before enrichment
- AI scoring with structured output and client editable criteria
- Branching by score with different actions per branch
- Draft reply in brand voice, with human approval before sending
- CRM write
- Error trigger workflow with notification
- Workflow JSON versioned in git
- Sub workflows so no canvas exceeds 15 nodes
- Handover document, diagram, and recorded walkthrough
- Monthly cost and volume report

**You learn:** automation delivery, handover, the retainer shape.

---

## Project 09: Eval And Observability Platform

**After:** 06-production

The internal tool that makes everything else measurable. Build once, use on every project.

Requirements:

- Trace ingestion with parent and child spans
- Trace viewer rendering a conversation or agent run as a tree, with retrieval and tool steps visible
- Cost dashboard by feature, tenant, and day, with month end projection
- Quality dashboard: feedback, refusal rate, schema failures, sampled judge scores
- Eval harness with assertions, judge, tagged reporting, and baseline comparison
- CI integration that blocks a regression
- Alerting including a hard spend cap with graceful degradation
- PII redaction at write time and an enforced retention job

**You learn:** everything in the production section, and you get a reusable asset.

---

## Project 10: Your Own Productized Offer

**After:** 08-business

Not a technical project. The one that changes your income.

Requirements:

- Two named product lines with written descriptions, scope, and prices
- A multi tenant, configuration driven delivery core, not a fork per client
- An onboarding checklist from signed contract to handover
- A demo pipeline: a prospect's URL in, a working branded bot out, within an hour
- A landing page per product line with a case study
- A pricing calculator you use before every quote
- A scope document template with an explicit not doing list
- A pilot offer: scope, fee, duration, success metric, rollout price
- Ten specific pitches written for ten named past clients, and sent

**You learn:** how the technical work becomes a business.

---

## Suggested order

If you are short on time and need commercial results fastest:

**03, 07, 08, 10.** That is a sellable RAG bot, delivered on WhatsApp, plus an automation offer, plus the business packaging around them. Four projects, roughly six weeks, and you have two product lines with proof.

Do 09 alongside, because the others are much harder to improve without it.
