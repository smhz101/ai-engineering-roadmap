# 02. Ingestion and Chunking

Chunking is the highest leverage and most neglected part of RAG. Get this wrong and nothing downstream saves you.

## The goal

Produce passages that are:

- **Self contained.** Readable without the surrounding document. A chunk that says "This is not permitted under clause 4" is useless if clause 4 is in another chunk.
- **Semantically coherent.** One topic per chunk. Mixed topics produce muddy embeddings that match nothing well.
- **Right sized.** Big enough to answer a question, small enough not to dilute.
- **Traceable.** Every chunk knows its source document, page, and section, so you can cite it.

## Loading and cleaning

Before chunking, normalise. Garbage in the chunk is garbage in the embedding.

- **PDFs**: extract text with a proper library. Scanned PDFs need OCR. Check whether the PDF has a text layer before assuming it does, because a silently empty extraction is a common and embarrassing bug.
- **HTML**: strip nav, header, footer, cookie banners, and scripts. Convert to markdown so headings survive, because headings are the best structural signal you have.
- **Word documents**: extract with structure, keep heading levels.
- **Spreadsheets**: usually do not belong in RAG. Load them into a database and give the model a query tool.
- **Tables inside documents**: convert to markdown tables and keep them whole. Splitting a table across chunks destroys it.
- **Images and diagrams**: either skip them or caption them with a vision model and index the caption.

Always record: source path or URL, document title, page number, section heading path, last modified date, and an access control tag if the corpus is multi tenant.

## Chunking strategies, in order of sophistication

**1. Fixed size with overlap.** Split every N characters with M characters of overlap. Crude but a reasonable baseline. Typical: 1000 characters with 150 overlap. Never split a fixed window without overlap, or you cut sentences in half at every boundary.

**2. Recursive character splitting.** Try to split on paragraph breaks, then sentence breaks, then words, preferring the largest separator that fits the size limit. This is the sensible default and what most libraries do.

**3. Structure aware splitting.** Split on the document's own structure: markdown headings, HTML sections, legal clause numbers, slide boundaries. Then recursively split any section that is still too large. This is what you should actually ship for documentation, policies, and manuals.

**4. Semantic chunking.** Embed sentences, then split where consecutive sentence embeddings diverge beyond a threshold. Better coherence, more expensive to compute, harder to debug. Worth trying when structure aware splitting underperforms.

**5. Hierarchical / parent document.** Index small chunks for precise retrieval, but when a small chunk matches, return its larger parent section to the model. This gets you precise matching with sufficient context, and it is the single best quality improvement available for most corpora.

```mermaid
flowchart LR
    subgraph index["What you index"]
        S1[Small chunk 1]
        S2[Small chunk 2]
        S3[Small chunk 3]
    end
    subgraph source["What you store alongside"]
        P[Parent section]
    end
    S1 --> P
    S2 --> P
    S3 --> P
    Q[Query] --> M["Match on the small chunk<br/>precise, little dilution"]
    M --> S2
    S2 -.return the parent.-> P
    P --> C["Context sent to the model<br/>enough surrounding detail"]
```


## Contextual chunk headers

The cheapest large win in RAG. Prepend document and section context to every chunk before embedding it.

Instead of embedding:

```
Refunds are processed within 14 business days.
```

Embed:

```
Document: Acme Store Returns Policy (updated 2026-03-01)
Section: Refunds > Processing times
---
Refunds are processed within 14 business days.
```

Now a query like "how long does Acme take to refund" matches, where previously the bare sentence had no idea what company or topic it belonged to. Implement this before you try anything exotic.

A further refinement is to have a cheap model write one sentence situating each chunk within the whole document, and prepend that. It costs an ingestion pass and measurably improves retrieval.

## Sizing guidance

| Content type | Chunk size | Overlap | Notes |
|---|---|---|---|
| FAQ or Q and A pairs | one pair per chunk | none | Never split a question from its answer |
| Documentation | 800 to 1200 chars | 100 to 200 | Split on headings first |
| Legal and contracts | per clause | none | Clause boundaries are semantic boundaries |
| Support tickets | one ticket per chunk | none | Include the resolution |
| Books and long prose | 1500 to 2000 chars | 200 | Use parent document retrieval |
| Code | per function or class | none | Include the file path and imports in the header |
| Transcripts | by speaker turn, grouped to size | 1 turn | Keep speaker labels |

These are starting points. Measure on your own corpus and adjust. The right answer is the one your eval set says is right.

## Implementation sketch

```ts
interface Chunk {
  id: string;
  text: string;            // what gets embedded, including the context header
  rawText: string;         // original text, for display
  documentId: string;
  documentTitle: string;
  sectionPath: string[];   // ["Refunds", "Processing times"]
  page?: number;
  parentId?: string;       // for parent document retrieval
  tokenCount: number;
  contentHash: string;     // to skip re embedding unchanged chunks
  tenantId?: string;       // access control
  updatedAt: string;
}

function buildEmbeddingText(c: Omit<Chunk, "text">): string {
  const header = [
    `Document: ${c.documentTitle}`,
    c.sectionPath.length ? `Section: ${c.sectionPath.join(" > ")}` : null,
    c.page ? `Page: ${c.page}` : null,
  ].filter(Boolean).join("\n");

  return `${header}\n---\n${c.rawText}`;
}
```

## Incremental reindexing

Do not rebuild the whole index on every change. Hash each chunk's content, compare against what is stored, and only re embed what changed. On a 50,000 chunk corpus this is the difference between a four hour job and a four second one.

Handle deletions. A document removed from the source must have its chunks removed from the index, or your bot will keep citing a policy that no longer exists. This causes real client complaints.

## Exercise

1. Build an ingestion pipeline for a real document set: at least 50 pages across mixed formats.
2. Implement fixed size, recursive, and structure aware splitting. Inspect 20 chunks from each by eye. You will immediately see the difference.
3. Add contextual chunk headers and measure retrieval quality before and after with a 20 question eval set.
4. Implement content hashing and prove that reindexing an unchanged corpus makes zero embedding calls.
5. Implement deletion and verify removed documents stop appearing in results.

## You are done when

- You never ship fixed size chunking as a final answer.
- Every chunk in your index carries a context header and full source metadata.
- Reindexing is incremental and handles deletes.
