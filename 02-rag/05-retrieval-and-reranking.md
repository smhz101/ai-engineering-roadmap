# 05. Retrieval, Hybrid Search, and Reranking

Naive vector search gets you to roughly 60 to 70 percent of the quality ceiling. This module covers the rest.

## The retrieval stack

```mermaid
flowchart LR
    A[Query] --> B["Query transformation: rewrite, expand, decompose"]
    B --> C[Vector search]
    B --> D["Keyword search, BM25"]
    B --> E["Metadata filters: tenant, date, source"]
    C --> F[Reciprocal rank fusion]
    D --> F
    E --> F
    F --> G[Rerank with a cross encoder]
    G --> H{Score above the threshold?}
    H -- no --> I[Return no answer]
    H -- yes --> J["Context assembly: parents, dedupe, order, truncate"]
    J --> K[Generation]
```

You do not need all of it on day one. Add stages in this order of value: hybrid search, then reranking, then query rewriting, then parent expansion. Measure after each.

## Query transformation

The user's question is often a bad search query. Three techniques:

**Query rewriting for context.** In a conversation, "what about the second one?" is meaningless standalone. Rewrite it against the history into a self contained query before embedding.

```ts
const REWRITE_PROMPT = `Rewrite the user's latest message into a standalone search query.
Resolve pronouns and references using the conversation. Output only the query.

Conversation:
{{HISTORY}}

Latest message: {{MESSAGE}}`;
```

This single step fixes a large fraction of "the chatbot forgets context" complaints. It is cheap, runs on a small model, and should be in every conversational RAG system.

> [!TIP]
> Skip the rewrite call on the first turn of a conversation, when there is no history to resolve. It saves a model call on every new session and removes a source of drift where the rewriter "improves" a query that was already precise, such as one containing an order number.

**Query decomposition.** "Compare the refund policy for digital and physical goods" is two retrievals. Split it, retrieve for each, merge.

**Hypothetical document embedding.** Ask the model to write a short fake answer to the question, and embed that instead of the question. The fake answer is stylistically closer to the documents than the question is, so it matches better. Costs an extra call. Worth testing, not always a win.

## Hybrid search

Semantic search finds meaning. Keyword search finds exact strings. You need both.

Vector search fails on: order numbers, SKUs, error codes, proper nouns, acronyms, version numbers, rare technical terms. Those are exactly the things users search for in a support context.

Run both and fuse the results. Reciprocal rank fusion is the standard approach and it needs no score calibration, which is its main virtue since vector similarity and BM25 scores are not comparable.

Put together with the reranker and the threshold from later in this module, the default pipeline is:

```mermaid
flowchart TD
    Q["Query (rewritten if conversational)"] --> V["Vector search, top 50"]
    Q --> K["Keyword search (full text or BM25), top 50"]
    V --> F["Reciprocal rank fusion, k = 60"]
    K --> F
    F --> R["Cross encoder reranker, top N = 5"]
    R --> T{"Any result above RELEVANCE_THRESHOLD?"}
    T -- Yes --> C["Context assembly, then generation"]
    T -- No --> N["Reply that the documents have no answer"]
```

```ts
interface Hit { id: string; rank: number }

export function reciprocalRankFusion(
  lists: Hit[][],
  k = 60,
  weights?: number[],
): Map<string, number> {
  const scores = new Map<string, number>();

  lists.forEach((list, listIndex) => {
    const w = weights?.[listIndex] ?? 1;
    for (const hit of list) {
      const contribution = w / (k + hit.rank);
      scores.set(hit.id, (scores.get(hit.id) ?? 0) + contribution);
    }
  });

  return new Map([...scores].sort((a, b) => b[1] - a[1]));
}
```

> [!NOTE]
> The `k = 60` default comes from the original RRF paper (Cormack, Clarke, and Büttcher, 2009), where it was fixed in a pilot run and never tuned. Ranks here are 1 based, matching `ROW_NUMBER()` in the SQL below. Keep them 1 based in both places, or the TypeScript and SQL versions produce different scores for the same lists.

In Postgres you can do both in one query:

