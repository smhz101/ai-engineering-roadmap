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

**3. Prompt caching.** Put the stable prefix, system prompt, tool definitions, few shot examples, at the front, and the variable part at the end. Large savings on repeated prefixes, and it also cuts latency.

**4. Shrink the context.** Retrieve 5 chunks rather than 15. Strip boilerplate. Summarise history rather than resending it. Project tool results to the needed fields. This compounds, because every token is paid on every turn.

**5. Cap output.** Set `max_tokens` to what the task needs. Instruct brevity in the prompt. Output tokens cost several times input tokens.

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

```
network to your server
input validation and auth
retrieval (embedding + search + rerank)
model queue time at the provider
time to first token          <- dominated by input size and model
token generation             <- dominated by output length and model
tool calls (per iteration, serialised with model calls)
post processing
network back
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
