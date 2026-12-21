# 02. Tokens, Context Windows, and Cost

This module is the one that protects your margin. Developers who skip it quote a fixed price for an AI feature and then discover the token bill eats the project.

## Tokens

A token is a sub word unit produced by the model's tokenizer. Rough rules of thumb for English:

- 1 token is about 4 characters
- 1 token is about 0.75 words
- 1,000 tokens is about 750 words, roughly 1.5 pages of plain text

Urdu, Arabic, Hindi, and other non Latin scripts tokenize far less efficiently, often 2 to 4 times more tokens for the same meaning. If your client's content is in Urdu or Arabic, your cost estimate must account for that. Test it, do not guess.

Code also tokenizes densely. JSON with lots of punctuation and whitespace is wasteful. Minify payloads you send to a model.

### Counting tokens properly

Do not estimate in production. Count.

```ts
// Node, using a tokenizer library such as js-tiktoken or gpt-tokenizer
import { encode } from "gpt-tokenizer";

export function countTokens(text: string): number {
  return encode(text).length;
}
```

```php
<?php
// PHP: use a tokenizer package, or call the provider's count endpoint when one exists.
// A cheap heuristic for budgeting only, never for billing:
function estimate_tokens(string $text): int {
    return (int) ceil(mb_strlen($text) / 4);
}
```

> [!WARNING]
> `mb_strlen($text) / 4` is calibrated on English. For Urdu, Arabic, or code the real count can be two or more times higher, so a budget built on this heuristic for that content will overflow the window or blow the cost estimate. Use it only for rough English sizing.

Note that every provider has its own tokenizer, so a count from one is only an approximation for another.

> [!TIP]
> Anthropic exposes a token counting endpoint that is free to use (it has its own rate limits) and accepts the same system prompt, tools, and messages as a real call. From PHP that is often simpler than porting a tokenizer. Its result is documented as an estimate that can differ slightly from the billed count.

## Context window

The context window is the hard ceiling on input plus output tokens for a single call. Three practical consequences:

**1. You must budget it.** A realistic layout for a RAG chat turn:

```
system prompt                800 tokens
tool / function definitions  600 tokens
retrieved chunks (5 x 400)  2000 tokens
conversation history        3000 tokens
current user message          150 tokens
----------------------------------------
input subtotal              6550 tokens
reserved for output         1500 tokens
```

The same illustrative budget as a chart (8,050 tokens in total; the numbers are an example, not a recommendation):

```mermaid
pie title Illustrative context budget for one RAG chat turn
    "System prompt" : 800
    "Tool definitions" : 600
    "Retrieved chunks" : 2000
    "Conversation history" : 3000
    "Current user message" : 150
    "Reserved for output" : 1500
```

Notice that history is the largest and the only slice that grows on its own. That is the one you must cap.

Write this budget down for every feature you build. When history grows past its allowance, you summarise or truncate, you do not let it silently push out the retrieved context.

**2. Bigger is not automatically better.** Models attend unevenly across a long context. Information at the very start and the very end is used more reliably than information buried in the middle. So:

- put instructions at the top and the actual question at the bottom
- retrieve fewer, better chunks instead of many mediocre ones
- do not paste a 200 page PDF and hope

**3. Cost and latency scale with input.** Time to first token grows with prompt size. A chat that resends 50 turns of history feels slow for a reason.

## Cost

Pricing is per million tokens, and input and output are priced differently, with output typically several times more expensive. Prices change constantly, so the only number that matters is the one on the provider's pricing page today.

### The cost formula

```
cost_per_call = (input_tokens / 1e6 * input_price)
              + (output_tokens / 1e6 * output_price)
              + (cached_input_tokens / 1e6 * cache_read_price)
```

> [!IMPORTANT]
> Read the usage fields carefully. On Anthropic, `input_tokens` excludes cached tokens, which are reported separately as `cache_read_input_tokens` and `cache_creation_input_tokens`. Cache writes are billed at a premium (1.25x the base input price for the default 5 minute cache at the time of writing), and this formula has no term for them.

### Levers that actually reduce cost

| Lever | Typical saving | Trade off |
|---|---|---|
| Use a smaller model for easy tasks | 80 to 95 percent | Lower quality on hard tasks |
| Prompt caching for a stable system prompt | up to 90 percent on the cached part | Only helps repeated prefixes |
| Batch API for non urgent jobs | around 50 percent | Hours of latency |
| Trim retrieved context | proportional | Risk of missing information |
| Summarise old conversation turns | large on long chats | Loses detail |
| Cap max output tokens | caps worst case | Truncated answers if too tight |
| Cache full answers to repeated questions | 100 percent on cache hits | Staleness |

**Model routing** is the single biggest lever. Classify the request first with a cheap model, then send only the hard ones to the expensive model. In most support and classification workloads, 80 percent of traffic does not need a frontier model.

**Prompt caching** rewards putting everything stable at the front of the prompt and everything variable at the end. Design your prompt layout around that from day one.

A cache hit and a cache miss look like this:

