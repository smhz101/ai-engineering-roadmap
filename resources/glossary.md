# Glossary

Terms you will meet, in plain language.

**Agent** - An LLM running in a loop with tools, where the model decides the next step. The defining property is that control flow is decided by the model, not by your code.

**Agentic RAG** - RAG where an agent decides whether and how to retrieve, rather than retrieval happening unconditionally.

**ANN, approximate nearest neighbour** - Index structures that find near neighbours quickly without checking every vector. HNSW and IVF are the common families.

**BM25** - A keyword ranking function. The standard baseline for lexical search, and the other half of hybrid search.

**Chain of thought** - Prompting the model to reason step by step before answering. Improves multi step tasks. Built in to reasoning models.

**Chunking** - Splitting documents into passages for indexing.

**Context window** - The maximum tokens a model can process in one call, input plus output.

**Context engineering** - Deciding what information goes into the context window, in what order, and in what form. The current framing of what used to be called prompt engineering.

**Cosine similarity** - A measure of how similar two vectors are by the angle between them. The usual similarity metric for embeddings.

**Cross encoder** - A model that reads a query and a document together to score relevance. Used for reranking. More accurate and much slower than comparing embeddings.

**Distillation** - Training a smaller model on the outputs of a larger one.

**Embedding** - A vector representing the meaning of text.

**Eval** - A test for model output, using assertions, a model as judge, or human review.

**Few shot** - Including examples in the prompt. The highest leverage prompting technique.

**Fine tuning** - Further training a model on your own examples to change its behaviour.

**Function calling** - See tool calling.

**Grounding** - Ensuring an answer is derived from supplied source material rather than from model memory.

**Guardrails** - Controls on input and output: validation, moderation, topic limits, rate limits.

**Hallucination** - Confident, fluent, wrong output. Not a bug to be patched, a property of the mechanism.

**HNSW, hierarchical navigable small world** - The ANN index used by most modern vector stores.

**Hybrid search** - Combining semantic and keyword search, usually fused with reciprocal rank fusion.

**Idempotency** - A property where repeating an operation has the same effect as performing it once. Essential for any tool with a side effect.

**Indirect prompt injection** - Instructions hidden in content the model reads, such as a web page or a document, rather than typed by the user. The serious form of prompt injection.

**JSON mode** - A provider flag guaranteeing syntactically valid JSON output. Does not guarantee your schema.

**Knowledge cutoff** - The date after which a model's training data ends.

**LLM as judge** - Using a model to score another model's output against a rubric. Must be validated against human labels before you trust it.

**Lethal trifecta** - The combination of private data access, exposure to untrusted content, and external communication ability. An agent with all three can be made to exfiltrate.

**Lost in the middle** - The tendency for models to use information at the start and end of a long context more reliably than information in the middle.

**MCP, Model Context Protocol** - An open protocol for exposing tools, resources, and prompts to AI applications.

**MRR, mean reciprocal rank** - A retrieval metric sensitive to the rank of the first correct result.

**Multimodal** - Handling more than text: images, audio, video.

**Parent document retrieval** - Indexing small chunks for precision but returning their larger parent sections for context.

**pgvector** - A Postgres extension adding a vector type and similarity search. The sensible default vector store for most projects.

**Prompt caching** - Provider caching of a repeated prompt prefix, giving large cost and latency savings. Rewards putting stable content first.

**Prompt injection** - Getting a model to follow instructions from untrusted content.

**Quantisation** - Storing model weights or vectors at lower precision to save memory, with some quality loss.

**RAG, retrieval augmented generation** - Retrieving relevant information and putting it in the prompt before generating.

**Reasoning model** - A model trained to produce internal reasoning before answering. Better on hard problems, slower and more expensive, and you are usually billed for the hidden reasoning tokens.

**Recall at k** - The fraction of queries where a correct result appears in the top k. The ceiling on RAG answer quality.

**Reranking** - Re scoring retrieved candidates with a cross encoder to improve precision. Usually the largest single quality win after hybrid search.

**RRF, reciprocal rank fusion** - Merging ranked lists by summing one over a constant plus rank. Needs no score calibration, which is why it is the standard for hybrid search.

**Semantic cache** - Caching answers by query similarity rather than exact match.

**Structured output** - Constraining generation to conform to a schema.

**System prompt** - Standing instructions to the model. Guidance, not a security boundary.

**Temperature** - Sampling randomness. Near zero for structured and factual tasks.

**Time to first token, TTFT** - How long until the first output token arrives. The number that determines perceived speed.

**Token** - A sub word unit. The unit of billing and of context limits.

**Tool calling** - The mechanism by which a model requests that your code run a function and return the result. The model never executes anything itself.

**Vector database** - A store for embeddings with fast nearest neighbour search and metadata filtering.
