# 04. Cost and Latency Engineering

Two constraints that decide whether an AI product is viable. Engineer them deliberately rather than discovering them on the invoice.

## Cost

### Measure first

You cannot optimise what you do not measure. Before any optimisation, know:

- cost per request, by feature
- cost per conversation
- cost per resolved issue, which is the business metric
- the distribution, not just the mean. The p99 conversation is often 20 times the median, and that tail is where agent loops live.

### The optimisation ladder, in order of return

**1. Do not call a model.** The cheapest call is the one you avoid.

- Cache full answers to repeated questions. In support, a large share of questions repeat. A semantic cache with a high similarity threshold can remove 20 to 40 percent of traffic.
- Handle known intents with deterministic code. "What are your opening hours" does not need a model.
- Validate and reject bad input before spending a call.

**2. Route to a smaller model.** The largest single lever, typically 60 to 90 percent on mixed traffic. Classify cheaply, escalate selectively.

Steps 1 and 2 together give a request path where the expensive model is the last resort:

```mermaid
flowchart TD
    A["Incoming request"] --> B{"Valid input?"}
    B -->|no| B1["Reject before spending a call"]
    B -->|yes| C{"Known intent, such as opening hours?"}
    C -->|yes| C1["Deterministic code answers"]
    C -->|no| D{"Semantic cache hit above the similarity threshold?"}
    D -->|yes| D1["Return the cached answer"]
    D -->|no| E["Cheap classifier"]
    E -->|simple| F["Small model"]
    E -->|complex| G["Frontier model"]
```

> [!WARNING]
> A semantic cache can serve the wrong answer to a question that is close in wording but different in meaning ("cancel my order" versus "can I cancel my order"), or serve one customer's personalised answer to another. Keep the threshold high, scope cache keys by tenant, and only cache answers that contain nothing specific to the user who asked.

**3. Prompt caching.** Put the stable prefix, system prompt, tool definitions, few shot examples, at the front, and the variable part at the end. Large savings on repeated prefixes, and it also cuts latency.

