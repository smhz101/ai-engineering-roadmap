# 01. n8n AI Nodes and the AI Agent Node

n8n is a workflow automation tool with first class AI nodes. For an agency it is a commercially important skill for two reasons: it is fast to build in, and a non technical client can see and sometimes maintain the result.

## Where n8n fits

**Use n8n when:**

- The work is mostly integration: move data between systems with an AI step in the middle
- The client wants visibility into the automation
- You need to ship in days rather than weeks
- The logic is a workflow, not an open ended agent
- You want to prototype before building a real service

**Do not use n8n when:**

- You need custom retrieval logic, reranking, or a tuned RAG pipeline
- The thing is a product with its own UI and users
- You need proper tests, code review, and CI
- Throughput is high enough that per execution behaviour matters
- The logic is complex enough that the canvas becomes unreadable

A good rule: n8n for the plumbing, your own service for the intelligence. A common and effective shape is an n8n workflow that calls your own API for the AI step.

## The AI node types

**Chat Model nodes.** Connect a provider. These are sub nodes, attached to an agent or chain node rather than placed in the main flow.

**Basic LLM Chain.** One prompt, one response, optional output parser. This is the node for classification, extraction, and summarisation. Most "AI in a workflow" needs are this node, not the agent node.

**AI Agent node.** The full loop with tools. Attach a chat model, a memory sub node, and one or more tool sub nodes. Use when the step count is genuinely variable.

**Tool nodes.** HTTP Request Tool, Code Tool, Workflow Tool (calls another n8n workflow as a tool), Vector Store Tool, and many service specific ones. The Workflow Tool is the most useful of these, because it lets you build a tool as a tested workflow with its own error handling.

**Memory nodes.** Window buffer memory, or a database backed memory. Keyed by a session ID that you must set correctly, which is the most common n8n AI mistake, covered below.

**Vector Store nodes.** Insert and retrieve, with various backends. Fine for simple RAG. If you need hybrid search and reranking, do that in your own service.

**Output Parser nodes.** Structured output with a schema, with an auto fixing variant that retries on parse failure. Always attach one when the output feeds a later node.

**Embeddings nodes.** Attach to vector store nodes.

## The session ID mistake

Memory in n8n is keyed by a session ID. If you leave it on a default or set it to something constant, **every user shares one conversation**. This is the single most common bug in n8n chatbots and it leaks one customer's conversation into another's.

Set it explicitly to a per user, per conversation value: the WhatsApp phone number, the Slack thread timestamp, the chat session UUID.

```
={{ $json.from }}
```

Then test it with two simultaneous users before you ship. Every time.

## Patterns that work

**Classify then branch.** Basic LLM Chain with a structured output parser returning a category, then a Switch node. Cheap, fast, predictable. This handles a large share of real automation needs.

**Extract then act.** Document or email in, Basic LLM Chain with a schema, validated JSON out, then write to a CRM or database.

**Retrieve then answer.** Vector Store Tool plus a chain. Good enough for a simple internal knowledge bot.

**Workflow as tool.** Build each tool as its own workflow with proper error handling, then attach it to the agent with the Workflow Tool node. Keeps the agent canvas readable and makes each tool independently testable.

**Human approval.** A Wait node with a webhook resume, or a Slack message with buttons, before any destructive action. n8n makes this genuinely easy, which is one of its real advantages.

## Reliability in n8n

- **Set `Retry On Fail`** on every node that calls an external service, with a sensible wait between tries.
- **Add an `Error Trigger` workflow** so failures notify you rather than disappearing.
- **Use `Continue On Fail`** deliberately, with a branch that handles the failure, not as a way to hide errors.
- **Set execution timeouts** on workflows containing agent nodes.
- **Pin test data** during development so you are not firing live calls on every iteration.
- **Watch execution history size.** On self hosted instances, saving every execution with full data will fill the disk. Configure pruning.

## Self hosted versus cloud

For client work, self hosted on a small VPS with Docker is usually right: no per execution pricing, data stays where the client wants it, and you can add community nodes. You own backups, upgrades, and uptime.

Use the cloud version for prototypes and for clients who will not host anything.

Either way, use the queue mode with workers if the client depends on it for anything time sensitive. The default single process mode is fine for low volume and not for production load.

## Exercise

1. Build a classify and branch workflow over a real inbox: categorise incoming email, route each category differently.
2. Build an extraction workflow with a structured output parser, writing validated data into a database.
3. Build an AI Agent with two tools implemented as separate workflows via the Workflow Tool node.
4. Set a per user session ID on a memory node and prove with two simultaneous test users that conversations do not mix.
5. Add an Error Trigger workflow that posts failures to Slack with the execution link.

## You are done when

- You set session IDs explicitly and test concurrency before shipping.
- Every external call in your workflows has retry configured and an error path.
- You can decide, on a call, whether a given project is n8n work or service work.
