# 01. What RAG Is, and When Not To Use It

RAG stands for retrieval augmented generation. The idea is one sentence long: before asking the model a question, go and find the relevant information and put it in the prompt.

That is it. Everything else is implementation detail.

## Why it exists

Models have no access to your client's data, have a knowledge cutoff, and invent facts when they lack them. RAG fixes all three by making the answer dependent on supplied source text rather than on memorised weights. It also gives you citations, which is often what actually sells the feature to a business.

## The pipeline

The two halves run at different times: ingestion when documents change, retrieval on every question.

```mermaid
flowchart TD
    subgraph ingest["Ingestion, offline, runs when documents change"]
        A[Source documents] --> B[Clean and normalise]
        B --> C[Chunk into passages]
        C --> D[Add context header]
        D --> E[Embed each chunk]
        E --> F[("Vector store: vectors, text, metadata")]
    end

    subgraph retrieve["Retrieval, online, runs per question"]
        Q[User question] --> R[Rewrite into a standalone query]
        R --> S[Embed query]
        S --> T[Vector search]
        R --> U[Keyword search]
        T --> V[Fuse the ranked lists]
        U --> V
        V --> W[Rerank with a cross encoder]
        W --> X{Anything above the threshold?}
        X -- no --> Y[Say you do not have that information]
        X -- yes --> Z[Assemble context]
        Z --> AA[Generate answer with citations]
        AA --> AB[Verify groundedness]
    end

    F -.-> T
    F -.-> U
```

Most RAG systems that fail do so in the ingestion half. Retrieval quality is capped by chunk quality, and no amount of prompt tuning recovers from badly chunked source material.

> [!IMPORTANT]
> The query must go through the same embedding model as the chunks did at ingestion. The two halves often live in different code (a queue worker and a web request), which is exactly how they drift apart. Keep the model name in one shared config value.

## When not to use RAG

This is the part most tutorials skip, and it is where you earn your fee as a consultant.

**Do not use RAG when:**

- **The whole corpus fits in the context window comfortably and is used every time.** If the client's knowledge base is 20 pages, just put it in the system prompt and use prompt caching. Simpler, faster, more accurate. A surprising number of "we need a vector database" projects are this.
- **The question is a database query.** "How many orders did we ship last month" is SQL, not semantic search. Give the model a tool that runs a parameterised query. Text to SQL plus a real database beats embedding your orders table, every time.
- **The answer needs computation.** Totals, averages, date arithmetic. Retrieval finds text, it does not calculate. Use a tool.
- **The data is highly structured.** Product catalogues with filters on price, size, and availability want a real search engine with facets, not cosine similarity.
- **Freshness is sub minute.** Index lag is real. If the answer must reflect the state five seconds ago, query the source directly.
- **There is one authoritative document per query, findable by ID.** Just fetch it.

Walk a proposed feature through those checks in order before you agree to build a retrieval pipeline:

```mermaid
flowchart TD
    Q1{"Whole corpus fits the context window<br/>and is used every time?"}
    Q1 -- Yes --> A1["System prompt plus prompt caching"]
    Q1 -- No --> Q2{"Is the question a database query?"}
    Q2 -- Yes --> A2["Tool that runs a parameterised SQL query"]
    Q2 -- No --> Q3{"Does the answer need computation?"}
    Q3 -- Yes --> A3["Use a tool"]
    Q3 -- No --> Q4{"Is the data highly structured?"}
    Q4 -- Yes --> A4["Real search engine with facets"]
    Q4 -- No --> Q5{"Must freshness be sub minute?"}
    Q5 -- Yes --> A5["Query the source directly"]
    Q5 -- No --> Q6{"One authoritative document per query,<br/>findable by ID?"}
    Q6 -- Yes --> A6["Just fetch it"]
    Q6 -- No --> A7["Use RAG"]
```

Run the tree per question type, not per project. A single assistant can land on three different leaves, which is the hybrid architecture described below.

> [!TIP]
> Anthropic's contextual retrieval write up gives a concrete line for the first check: a knowledge base under about 200,000 tokens can go straight into the prompt, with prompt caching keeping the repeated cost down. That is roughly 500 pages, far more than most small business corpora.

