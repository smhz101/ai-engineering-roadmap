# 04. Vector Databases

A vector database stores embeddings and answers nearest neighbour queries quickly, usually with metadata filtering alongside.

## Do you need a dedicated one?

Often not. Decide by scale and by what your stack already has.

| Corpus size | Recommendation |
|---|---|
| Under about 10,000 chunks | Postgres with pgvector, or even an in memory array. Exact search is fast enough. |
| 10,000 to 1,000,000 | Postgres with pgvector and an HNSW index, or a dedicated store if you need advanced features. |
| Over 1,000,000, or high QPS | A dedicated vector database. |

For agency work, **Postgres with pgvector is the right default**. The client already has Postgres or can have it, your Laravel or Node app already talks to it, you get transactions, joins to real business tables, and one fewer vendor on the invoice. Reach for a dedicated store when you have a measured reason.

## Postgres with pgvector

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE document_chunks (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL,
  document_id    uuid NOT NULL,
  parent_id      uuid,
  raw_text       text NOT NULL,
  embedded_text  text NOT NULL,
  document_title text NOT NULL,
  section_path   text[] NOT NULL DEFAULT '{}',
  page           integer,
  content_hash   text NOT NULL,
  embedding_model text NOT NULL,
  embedding      vector(1536) NOT NULL,
  -- generated column for keyword search
  tsv            tsvector GENERATED ALWAYS AS (to_tsvector('english', raw_text)) STORED,
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ON document_chunks USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE INDEX ON document_chunks USING gin (tsv);
CREATE INDEX ON document_chunks (tenant_id, document_id);
CREATE UNIQUE INDEX ON document_chunks (tenant_id, content_hash);
```

Query:

```sql
SELECT id, raw_text, document_title, section_path, page,
       1 - (embedding <=> $1::vector) AS similarity
FROM document_chunks
WHERE tenant_id = $2
ORDER BY embedding <=> $1::vector
LIMIT 20;
```

`<=>` is cosine distance, so similarity is `1 - distance`. Use `<->` for L2 and `<#>` for negative inner product, matching whichever operator class your index uses. Mismatching the operator and the index means Postgres silently ignores your index and does a sequential scan.

### Index tuning

- **HNSW** is the right choice for most workloads: better recall and query speed than IVFFlat, slower to build and more memory.
- `m` controls graph connectivity, higher means better recall and more memory. 16 is a good default.
- `ef_construction` controls build quality, higher is slower to build and better quality. 64 is a reasonable default.
- At query time, `SET hnsw.ef_search = 100;` raises recall at the cost of latency. Tune this against your eval set, it is the main runtime quality lever.

### Filtered search

Metadata filtering with ANN indexes is subtle. A restrictive filter can cause the index to return fewer than `k` results, because it searches the graph and then filters. Mitigations:

- Over fetch, then filter, then truncate.
- For a highly selective filter, such as a single tenant with few documents, a filtered exact scan is often faster than ANN. Measure both.
- Partition by tenant if you are multi tenant at scale.

**Always filter by tenant in the query itself, not in application code after retrieval.** A RAG system that leaks one client's documents to another is a serious incident, and it is an easy mistake because semantic search does not respect your mental model of ownership.

## Laravel integration

```php
<?php

namespace App\Services\Rag;

use Illuminate\Support\Facades\DB;

final class PgVectorStore
{
    public function __construct(private int $dimensions = 1536) {}

    /** @param list<float> $vector @return list<array<string,mixed>> */
    public function search(array $vector, string $tenantId, int $limit = 20): array
    {
        $literal = '[' . implode(',', array_map(
            static fn (float $v) => rtrim(rtrim(number_format($v, 8, '.', ''), '0'), '.'),
            $vector,
        )) . ']';

        return DB::select(
            'SELECT id, raw_text, document_title, section_path, page,
                    1 - (embedding <=> ?::vector) AS similarity
             FROM document_chunks
             WHERE tenant_id = ?
             ORDER BY embedding <=> ?::vector
             LIMIT ?',
            [$literal, $tenantId, $literal, $limit],
        );
    }

    /** @param list<array{id:string,vector:list<float>,payload:array}> $rows */
    public function upsert(array $rows, string $tenantId): void
    {
        DB::transaction(function () use ($rows, $tenantId) {
            foreach (array_chunk($rows, 200) as $batch) {
                // build a multi row insert with ON CONFLICT (tenant_id, content_hash) DO UPDATE
                // omitted for brevity, but batch it: one insert per row will be slow
            }
        });
    }
}
```

## Dedicated vector databases

When you do need one, the main options differ mostly in operational model rather than in retrieval quality:

- **Managed cloud services**: least operational work, per vector or per pod pricing, data leaves your infrastructure.
- **Self hosted open source**: full control, you own the uptime.
- **Search engines with vector support**: compelling when you also need strong keyword search and faceting in the same system, which is common for e commerce.

Evaluate on: filtering performance, hybrid search support, reranking support, multi tenancy model, backup and restore, and total cost at your projected scale. Not on benchmark QPS, which you will never approach.

## Exercise

1. Stand up pgvector locally, index 10,000 chunks, and measure p50 and p95 query latency with and without the HNSW index.
2. Tune `hnsw.ef_search` across 20, 60, 100, 200 and record recall against your eval set at each. Pick a value.
3. Implement tenant filtering and write a test that proves tenant A cannot retrieve tenant B's chunks.
4. Implement batched upsert with conflict handling on content hash, and verify reindexing unchanged content is a no op.

## You are done when

- You can set up and tune pgvector without looking anything up.
- You have a test proving tenant isolation in retrieval.
- You can justify to a client why they do or do not need a separate vector database.
