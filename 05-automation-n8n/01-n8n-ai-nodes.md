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

An AI Agent node is a root node with sub nodes plugged into it. Only the root sits in the main flow:

```mermaid
flowchart LR
    T["Trigger: chat, webhook, or channel message"] --> AG["AI Agent node"]
    AG --> N["Next node in the main flow"]
    CM["Chat Model sub node"] -.-> AG
    MEM["Memory sub node, session key set per conversation"] -.-> AG
    WT["Workflow Tool: calls a tested sub workflow"] -.-> AG
    HT["HTTP Request Tool"] -.-> AG
    VT["Vector Store Tool"] -.-> AG
    EMB["Embeddings sub node"] -.-> VT
```

> [!NOTE]
> Since n8n 1.82.0 the AI Agent node's agent type setting is deprecated and every AI Agent node works as a Tools Agent. Tutorials and templates that show an agent type dropdown (Conversational, ReAct, and so on) were written for older versions.

## The session ID mistake

Memory in n8n is keyed by a session ID. If you leave it on a default or set it to something constant, **every user shares one conversation**. This is the single most common bug in n8n chatbots and it leaks one customer's conversation into another's.

Set it explicitly to a per user, per conversation value: the WhatsApp phone number, the Slack thread timestamp, the chat session UUID.

```
={{ $json.from }}
```

> [!NOTE]
> Expressions in sub nodes always resolve against the first item. If your trigger hands the agent several items at once (a webhook that batches three WhatsApp messages, for example), all three run with the first sender's session key. Split batches so that each conversation gets its own execution, or at least its own pass through the agent.

> [!WARNING]
> The built in Simple Memory node (the window buffer memory, kept in the n8n process) does not work in an active production workflow when n8n runs in queue mode, because consecutive calls can land on different workers. Since this module recommends queue mode for production, use a database backed memory such as Postgres or Redis for anything a client depends on.

Then test it with two simultaneous users before you ship. Every time.

## Patterns that work

**Classify then branch.** Basic LLM Chain with a structured output parser returning a category, then a Switch node. Cheap, fast, predictable. This handles a large share of real automation needs.

On the canvas it looks like this:

```mermaid
flowchart LR
    A["Trigger: new email, form, or message"] --> B["Basic LLM Chain, Require Specific Output Format on"]
    CM["Chat Model sub node"] -.-> B
    OP["Structured Output Parser: category field"] -.-> B
    B --> S{"Switch on category"}
    S -->|category 1| R1["Route one"]
    S -->|category 2| R2["Route two"]
    S -->|fallback| R3["Log for human review"]
```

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

> [!TIP]
> Pruning is on by default and keeps finished executions for 14 days (`EXECUTIONS_DATA_MAX_AGE=336` hours) or up to 10,000 of them (`EXECUTIONS_DATA_PRUNE_MAX_COUNT`). For a busy workflow, set `EXECUTIONS_DATA_SAVE_ON_SUCCESS=none` and keep `EXECUTIONS_DATA_SAVE_ON_ERROR=all`: you keep the executions you debug and drop the ones you never open.

## Self hosted versus cloud

For client work, self hosted on a small VPS with Docker is usually right: no per execution pricing, data stays where the client wants it, and you can add community nodes. You own backups, upgrades, and uptime.

Use the cloud version for prototypes and for clients who will not host anything.

Either way, use the queue mode with workers if the client depends on it for anything time sensitive. The default single process mode is fine for low volume and not for production load.

## From the books

- **Prompt Engineering for LLMs** (John Berryman and Albert Ziegler, O'Reilly, 2024), Chapter 9 "LLM Workflows": covers composing several model calls and ordinary steps into a fixed workflow, and when to reach for a free running agent instead. That is the same choice as Basic LLM Chain versus AI Agent node, made in code rather than on a canvas.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 6 "RAG and Agents": the agents half explains tools, planning, and how agent failures compound across steps. Read it before you hand an AI Agent node more than two or three tools.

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

## References

**Official docs**

- [Integrate AI](https://docs.n8n.io/advanced-ai/) - n8n's entry point for chains, agents, tools, memory, and MCP in workflows.
- [AI Agent](https://docs.n8n.io/integrations/builtin/cluster-nodes/root-nodes/n8n-nodes-langchain.agent/) - the agent root node, its required sub nodes, and the 1.82.0 agent type change.
- [Basic LLM Chain](https://docs.n8n.io/integrations/builtin/cluster-nodes/root-nodes/n8n-nodes-langchain.chainllm/) - Require Specific Output Format and the output parsers it accepts.
- [Simple Memory](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.memorybufferwindow/) - the session key parameter and the queue mode warning.
- [Handle errors gracefully](https://docs.n8n.io/flow-logic/error-handling/) - error workflows, the Error Trigger node, and Stop and Error.
- [Manage execution data](https://docs.n8n.io/hosting/scaling/execution-data/) - pruning and save settings for self hosted instances.
- [Enable queue mode](https://docs.n8n.io/hosting/scaling/queue-mode/) - main, worker, and webhook processes with Redis and Postgres.

**Articles and guides**

- [Building effective AI agents](https://www.anthropic.com/engineering/building-effective-agents) - Anthropic's distinction between workflows and agents, and patterns such as routing that match classify then branch.
