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

**Query decomposition.** "Compare the refund policy for digital and physical goods" is two retrievals. Split it, retrieve for each, merge.

**Hypothetical document embedding.** Ask the model to write a short fake answer to the question, and embed that instead of the question. The fake answer is stylistically closer to the documents than the question is, so it matches better. Costs an extra call. Worth testing, not always a win.

## Hybrid search

Semantic search finds meaning. Keyword search finds exact strings. You need both.

Vector search fails on: order numbers, SKUs, error codes, proper nouns, acronyms, version numbers, rare technical terms. Those are exactly the things users search for in a support context.

Run both and fuse the results. Reciprocal rank fusion is the standard approach and it needs no score calibration, which is its main virtue since vector similarity and BM25 scores are not comparable.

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