```sql
WITH semantic AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY embedding <=> $1::vector) AS rank
  FROM document_chunks
  WHERE tenant_id = $3
  ORDER BY embedding <=> $1::vector
  LIMIT 50
),
keyword AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY ts_rank_cd(tsv, query) DESC) AS rank
  FROM document_chunks, websearch_to_tsquery('english', $2) AS query
  WHERE tenant_id = $3 AND tsv @@ query
  ORDER BY ts_rank_cd(tsv, query) DESC
  LIMIT 50
)
SELECT c.id, c.raw_text, c.document_title, c.section_path, c.page,
       COALESCE(1.0 / (60 + s.rank), 0) + COALESCE(1.0 / (60 + k.rank), 0) AS score
FROM document_chunks c
LEFT JOIN semantic s ON s.id = c.id
LEFT JOIN keyword  k ON k.id = c.id
WHERE s.id IS NOT NULL OR k.id IS NOT NULL
ORDER BY score DESC
LIMIT 20;
```

> [!WARNING]
> Two traps in that query. First, `websearch_to_tsquery` joins unquoted words with AND, so a long natural language question often matches zero rows in the keyword CTE; feed it the rewritten query or extracted keywords, or build an OR query yourself. Second, the semantic CTE asks for 50 rows, but pgvector's default `hnsw.ef_search` of 40 caps what the HNSW index returns, so raise `ef_search` to at least 50 in the same session.

> [!NOTE]
> `ts_rank_cd` is not BM25. The PostgreSQL docs state that its ranking functions use no global information, so there is no corpus wide term rarity in the score. For fusion that matters less, since RRF only uses rank order, but if you need real BM25 use a search engine or a Postgres extension that implements it.

For non English content, choose the right text search configuration, or use a trigram index with `pg_trgm` where no stemmer exists for the language. Urdu and many other languages have no built in Postgres configuration, so trigram similarity is the practical fallback.

## Reranking

The retrieval step optimises for recall: get the right chunk somewhere in the top 50. The reranking step optimises for precision: put it at position 1.

A reranker is a cross encoder. It reads the query and each candidate passage together, rather than comparing two independently computed vectors, which makes it far more accurate and far slower. So you use it on 20 to 50 candidates, not on the whole corpus.

```ts
async function retrieve(query: string, tenantId: string): Promise<Chunk[]> {
  const candidates = await hybridSearch(query, tenantId, { limit: 50 });

  const reranked = await reranker.rank({
    query,
    documents: candidates.map((c) => c.rawText),
    topN: 5,
  });

  return reranked
    .filter((r) => r.relevanceScore > RELEVANCE_THRESHOLD)
    .map((r) => candidates[r.index]);
}
```

> [!IMPORTANT]
> Reranker results come back sorted by relevance, not in input order. `candidates[r.index]` is correct only because `index` points into the list you sent; never zip the reranked list against `candidates` by position.

Reranking is typically the largest single quality improvement after hybrid search, often worth 10 to 20 points of answer accuracy. It adds 100 to 400 ms of latency and a per query cost. For almost every client project, that trade is correct.

**You can rerank with an LLM** if you do not want another vendor: ask a small model to score each passage 0 to 10 for relevance to the query, in one batched call. Slower and more expensive than a dedicated reranker but it uses infrastructure you already have.

## The relevance threshold

Crucial and frequently missed. If nothing in the corpus answers the question, you must return nothing rather than the least irrelevant chunk. A reranker gives you a calibrated score you can threshold on, which vector similarity does not.

```ts
if (reranked.length === 0) {
  return { answer: "I do not have information about that in the available documents.", citations: [] };
}
```

Being able to say "I do not know" is a feature. Demonstrate it in client demos deliberately, because it builds trust in everything else the system says.

## Context assembly

The final step before generation.

- **Expand to parents.** If you indexed small chunks, fetch the parent section for each hit so the model has surrounding context.
- **Deduplicate.** Overlapping chunks from the same section produce repeated text. Merge adjacent chunks from the same document.
- **Order deliberately.** Put the most relevant chunk last, closest to the question, because of the position effects discussed in the foundations. Or put the best first and the question last. Test both on your corpus, the result is corpus dependent.
- **Label each chunk** with an ID the model can cite: `[1]`, `[2]`, and so on, with the source metadata attached.
- **Truncate to budget.** Know your context allowance and enforce it, dropping the lowest ranked chunks first.

