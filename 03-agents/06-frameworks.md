# 06. Frameworks: When To Use One

The honest answer: build the loop yourself first, then adopt a framework for the parts you are tired of writing.

## What frameworks actually give you

- Provider abstraction
- Tool registration ergonomics
- Streaming plumbing
- State persistence and resumption
- Tracing and observability integration
- Human in the loop pause and resume
- Pre built patterns for common topologies

## What they cost you

- A dependency in your critical path that updates frequently
- Abstractions that hide the prompt, which is the thing you most need to see
- Debugging through someone else's layers
- Version churn, which in this ecosystem is substantial
- Sometimes a worse prompt than you would have written

## The categories, not the brands

Framework names and versions change fast, so learn the categories and evaluate whichever is current.

**Orchestration graph frameworks.** You define nodes and edges, state is explicit, execution is a graph with checkpoints. Best when you want controllable, resumable, inspectable workflows rather than a free running agent. This is the category I would reach for in production, because it keeps control flow in your hands while handling persistence and resumption for you.

**Provider agent SDKs.** First party SDKs from model providers for building agents with their models. Thin, well documented, close to the metal, and aligned with that provider's tool calling. Good choice when you have settled on one provider.

**High level agent toolkits.** Large ecosystems with hundreds of integrations: loaders, vector stores, tools. Excellent for prototyping and for the data loading half of RAG, because somebody has already written the connector you need. Many teams use them for ingestion and write their own retrieval and generation.

**Role based multi agent frameworks.** Define agents with roles, goals, and backstories, and let them collaborate. Fast to demo, hard to control, and the prompt is often hidden from you. Be careful about shipping these to clients.

**No code and low code builders.** n8n, and similar. Covered in section 05. Genuinely excellent for integration heavy automations and for handing something over to a non technical client.

## A decision rule

| Situation | Choice |
|---|---|
| Learning how agents work | Write it yourself. No framework. |
| Single provider, simple tool loop | Provider SDK or your own loop |
| Complex stateful workflow, needs resumption and approval | Orchestration graph framework |
| Heavy document loading and integrations | A toolkit for ingestion, your own code for the rest |
| Client needs to edit the automation later | n8n |
| Production system you will maintain for years | Your own loop plus a thin persistence layer |

For agency work, my default is: **own the loop, own the prompts, use libraries for the boring parts.** When a client's system breaks in production, you want to be able to read every line of the decision path. That matters more than development speed on a project you have to support.

## If you do adopt a framework

- **Pin the version.** Exactly. This ecosystem breaks minor versions regularly.
- **Log the actual prompt sent.** If you cannot see the final prompt, that is a reason to pick something else.
- **Keep your business logic outside it.** The framework orchestrates. Your domain code should be callable without it.
- **Write an escape hatch test:** can you reimplement the critical path without the framework in a week? If not, you are more coupled than you think.

## Exercise

1. Build the same agent three ways: hand rolled, with a provider SDK, and with an orchestration framework. Same tools, same task.
2. For each, record: lines of code, time to build, whether you can see the final prompt, and how hard it is to add human approval.
3. Break each one deliberately and compare how quickly you can diagnose the problem.
4. Write down your own default choice and the conditions under which you would deviate. Keep it where you will see it at the next project kickoff.

## You are done when

- You have a written, defensible default and you are not choosing by popularity.
- You can always see the exact prompt your system sends, whatever you are using.
