# 03. Embeddings

An embedding is a list of numbers that represents the meaning of a piece of text, such that similar meanings land near each other in that space.

## What you need to know

- A model maps text to a fixed length vector, commonly 768, 1024, 1536, or 3072 dimensions.
- Similarity is measured with cosine similarity, which ranges from -1 to 1. In practice, for normalised embeddings, you will see values between about 0 and 1.
- **Query and document must be embedded by the same model.** Mixing models produces nonsense silently, with no error. This is a top three RAG bug.
- Changing embedding model means reindexing everything. Choose deliberately and record the model name and version in your index metadata.

## Choosing an embedding model

Criteria:

- **Retrieval quality on your domain.** Public leaderboards are a starting point, not an answer. Test on your corpus.
- **Dimensions.** More dimensions usually means slightly better quality and definitely more storage and slower search. Some models support truncating dimensions with minimal quality loss, which is a useful lever.
- **Multilingual support.** Essential if the corpus or the users are not English. For Urdu, Arabic, or mixed language content, test specifically. Many English first models degrade badly.
- **Max input length.** Must comfortably exceed your chunk size plus context header.
- **Cost.** Embeddings are cheap compared with generation, but a 500,000 chunk corpus still adds up, and reindexing multiplies it.
- **Self hostable or not.** Matters for data residency.
- **Asymmetric support.** Some models are trained with separate query and document prefixes or instructions. If yours is, use them. It matters.

## Storage arithmetic

```
bytes = n_chunks * n_dimensions * 4     (float32)
```

100,000 chunks at 1536 dimensions is roughly 600 MB of raw vectors, before index overhead. Quantising to int8 cuts that by four with a small quality cost, and binary quantisation cuts it by 32 with a larger one. For most client projects this never matters. For a million chunk corpus it decides your infrastructure.

## Implementation

```ts
const EMBEDDING_MODEL = "your-embedding-model";
const BATCH_SIZE = 96;

export async function embedChunks(chunks: Chunk[]): Promise<void> {
  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    const vectors = await withRetry(() =>
      llm.embed(batch.map((c) => c.text))
    );

    await vectorStore.upsert(batch.map((c, j) => ({
      id: c.id,
      vector: vectors[j],
      payload: {
        rawText: c.rawText,
        documentId: c.documentId,
        documentTitle: c.documentTitle,
        sectionPath: c.sectionPath,
        page: c.page,
        parentId: c.parentId,
        tenantId: c.tenantId,
        embeddingModel: EMBEDDING_MODEL,   // record it
        updatedAt: c.updatedAt,
      },
    })));
  }
}

export async function embedQuery(q: string): Promise<number[]> {
  // If your model uses asymmetric prefixes, apply the query prefix here.
  const [vector] = await llm.embed([q]);
  return vector;
}
```

Batch aggressively. One call with 96 texts is far faster and cheaper in request overhead than 96 calls.

## Common mistakes

1. **Embedding the raw chunk without the context header.** Covered in the chunking module. Fix this first.
2. **Different model for query and documents.** Add an assertion that compares the `embeddingModel` in the index against the configured one at startup.
3. **Embedding text with boilerplate.** Cookie banners and nav menus in every chunk make every chunk look similar to every other chunk.
4. **Normalising twice or not at all.** Know whether your model returns normalised vectors and whether your store expects them. Cosine distance on unnormalised vectors with a store configured for dot product gives wrong rankings.
5. **Treating similarity scores as absolute.** A score of 0.78 means nothing on its own. Thresholds must be calibrated per model and per corpus, by looking at the score distribution of known good and known bad matches in your eval set.
6. **Assuming semantic search finds exact strings.** It does not reliably find an order number, a SKU, or an error code. That is what keyword search is for. See the retrieval module.

## Caching

Cache embeddings by content hash. During development you will reindex many times, and paying for the same embeddings repeatedly is avoidable.

```ts
async function embedWithCache(text: string): Promise<number[]> {
  const key = `emb:${EMBEDDING_MODEL}:${sha256(text)}`;
  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached);

  const [vector] = await llm.embed([text]);
  await redis.set(key, JSON.stringify(vector), "EX", 60 * 60 * 24 * 30);
  return vector;
}
```

## Exercise

1. Embed the same 200 chunks with two different embedding models. Run the same 20 queries against both. Compare which returns the correct chunk in the top 3.
2. If any of your content is not English, run the same test on non English queries and compare degradation.
3. Plot the similarity score distribution for known relevant and known irrelevant pairs from your eval set. Pick a threshold from the plot, not from a guess.
4. Add a startup assertion that fails loudly if the configured embedding model does not match the one recorded in the index.

## You are done when

- Your index records its embedding model and your app refuses to start on a mismatch.
- You have measured, not assumed, which embedding model suits your corpus.
- You understand why semantic search alone will not find an order number.
