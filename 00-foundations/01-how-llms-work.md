# 01. How LLMs Actually Work

You do not need the maths. You need an accurate mental model, because almost every production bug in an AI system comes from a wrong mental model of what the thing is doing.

## The one sentence version

A large language model is a function that takes a sequence of tokens and returns a probability distribution over the next token. Everything else, chat, agents, RAG, tool calling, is scaffolding built on top of that single operation, called repeatedly.

## What follows from that

**1. It has no memory.** Each API call is stateless. "Conversation history" means you resend the entire conversation every single time. If a chat feels like it remembers, it is because your code is replaying the transcript. This is why long chats get slower and more expensive, and why context management is an engineering problem, not a model feature.

**2. It does not look things up.** The weights encode statistical patterns from training data. There is no database inside. When it states a fact, it is producing the most likely continuation, which usually matches reality for well represented facts and sometimes does not. That failure mode is called hallucination, and it is not a bug to be patched, it is the default behaviour of the mechanism. RAG and tool calling exist to give it real sources.

**3. It has a knowledge cutoff.** Anything after training is unknown to it. This matters enormously for client work: a model will confidently describe a deprecated API.

**4. It is non deterministic by default.** Sampling introduces randomness. Set temperature to 0 and you get closer to deterministic, but not guaranteed identical, output across runs or across model versions. Never write a test that asserts exact string equality on model output.

**5. Output quality depends on what is in the context.** The model cannot reason about information it does not have. Most "the AI is dumb" complaints are actually "the prompt did not contain the needed information".

**6. Everything is tokens.** Not words, not characters. This affects cost, limits, and some strange behaviours like poor arithmetic and trouble counting letters in a word.

## The pieces, named

**Tokens.** Sub word chunks. "unbelievable" might be three tokens. Numbers are split oddly, which is part of why models are weak at arithmetic without a calculator tool.

**Context window.** The maximum number of tokens the model can see at once, input plus output. Current frontier models range from roughly 128k to over a million tokens. A large window is not free: cost and latency scale with input, and attention quality degrades in the middle of very long contexts. This is the "lost in the middle" effect, and it is why stuffing a whole knowledge base into the prompt is usually worse than retrieving the right 5 chunks.

**Temperature.** Controls sampling randomness. Near 0 for extraction, classification, and anything structured. Higher, around 0.7 to 1.0, for brainstorming and creative copy. For most client work you want low temperature.

**Top p.** Nucleus sampling. Tune temperature or top p, not both. Leave top p alone until you have a reason.

**Max tokens.** A cap on the output. Set it. An unbounded generation is an unbounded bill.

**System prompt.** The instruction block the model treats as its standing orders. It is stronger than a user message but it is not a security boundary. Users can and will try to override it.

**Stop sequences.** Strings that halt generation. Useful for custom formats.

**Pretraining vs post training.** Pretraining builds the base next token predictor. Post training, which includes supervised fine tuning and reinforcement learning from human feedback, is what turns it into something that follows instructions and declines harmful requests. The "personality" and the refusals both come from post training.

**Reasoning models.** Some models are trained to produce an internal chain of reasoning before answering, and you are often billed for those hidden tokens. They are better at maths, planning, and multi step logic, and worse on cost and latency. Use them for hard problems, not for summarising a support ticket.

## Mental model to hold onto

Treat the model as a very capable, very well read contractor with total amnesia, no internet access, and an eagerness to please that sometimes overrides accuracy. Your job as the engineer is to:

- give it exactly the right information each time (context engineering)
- give it tools when it needs real data or real actions (tool calling)
- constrain its output so your code can rely on it (structured output)
- verify what it produced (evals and guardrails)

That list is essentially the whole of AI engineering.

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