```mermaid
sequenceDiagram
    participant App as Your app
    participant API as Model API
    App->>API: Request 1, stable prefix + question A
    Note over API: No cached prefix. Process everything, write prefix to cache
    API-->>App: Answer A, prefix billed as a cache write
    App->>API: Request 2 within the cache lifetime, same prefix + question B
    Note over API: Prefix matches. Read it from cache, process only question B
    API-->>App: Answer B, prefix billed at the cache read price
    App->>API: Request 3, one character changed in the prefix
    Note over API: Prefix differs. Cache miss, full price again
    API-->>App: Answer C
```

The match is exact and runs from the start of the prompt. A timestamp, a user name, or a shuffled tool list near the top breaks the cache for everything after it.

## Build this: a cost calculator

A small script that takes a feature spec and prints a monthly estimate. You will reuse it in every proposal.

```ts
type Pricing = { inputPerM: number; outputPerM: number };

interface Feature {
  name: string;
  callsPerMonth: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  pricing: Pricing;
  cachedInputRatio?: number;  // 0 to 1
  cacheDiscount?: number;     // e.g. 0.1 means cached reads cost 10 percent
}

export function monthlyCost(f: Feature): number {
  const cachedRatio = f.cachedInputRatio ?? 0;
  const discount = f.cacheDiscount ?? 0.1;
  const freshIn = f.avgInputTokens * (1 - cachedRatio);
  const cachedIn = f.avgInputTokens * cachedRatio;

  const perCall =
    (freshIn / 1e6) * f.pricing.inputPerM +
    (cachedIn / 1e6) * f.pricing.inputPerM * discount +
    (f.avgOutputTokens / 1e6) * f.pricing.outputPerM;

  return perCall * f.callsPerMonth;
}
```

> [!NOTE]
> This calculator models cache reads only. It ignores the write premium, the cache lifetime (Anthropic's default is 5 minutes, refreshed on each hit), and the minimum cacheable length (shorter prompts are simply not cached, with no error). Low traffic features rarely hit a warm cache, so set `cachedInputRatio` from measured logs, not hope.

Always quote clients a range, and always add a buffer. Retries, failed parses, and agent loops that take 6 steps instead of 2 are real and they are not in your happy path estimate. A 2x buffer on your first project of a given type is sensible.

## From the books

- **Hands-On Large Language Models** (Jay Alammar and Maarten Grootendorst, O'Reilly, 2024), Chapter 2 "Tokens and Embeddings": runs the same text through several trained tokenizers side by side and explains word, subword, character, and byte level tokens. It is the quickest way to see why token counts differ between providers and languages.
- **Build a Large Language Model (From Scratch)** (Sebastian Raschka, Manning, 2024), Chapter 2 "Working with Text Data": builds the text to token ID pipeline by hand and covers byte pair encoding. Useful if you want to understand, not just measure, why Urdu text costs more.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 5 "Prompt Engineering": includes a section on context length and context efficiency, which backs up this module's advice to budget the window rather than fill it.
- **Prompt Engineering for LLMs** (John Berryman and Albert Ziegler, O'Reilly, 2024), Chapter 2 "Understanding LLMs": has a short section on counting tokens and explains how deterministic tokenizers shape what the model sees.

## Exercise

1. Take a real document from a past client project. Count its tokens. Count the same text translated into Urdu. Compare.
2. Write the context budget for a support chatbot that answers from a 300 page manual. Decide each allocation and justify it.
3. Build the cost calculator. Model three scenarios for a 10,000 conversation per month chatbot: all frontier model, all small model, and routed. Write down the three monthly figures.
4. Instrument one API call in a real project to log input tokens, output tokens, and computed cost to your database. You want this from day one of every AI project.

## You are done when

- You never start an AI feature without writing its context budget and cost estimate first.
- You log token usage per request in every project.
- You can explain prompt caching and have structured at least one prompt to benefit from it.

## Further reading

- Your provider's pricing and prompt caching documentation. Check it monthly.
- Provider docs on batch processing for non interactive workloads.

## References

**Official docs**

- [Token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting) - Anthropic's free count endpoint, with the note that counts are estimates.
- [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) - cache breakpoints, minimum lengths per model, lifetimes, and the exact write and read multipliers.
- [Prompt caching | OpenAI API](https://developers.openai.com/api/docs/guides/prompt-caching) - OpenAI's mostly automatic version, useful for comparing how each provider decides what is cached.
- [Batch processing](https://platform.claude.com/docs/en/build-with-claude/message-batches) - the 50 percent discount and the 24 hour processing window behind the batch row in the levers table.
- [Understand and count tokens | Gemini API](https://ai.google.dev/gemini-api/docs/tokens) - Google's rules of thumb and count API, a third tokenizer to compare against.

**Tools**

- [openai/tiktoken](https://github.com/openai/tiktoken) - fast BPE tokenizer for OpenAI models; the JavaScript ports used in the example above follow the same encodings.

**Papers**

- [Liu et al., 2023, "Lost in the Middle: How Language Models Use Long Contexts"](https://arxiv.org/abs/2307.03172) - the source of the "start and end are used more reliably" advice in this module.
