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

Note that every provider has its own tokenizer, so a count from one is only an approximation for another.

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

Always quote clients a range, and always add a buffer. Retries, failed parses, and agent loops that take 6 steps instead of 2 are real and they are not in your happy path estimate. A 2x buffer on your first project of a given type is sensible.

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
