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

Put together with the tiers and the eval step below, the decision looks like this:

```mermaid
flowchart TD
    A{"Can the client's data be sent to a third party API?"}
    A -- No --> L["Open weight or local model"]
    A -- Yes --> B{"What does the task need?"}
    B -- "Classification, routing, extraction, simple rewriting, moderation" --> S["Small / fast tier"]
    B -- "General chat, RAG answering, summarisation, most agent steps" --> M["Mid tier"]
    B -- "Hard reasoning, planning, complex code, ambiguous judgement" --> F["Frontier / reasoning tier"]
    L --> E["Run your 30 to 50 example eval set: accuracy, cost per call, p50 and p95 latency, failure modes"]
    S --> E
    M --> E
    F --> E
    E --> G{"Meets the client's accuracy, latency, and cost ceiling?"}
    G -- Yes --> H["Ship it, keep the eval set, rerun it on every new model release"]
    G -- No --> I["Try another candidate model or tier"]
    I --> E
```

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

The routing code above, as a flow:

```mermaid
flowchart LR
    A["User message"] --> B["classifyComplexity on the small tier"]
    B --> C{"Complexity"}
    C -- simple --> D["MODELS.small"]
    C -- standard --> E["MODELS.mid"]
    C -- hard --> F["MODELS.frontier"]
    D --> G["generate with the message and history"]
    E --> G
    F --> G
```

> [!WARNING]
> The classifier is now on the critical path: it adds latency to every request, and a hard question misrouted to the small tier fails quietly with a confident, worse answer. Log the chosen tier with every response, fall back to the mid tier when the classifier output is not one of the three allowed values, and include routing cases in your eval set.

Simpler heuristic routing works too and costs nothing: route on message length, presence of a code block, number of questions, or whether retrieval returned anything.

## Evaluate on your own task, not on benchmarks

Public benchmarks tell you almost nothing about whether a model will do your client's invoice extraction well. Build a 30 to 50 example eval set from real data and run candidate models against it. This takes a day and saves weeks.

Measure:

- accuracy on your task
- cost per call
- p50 and p95 latency
- failure modes, which matter more than the average

> [!TIP]
> For streamed chat, record time to first token and total time separately. Users judge a chat by how quickly text starts appearing, while your timeouts and queue sizing depend on total time. A reasoning model can look fine on one and fail the other.

Keep the eval set. Rerun it whenever a provider ships a new model, because an upgrade can regress your specific task.

> [!IMPORTANT]
> In production, use a pinned model snapshot or dated version ID rather than a floating alias where the provider offers one. An alias can move to a new model under you, which is exactly the silent regression your eval set exists to catch. Upgrade deliberately, after a rerun.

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

## From the books

- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 4 "Evaluate AI Systems": covers evaluation criteria including cost and latency, a model selection workflow, model build versus buy, and how to navigate public benchmarks. It is the long form of this module's "evaluate on your own task" section.
- **Prompt Engineering for LLMs** (John Berryman and Albert Ziegler, O'Reilly, 2024), Chapter 7 "Taming the Model": closes with a section on choosing the model, from the point of view of what the completion you need demands of it.
- **Hands-On Large Language Models** (Jay Alammar and Maarten Grootendorst, O'Reilly, 2024), Chapter 6 "Prompt Engineering": opens with choosing and loading a text generation model, which is a practical starting point if you are weighing open weight models for a client with residency constraints.

## Exercise

1. Build a 30 example eval set from one real task you have already done for a client.
2. Run three models across the tiers against it. Record accuracy, cost, and p95 latency in a table.
3. Implement routing for that task and measure the blended cost against all frontier.
4. Write the `LlmProvider` interface for your stack and implement two adapters.

## You are done when

- You choose models from measurements on your own eval set, not from blog posts.
- You have a routing layer in at least one project.
- Swapping provider in your codebase is a day of work, not a rewrite.

## References

**Official docs**

- [Choosing the right model](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model) - Anthropic's guidance: start cheap and move up, or start capable and step down, but decide with your own tests.
- [Model selection | OpenAI API](https://developers.openai.com/api/docs/guides/model-selection) - OpenAI's process: reach the accuracy target first, then cut cost and latency with the lightest model that still meets it.
- [Prompt engineering | OpenAI API](https://developers.openai.com/api/docs/guides/prompt-engineering) - includes the advice to pin production apps to model snapshots and run evals when upgrading.

**Articles and guides**

- [Your AI Product Needs Evals](https://hamel.dev/blog/posts/evals/) - Hamel Husain on building the task specific eval set this module asks for.
