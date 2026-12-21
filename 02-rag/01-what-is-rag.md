# 01. What RAG Is, and When Not To Use It

RAG stands for retrieval augmented generation. The idea is one sentence long: before asking the model a question, go and find the relevant information and put it in the prompt.

That is it. Everything else is implementation detail.

## Why it exists

Models have no access to your client's data, have a knowledge cutoff, and invent facts when they lack them. RAG fixes all three by making the answer dependent on supplied source text rather than on memorised weights. It also gives you citations, which is often what actually sells the feature to a business.

## The pipeline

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

## When not to use RAG

This is the part most tutorials skip, and it is where you earn your fee as a consultant.

**Do not use RAG when:**

- **The whole corpus fits in the context window comfortably and is used every time.** If the client's knowledge base is 20 pages, just put it in the system prompt and use prompt caching. Simpler, faster, more accurate. A surprising number of "we need a vector database" projects are this.
- **The question is a database query.** "How many orders did we ship last month" is SQL, not semantic search. Give the model a tool that runs a parameterised query. Text to SQL plus a real database beats embedding your orders table, every time.
- **The answer needs computation.** Totals, averages, date arithmetic. Retrieval finds text, it does not calculate. Use a tool.
- **The data is highly structured.** Product catalogues with filters on price, size, and availability want a real search engine with facets, not cosine similarity.
- **Freshness is sub minute.** Index lag is real. If the answer must reflect the state five seconds ago, query the source directly.
- **There is one authoritative document per query, findable by ID.** Just fetch it.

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

## Hybrid architectures

Real systems usually combine approaches. A support assistant might have:

- RAG over the help centre for how to questions
- a SQL tool for order status
- an API tool for shipment tracking
- a handoff tool for anything it cannot answer

The agent chooses which to use. That means RAG is often one tool inside an agent rather than the whole architecture. Keep that in mind as you build, and do not force every question down the retrieval path.

## Exercise

1. Take three real client scenarios from your own history and classify each: RAG, tool or SQL, plain prompt with cached context, or fine tuning. Write one paragraph justifying each.
2. Find a project you would previously have built with RAG that is better served by a database tool. Write down how you would explain the change to the client.
3. Estimate the token cost of putting a 30 page document in every prompt with caching versus running a retrieval pipeline. At what query volume does retrieval win?

## You are done when

- You can talk a client out of a vector database when they do not need one, and explain why that saves them money.
- You can draw the ingestion and retrieval pipeline from memory.