> [!WARNING]
> The cache matches on an exact prefix, so one changing byte near the top (a timestamp, the user's name in the system prompt, tool definitions serialised in a different order) turns every call into a miss. On Anthropic's API a cache write also costs more than a normal input token (1.25 times for the default 5 minute lifetime), so a prefix that is rarely reused within that window costs more with caching than without. Check the cached token counts in your logs to confirm hits.

**4. Shrink the context.** Retrieve 5 chunks rather than 15. Strip boilerplate. Summarise history rather than resending it. Project tool results to the needed fields. This compounds, because every token is paid on every turn.

**5. Cap output.** Set `max_tokens` to what the task needs. Instruct brevity in the prompt. Output tokens cost several times input tokens.

> [!TIP]
> When a response hits `max_tokens` it is cut off mid sentence or mid JSON object, and the stop reason says so. Treat that stop reason as a failure in your parser and your metrics, not as a short answer, and size the cap from your real output length distribution rather than a guess.

**6. Batch.** For non interactive work, the batch API is typically about half price.

**7. Reduce agent iterations.** Better tool descriptions and a clearer system prompt mean fewer loops. Going from an average of 6 iterations to 3 halves the cost of the feature.

### Unit economics

Work out what one unit of value costs you, and compare it to what the client charges or saves.

```
cost per resolved support conversation
  = (avg tokens in  * input price
   + avg tokens out * output price
   + retrieval cost
   + reranking cost)
  / resolution rate
```

Dividing by the resolution rate matters: conversations that fail and escalate still cost money. A bot that costs a small amount per conversation but only resolves 40 percent has a real cost per resolution of 2.5 times that.

Compare against the client's cost of a human handled contact. That ratio is your business case and it is what you should put on the slide.

## Latency

### The components

Each stage adds to the total, in this order:

```mermaid
flowchart TD
    A["Network to your server"] --> B["Input validation and auth"]
    B --> C["Retrieval: embedding, search, rerank"]
    C --> D["Model queue time at the provider"]
    D --> E["Time to first token: dominated by input size and model"]
    E --> F["Token generation: dominated by output length and model"]
    F --> G["Tool calls, per iteration, serialised with model calls"]
    G -.->|"next agent iteration"| D
    G --> H["Post processing"]
    H --> I["Network back"]
```

### What actually helps

**Stream.** The single biggest perceived improvement. Time to first token becomes the number that matters, not total duration.

**Show progress.** Status events during retrieval and tool calls. Costs nothing, changes the experience substantially.

**Shrink the input.** Time to first token scales with prompt size. This is another reason to retrieve 5 chunks rather than 15.

**Smaller and faster models.** Latency differences between tiers are large, often several times.

**Parallelise.** Independent tool calls together. Retrieval and intent classification together. Embedding and keyword search together.

**Speculative work.** Start retrieval on a partial query. Pre warm a cache for the likely next step.

**Cache.** A cache hit is near zero latency as well as near zero cost.

**Reduce round trips.** Each agent iteration is a full round trip. Better tools mean fewer iterations means lower latency.

**Move work off the critical path.** Logging, analytics, follow up generation, and summarisation can all happen after the response is sent.

### Targets worth holding yourself to

| Interaction | Time to first token | Total |
|---|---|---|
| Simple chat reply | under 1s | under 5s |
| RAG answer | under 1.5s | under 8s |
| Agent, multi step | under 2s with status events | under 30s |
| Voice | under 1s | continuous |
| Background job | not applicable | minutes is fine |

If you cannot hit the target, change the shape of the interaction rather than accepting a slow one. Move it to a background job with a notification, or break it into a fast first answer followed by detail.

## The trade off

Cost, latency, and quality. You get two. Decide explicitly, per feature, which one you are sacrificing, write it down, and tell the client. A support bot optimises cost and latency. A contract analysis tool optimises quality and accepts both cost and latency.

## From the books

- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 9 "Inference Optimization": covers inference performance metrics (time to first token, time per output token, throughput) and then optimisation at the model level and at the inference service level. Useful for understanding why your provider's latency behaves the way it does, even if you never host a model yourself.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 10 "AI Engineering Architecture and User Feedback": "Step 3. Add Model Router and Gateway" and "Step 4. Reduce Latency with Caches" are the architecture version of rungs 1 to 3 of the ladder above.
- **Designing Machine Learning Systems** (Chip Huyen, O'Reilly, 2022), Chapter 7 "Model Deployment and Prediction Service": the section on batch prediction versus online prediction is the general form of the choice between an interactive call and the batch API.

## Exercise

1. Instrument a real feature and produce the full cost and latency distribution, including p95 and p99.
2. Find your p99 conversation and read its trace. Fix whatever made it expensive.
3. Implement semantic caching and measure the hit rate on a week of real traffic.
4. Implement model routing and measure the blended cost change and the quality change on your eval set. Both numbers, not just the cost.
5. Restructure one prompt to benefit from prompt caching and measure the saving.
6. Calculate the cost per resolved conversation and compare it against a human handled contact.

## You are done when

- You know your cost and latency distribution, not just the average.
- You have implemented routing and caching in a real project with measured results.
- You can state, for each feature you ship, which of cost, latency, and quality you traded away.

## References

**Official docs**

- [Prompt caching (Anthropic)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) - cache breakpoints, lifetimes, and the write and read price multipliers.
- [Prompt caching (OpenAI)](https://developers.openai.com/api/docs/guides/prompt-caching) - automatic prefix caching, the minimum cacheable length, and why static content goes first.
- [Batch processing (Anthropic)](https://platform.claude.com/docs/en/build-with-claude/batch-processing) - the 50 percent discount and the 24 hour processing window for non interactive work.

**Papers**

- [Chen, Zaharia and Zou, 2023, "FrugalGPT: How to Use Large Language Models While Reducing Cost and Improving Performance"](https://arxiv.org/abs/2305.05176) - model cascades and routing, the research behind rung 2 of the ladder.
- [Kwon et al., 2023, "Efficient Memory Management for Large Language Model Serving with PagedAttention"](https://arxiv.org/abs/2309.06180) - the vLLM paper, which explains the batching and memory tricks behind provider throughput and queue time.
- [Leviathan, Kalman and Matias, 2022, "Fast Inference from Transformers via Speculative Decoding"](https://arxiv.org/abs/2211.17192) - how a small draft model speeds up generation without changing the output distribution.
