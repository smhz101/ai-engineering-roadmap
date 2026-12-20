# 01. How LLMs Actually Work

You do not need the maths. You need an accurate mental model, because almost every production bug in an AI system comes from a wrong mental model of what the thing is doing.

## The one sentence version

A large language model is a function that takes a sequence of tokens and returns a probability distribution over the next token. Everything else, chat, agents, RAG, tool calling, is scaffolding built on top of that single operation, called repeatedly.

The full request lifecycle looks like this:

```mermaid
flowchart TD
    A["Your text"] --> B["Tokenizer"]
    B --> C["Token IDs"]
    C --> D["Model computes a probability distribution over the next token"]
    D --> E["Sampling picks one token (temperature, top p)"]
    E --> F{"Stop sequence, end token, or max tokens reached?"}
    F -- No --> G["Append the new token to the input"]
    G --> D
    F -- Yes --> H["Detokenize"]
    H --> I["Text returned to your code"]
```

Every word of a long answer goes through that loop once. That is why output tokens cost more and take longer than input tokens: the input is processed in one pass, the output one token at a time.

## What follows from that

**1. It has no memory.** Each API call is stateless. "Conversation history" means you resend the entire conversation every single time. If a chat feels like it remembers, it is because your code is replaying the transcript. This is why long chats get slower and more expensive, and why context management is an engineering problem, not a model feature.

Here is what "memory" actually looks like on the wire:

```mermaid
sequenceDiagram
    participant U as User
    participant A as Your app
    participant M as Model API
    U->>A: Message 1
    A->>M: System prompt + message 1
    M-->>A: Reply 1
    A->>A: Store message 1 and reply 1
    U->>A: Message 2
    A->>M: System prompt + message 1 + reply 1 + message 2
    M-->>A: Reply 2
```

**2. It does not look things up.** The weights encode statistical patterns from training data. There is no database inside. When it states a fact, it is producing the most likely continuation, which usually matches reality for well represented facts and sometimes does not. That failure mode is called hallucination, and it is not a bug to be patched, it is the default behaviour of the mechanism. RAG and tool calling exist to give it real sources.

**3. It has a knowledge cutoff.** Anything after training is unknown to it. This matters enormously for client work: a model will confidently describe a deprecated API.

**4. It is non deterministic by default.** Sampling introduces randomness. Set temperature to 0 and you get closer to deterministic, but not guaranteed identical, output across runs or across model versions. Never write a test that asserts exact string equality on model output.

> [!NOTE]
> Temperature 0 picks the most likely token at each step, but batched GPU inference can still produce tiny numeric differences that flip a close choice, and one different token changes everything after it. Some reasoning models also ignore or reject the temperature parameter, so check the model's docs before relying on it.

**5. Output quality depends on what is in the context.** The model cannot reason about information it does not have. Most "the AI is dumb" complaints are actually "the prompt did not contain the needed information".

**6. Everything is tokens.** Not words, not characters. This affects cost, limits, and some strange behaviours like poor arithmetic and trouble counting letters in a word.

## The pieces, named

**Tokens.** Sub word chunks. "unbelievable" might be three tokens. Numbers are split oddly, which is part of why models are weak at arithmetic without a calculator tool.

**Context window.** The maximum number of tokens the model can see at once, input plus output. Current frontier models range from roughly 128k to over a million tokens. A large window is not free: cost and latency scale with input, and attention quality degrades in the middle of very long contexts. This is the "lost in the middle" effect, and it is why stuffing a whole knowledge base into the prompt is usually worse than retrieving the right 5 chunks.

**Temperature.** Controls sampling randomness. Near 0 for extraction, classification, and anything structured. Higher, around 0.7 to 1.0, for brainstorming and creative copy. For most client work you want low temperature.

**Top p.** Nucleus sampling. Tune temperature or top p, not both. Leave top p alone until you have a reason.

**Max tokens.** A cap on the output. Set it. An unbounded generation is an unbounded bill.

> [!WARNING]
> When a reply hits the cap, it is cut off mid sentence or mid JSON object and the API still returns success. The response tells you why it stopped (`stop_reason: "max_tokens"` on Anthropic, `finish_reason: "length"` on OpenAI Chat Completions). Check that field on every call before you trust the output.

**System prompt.** The instruction block the model treats as its standing orders. It is stronger than a user message but it is not a security boundary. Users can and will try to override it.