> [!WARNING]
> When the answer is "a tool that runs SQL", give that tool a read only database user that can see only the current tenant's rows. Model written SQL running with your application's full credentials is one prompt injection away from a data leak or a dropped table.

**Use RAG when:**

- The corpus is large, unstructured, and natural language: policies, manuals, contracts, support history, documentation, research.
- Questions are phrased differently from the source text, so keyword search alone misses.
- Users need citations back to source documents.
- The content changes often enough that fine tuning is impractical, which is almost always.

## RAG versus fine tuning

A question clients ask constantly, usually having read that fine tuning is the "serious" option.

| | RAG | Fine tuning |
|---|---|---|
| Teaches new facts | Yes | Poorly |
| Teaches format, tone, style | Poorly | Yes |
| Updating content | Reindex, minutes | Retrain, days |
| Citations | Natural | Not possible |
| Cost to set up | Low | High |
| Cost per query | Higher, bigger prompts | Lower, shorter prompts |

The short version to tell a client: RAG for knowledge, fine tuning for behaviour. Most of the time they want RAG, and a good prompt handles the style. Start with RAG, reach for fine tuning only when you have measured that prompting cannot get you there.

> [!NOTE]
> Deletion is a quiet argument for RAG. Removing a document from an index takes one query; removing a fact from fine tuned weights means retraining. When a client has to honour a takedown or a data deletion request, that difference matters more than any quality comparison.

## Hybrid architectures

Real systems usually combine approaches. A support assistant might have:

- RAG over the help centre for how to questions
- a SQL tool for order status
- an API tool for shipment tracking
- a handoff tool for anything it cannot answer

The agent chooses which to use. That means RAG is often one tool inside an agent rather than the whole architecture. Keep that in mind as you build, and do not force every question down the retrieval path.

## From the books

- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 6 "RAG and Agents": treats RAG as a retriever plus a generator and frames retrieval as building the right context for each query. Useful for the vocabulary you will hear in client calls, and it places RAG next to agents, the same way this module treats RAG as one tool among several.
- **Hands-On Large Language Models** (Jay Alammar and Maarten Grootendorst, O'Reilly, 2024), Chapter 8 "Semantic Search and Retrieval-Augmented Generation": builds up from semantic search to RAG step by step, with grounded generation examples against an API and with local models. Read it if you want to see each stage of the pipeline above as runnable code.
- **LLM Engineer's Handbook** (Paul Iusztin and Maxime Labonne, Packt, 2024), Chapter 4 "RAG Feature Pipeline" and Chapter 9 "RAG Inference Pipeline": splits RAG into an offline feature pipeline and an online inference pipeline, the same two halves as the diagram above, and implements both as separate deployable services.

## Exercise

1. Take three real client scenarios from your own history and classify each: RAG, tool or SQL, plain prompt with cached context, or fine tuning. Write one paragraph justifying each.
2. Find a project you would previously have built with RAG that is better served by a database tool. Write down how you would explain the change to the client.
3. Estimate the token cost of putting a 30 page document in every prompt with caching versus running a retrieval pipeline. At what query volume does retrieval win?

## You are done when

- You can talk a client out of a vector database when they do not need one, and explain why that saves them money.
- You can draw the ingestion and retrieval pipeline from memory.

## References

**Papers**

- [Lewis et al., 2020, "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks"](https://arxiv.org/abs/2005.11401) - the paper that named RAG; worth reading for the original retriever plus generator framing.
- [Karpukhin et al., 2020, "Dense Passage Retrieval for Open-Domain Question Answering"](https://arxiv.org/abs/2004.04906) - showed that learned dense embeddings can beat keyword retrieval for question answering, which is why vector search became the default first stage.

**Articles and guides**

- [Introducing Contextual Retrieval (Anthropic)](https://www.anthropic.com/research/contextual-retrieval) - the 200,000 token rule of thumb for skipping RAG, plus measured gains from contextual chunks, hybrid search, and reranking.

**Official docs**

- [Prompt caching (Claude Platform Docs)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) - how to cache a large, stable system prompt, which is the alternative to RAG for small corpora.