```ts
function assembleContext(chunks: Chunk[], budgetTokens: number): string {
  const blocks: string[] = [];
  let used = 0;

  chunks.forEach((c, i) => {
    const block = `[${i + 1}] Source: ${c.documentTitle}`
      + (c.sectionPath.length ? ` > ${c.sectionPath.join(" > ")}` : "")
      + (c.page ? ` (page ${c.page})` : "")
      + `\n${c.rawText}\n`;

    const cost = countTokens(block);
    if (used + cost > budgetTokens) return;
    blocks.push(block);
    used += cost;
  });

  return blocks.join("\n---\n");
}
```

## From the books

- **Hands-On Large Language Models** (Jay Alammar and Maarten Grootendorst, O'Reilly, 2024), Chapter 8 "Semantic Search and Retrieval-Augmented Generation": has separate sections on dense retrieval and on reranking, with code for adding a reranker on top of keyword search. A clean walkthrough of the retrieve then rerank split this module is built on.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 6 "RAG and Agents": the retrieval optimisation part covers query rewriting and hybrid search (term based plus embedding based retrieval, with a reranking step), and discusses the latency each added stage costs.
- **LLM Engineer's Handbook** (Paul Iusztin and Maxime Labonne, Packt, 2024), Chapter 9 "RAG Inference Pipeline": implements self query metadata extraction, filtered vector search, and reranking as one custom retrieval module. Self query, where a model pulls filters such as an author or date out of the question, is a useful addition to the query transformation step here.

## Exercise

1. Build a 30 question eval set over your corpus, each with the ID of the chunk that should be retrieved.
2. Measure recall at 5 for vector only. Then add keyword search and RRF, and measure again. Then add reranking, and measure again. Record all three numbers.
3. Add conversational query rewriting and test it with a 5 turn conversation full of pronouns.
4. Find a question your corpus cannot answer and verify the system says so rather than guessing.
5. Implement parent expansion and compare answer quality on a question that needs surrounding context.

## You are done when

- Hybrid search and reranking are in your default RAG template, not optional extras.
- You have a calibrated relevance threshold and your system can decline to answer.
- You can quote the recall numbers for each stage of your own pipeline.

## References

**Papers**

- [Cormack, Clarke, and Büttcher, 2009, "Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods"](https://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf) - the two page paper behind RRF and the `k = 60` constant.
- [Robertson and Zaragoza, 2009, "The Probabilistic Relevance Framework: BM25 and Beyond"](https://staff.city.ac.uk/~sbrp622/papers/foundations_bm25_review.pdf) - the standard reference for BM25, if you want to know what the keyword half of hybrid search is scoring.
- [Gao et al., 2022, "Precise Zero-Shot Dense Retrieval without Relevance Labels"](https://arxiv.org/abs/2212.10496) - the HyDE paper behind the hypothetical document technique.
- [Khattab and Zaharia, 2020, "ColBERT: Efficient and Effective Passage Search via Contextualized Late Interaction over BERT"](https://arxiv.org/abs/2004.12832) - a middle ground between bi encoders and cross encoders, worth knowing when reranking latency becomes the bottleneck.
- [Liu et al., 2023, "Lost in the Middle: How Language Models Use Long Contexts"](https://arxiv.org/abs/2307.03172) - the evidence for the position effects behind "order deliberately" in context assembly.

**Official docs**

- [An Overview of Cohere's Rerank Model (Cohere)](https://docs.cohere.com/docs/rerank-overview) - a hosted cross encoder reranker API with relevance scores and returned indexes.
- [Retrieve & Re-Rank (Sentence Transformers)](https://www.sbert.net/examples/applications/retrieve_rerank/README.html) - the bi encoder retrieval plus cross encoder reranking pattern with open source models you can self host.

**Articles and guides**

- [Introducing Contextual Retrieval (Anthropic)](https://www.anthropic.com/research/contextual-retrieval) - measured gains from adding BM25 and then a reranker on top of embeddings.
