# 05. Choosing a Model

Model choice is an engineering decision with a cost line attached, not a brand preference.

## Decide on these axes

1. **Capability needed.** Classification and extraction need far less than multi step reasoning or code generation.
2. **Latency tolerance.** A live chat needs first token in under a second. A nightly batch job does not care.
3. **Cost ceiling.** Work backwards from what the client pays per conversation.
4. **Context size needed.** Measure your real prompt before assuming you need a million tokens.
5. **Modality.** Text only, or images, audio, documents.
6. **Data residency and privacy.** Some clients cannot send data to a third party at all. That is the main real reason to run local models.
7. **Tool calling quality.** If you are building agents, this matters more than raw benchmark scores.

## A practical tiering strategy

Think in three tiers rather than in brand names, because the specific model names change every few months.

```mermaid
flowchart TD
    A[Incoming request] --> B{Can code answer it?<br/>known intent, cached, FAQ}
    B -- yes --> C[Answer without a model call]
    B -- no --> D["Classify complexity<br/>small, fast model"]
    D --> E{Complexity}
    E -- simple --> F["Small tier<br/>extraction, routing, moderation"]
    E -- standard --> G["Mid tier<br/>chat, RAG answering, summarising"]
    E -- hard --> H["Frontier or reasoning tier<br/>planning, ambiguous judgement"]
    F --> I[Validate output]
    G --> I
    H --> I
    I --> J{Valid?}
    J -- no --> K[Retry once with the error fed back]
    J -- yes --> L[Return and log cost]
    K --> I
```


| Tier | Use for | Notes |
|---|---|---|
| Small / fast | Classification, routing, extraction, simple rewriting, moderation | Cheapest per token and lowest latency. Most production traffic belongs here. |
| Mid | General chat, RAG answering, summarisation, most agent steps | The workhorse. Good quality to cost ratio. |
| Frontier / reasoning | Hard reasoning, planning, complex code, ambiguous judgement | Expensive and slow. Use selectively. |

Route between them. A classifier call on the small tier costing a fraction of a cent can save a frontier call on 80 percent of requests.

```ts
type Complexity = "simple" | "standard" | "hard";

async function route(userMessage: string, history: Msg[]): Promise<string> {
  const complexity = await classifyComplexity(userMessage); // small tier
  const model = {
    simple:   MODELS.small,
    standard: MODELS.mid,
    hard:     MODELS.frontier,
  }[complexity];
  return generate(model, userMessage, history);
}
```

Simpler heuristic routing works too and costs nothing: route on message length, presence of a code block, number of questions, or whether retrieval returned anything.

## Evaluate on your own task, not on benchmarks

Public benchmarks tell you almost nothing about whether a model will do your client's invoice extraction well. Build a 30 to 50 example eval set from real data and run candidate models against it. This takes a day and saves weeks.

Measure:

- accuracy on your task
- cost per call
- p50 and p95 latency
- failure modes, which matter more than the average

Keep the eval set. Rerun it whenever a provider ships a new model, because an upgrade can regress your specific task.

## Avoiding lock in

Put a thin interface between your application and the provider.

```ts
export interface LlmProvider {
  complete(opts: {
    system: string;
    messages: Msg[];
    tools?: ToolDef[];
    maxTokens: number;
    temperature?: number;
    jsonSchema?: object;
  }): Promise<{ text: string; toolCalls?: ToolCall[]; usage: Usage }>;
}
```

Do not over abstract. Providers differ in real ways, especially on tool calling and structured output, and a leaky abstraction that hides those differences is worse than two small adapters. Aim for "I can swap providers in a day", not "it is provider agnostic by magic".

Gateways and router services exist that give you one API across many providers, plus fallbacks and spend limits. Useful, at the cost of one more dependency in your request path.

## Open weight and local models

Reasons to use them:

- Hard data residency requirements
- Very high volume where per token pricing dominates
- Offline or air gapped deployment
- Fine tuning on proprietary data you cannot send out

Reasons not to:

- You will own GPU capacity planning, scaling, and quality gaps
- Tool calling and structured output are typically weaker
- Your time is usually worth more than the token saving

Covered properly in `07-advanced/02-local-models.md`.

## Exercise

1. Build a 30 example eval set from one real task you have already done for a client.
2. Run three models across the tiers against it. Record accuracy, cost, and p95 latency in a table.
3. Implement routing for that task and measure the blended cost against all frontier.
4. Write the `LlmProvider` interface for your stack and implement two adapters.

## You are done when

- You choose models from measurements on your own eval set, not from blog posts.
- You have a routing layer in at least one project.
- Swapping provider in your codebase is a day of work, not a rewrite.