**Stop sequences.** Strings that halt generation. Useful for custom formats.

**Pretraining vs post training.** Pretraining builds the base next token predictor. Post training, which includes supervised fine tuning and reinforcement learning from human feedback, is what turns it into something that follows instructions and declines harmful requests. The "personality" and the refusals both come from post training.

**Reasoning models.** Some models are trained to produce an internal chain of reasoning before answering, and you are often billed for those hidden tokens. They are better at maths, planning, and multi step logic, and worse on cost and latency. Use them for hard problems, not for summarising a support ticket.

> [!WARNING]
> Hidden reasoning tokens are billed as output tokens, the expensive kind, and on some APIs they also count against your output cap. A tight max tokens setting on a reasoning model can spend the whole budget thinking and return an empty or truncated answer.

## Mental model to hold onto

Treat the model as a very capable, very well read contractor with total amnesia, no internet access, and an eagerness to please that sometimes overrides accuracy. Your job as the engineer is to:

- give it exactly the right information each time (context engineering)
- give it tools when it needs real data or real actions (tool calling)
- constrain its output so your code can rely on it (structured output)
- verify what it produced (evals and guardrails)

That list is essentially the whole of AI engineering.

## From the books

- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 2 "Understanding Foundation Models": covers training data, post-training (supervised finetuning and preference finetuning) and sampling strategies, and closes with a section on the probabilistic nature of AI. Read it for the reasoning behind points 4 and 5 above and for a fuller treatment of pretraining versus post training.
- **Hands-On Large Language Models** (Jay Alammar and Maarten Grootendorst, O'Reilly, 2024), Chapter 3 "Looking Inside Large Language Models": walks through the forward pass, how a single token is chosen from the probability distribution, and why caching keys and values speeds up generation. Its illustrations match the lifecycle diagram in this module.
- **Prompt Engineering for LLMs** (John Berryman and Albert Ziegler, O'Reilly, 2024), Chapter 2 "Understanding LLMs": frames the model as a document completer that works one token at a time, then covers hallucinations, deterministic tokenizers, why models cannot inspect individual letters, and temperature. It is the most practitioner friendly version of this module.
- **Build a Large Language Model (From Scratch)** (Sebastian Raschka, Manning, 2024), Chapter 4 "Implementing a GPT Model from Scratch": you build a small GPT style model in PyTorch and write the generation loop yourself. Optional, but doing it once removes any remaining mystery about "next token prediction".

## Exercise

1. Pick any model API. Send the same prompt 5 times at temperature 1.0 and 5 times at temperature 0. Diff the outputs. Write down what you observe.
2. Build a tiny chat loop in your language of choice that maintains history as an array and resends it. Print the token count of the request on every turn. Watch it grow.
3. Ask a model a factual question about something released after its cutoff. Note how it answers. Then ask it what its knowledge cutoff is. Compare.

## You are done when

- You can explain, without notes, why a chatbot "remembering" a conversation is your code's job and not the model's.
- You can explain why a 1M token context window does not remove the need for RAG.
- You have seen non determinism with your own eyes and stopped writing exact match assertions.

## Further reading

- The provider documentation for whichever model you use. Read the concepts page, not just the API reference.
- Search for "Lost in the Middle: How Language Models Use Long Contexts" for the context degradation result.
- Search for "Attention Is All You Need" if you want the original transformer paper. Optional. You can be an excellent AI engineer without it.

## References

**Papers**

- [Vaswani et al., 2017, "Attention Is All You Need"](https://arxiv.org/abs/1706.03762) - the original transformer paper; skim the architecture figure and skip the rest unless you are curious.
- [Kaplan et al., 2020, "Scaling Laws for Neural Language Models"](https://arxiv.org/abs/2001.08361) - why bigger models trained on more data kept getting better, which explains the shape of today's model tiers.
- [Liu et al., 2023, "Lost in the Middle: How Language Models Use Long Contexts"](https://arxiv.org/abs/2307.03172) - the evidence that information in the middle of a long context is used less reliably.

**Articles and guides**

- [Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) - Anthropic's take on treating the context window as a finite resource, the practical consequence of the stateless model.
- [openai/tiktoken](https://github.com/openai/tiktoken) - the BPE tokenizer used by OpenAI models; run a few strings through it to see tokens for yourself.
