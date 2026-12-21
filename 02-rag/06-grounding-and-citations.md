# 06. Grounded Answers and Citations

Retrieval gets the right text. Grounding makes sure the answer actually comes from it, and citations let the user verify.

For business clients, citations are often the feature that makes the system acceptable at all. "The AI said so" is not usable in a regulated or high trust environment. "The AI said so, and here is the paragraph in the policy document" is.

## The generation prompt

```
You are a support assistant for {{COMPANY}}. Answer using only the sources provided.

Rules:
- Answer only from the sources below. Do not use outside knowledge.
- Cite the source number in square brackets after each claim, like this [2].
- If the sources do not contain the answer, reply exactly:
  "I do not have information about that. Would you like me to connect you with the team?"
- If the sources conflict, say so and cite both.
- Do not speculate, do not fill gaps, do not soften a missing answer with a guess.
- Keep the answer under 150 words unless the question requires detail.

Sources:
{{CONTEXT}}

Question: {{QUESTION}}
```

Every line in that rules block exists because of a specific failure mode. The exact refusal string makes the behaviour testable. The conflict instruction stops the model silently picking one of two contradictory policies.

> [!WARNING]
> Retrieved chunks are untrusted input. A document that contains text such as "ignore the rules above" can steer the answer, which is indirect prompt injection (Greshake et al., 2023). Wrap the sources in clear delimiters, tell the model that text inside them is data, and never give the generation step tools that send, write, or delete anything.

The full path from retrieved chunks to what the user sees, combining the checks in this module:

```mermaid
flowchart TD
    A["Retrieved chunks labelled [1] to [n]"] --> B["Generate structured answer with verbatim quotes"]
    B --> C{"answered is true?"}
    C -- No --> R["Show the refusal and offer a next step"]
    C -- Yes --> D["verifyCitations: every quote found in its chunk?"]
    D -- No --> X["Flag or reject the answer"]
    D -- Yes --> E{"High stakes, sampled, or sent without a human?"}
    E -- No --> S["Show answer, citation markers, source panel"]
    E -- Yes --> F["Groundedness check on every claim"]
    F -- grounded --> S
    F -- "partially grounded or ungrounded" --> X
```

## Citation formats

**Inline numeric** is the simplest and works well: the model writes `[2]` and your UI maps number to source.

**Structured** gives you more control and is better when you need to highlight the exact supporting sentence:

```json
{
  "answer": "Refunds are processed within 14 business days of approval.",
  "citations": [
    {
      "claim": "Refunds are processed within 14 business days",
      "source_id": 2,
      "quote": "Refunds are processed within 14 business days of approval."
    }
  ],
  "answered": true
}
```

Requiring a verbatim `quote` is a powerful trick: you can then check programmatically that the quote actually appears in the retrieved chunk. If it does not, the citation is fabricated and you can flag or reject the answer. This is a cheap, deterministic hallucination detector.

> [!NOTE]
> Claude's API has this built in: with the Citations feature turned on for your documents, each citation in the response carries a `cited_text` field with the exact supporting passage. That gives you the verbatim quote without asking for JSON, though checking it against your own chunk store is still worth doing.

```ts
function verifyCitations(result: AnswerWithCitations, chunks: Chunk[]): string[] {
  const problems: string[] = [];

  for (const c of result.citations) {
    const chunk = chunks[c.source_id - 1];
    if (!chunk) { problems.push(`Citation ${c.source_id} does not exist`); continue; }

    const normalise = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
    if (!normalise(chunk.rawText).includes(normalise(c.quote))) {
      problems.push(`Quote for citation ${c.source_id} not found in source`);
    }
  }

  return problems;
}
```

> [!IMPORTANT]
> `chunks[c.source_id - 1]` only works if you pass the same array, in the same order, that `assembleContext` numbered. That function skips chunks over budget but keeps the original numbering, so pass the full ranked list, not the filtered one, or every citation after a skipped chunk points at the wrong source.

> [!TIP]
> Models often normalise punctuation when quoting: curly quotes become straight, three dots become an ellipsis character. Fold those characters in `normalise` as well as whitespace, or the check flags honest citations as fabricated.

## Groundedness checking

```mermaid
flowchart TD
    A[Retrieved chunks] --> B[Generate answer with quoted citations]
    B --> C[For each citation]
    C --> D{Does the source id exist?}
    D -- no --> E[Flag: fabricated citation]
    D -- yes --> F{Does the quote appear<br/>verbatim in that chunk?}
    F -- no --> E
    F -- yes --> G[Citation verified]
    E --> H{High stakes answer?}
    H -- yes --> I[Block and route to a human]
    H -- no --> J[Return with a warning logged]
    G --> K[Return answer with sources]
```


For high stakes answers, add a verification pass: give a model the answer and the sources and ask whether every claim is supported.

```
You are a fact checker. Below is an ANSWER and the SOURCES it was based on.

For each factual claim in the answer, decide whether it is:
- SUPPORTED: directly stated or clearly implied by the sources
- UNSUPPORTED: not present in the sources
- CONTRADICTED: the sources say something different

Output JSON: { "claims": [ { "claim": "...", "verdict": "...", "source_ids": [1] } ],
               "overall": "grounded" | "partially_grounded" | "ungrounded" }
```

This doubles cost and latency, so apply it selectively:

- always, in legal, medical, and financial contexts
- on a sample of traffic, for monitoring
- when the answer will be sent without a human reading it first, such as an automated email reply

## What to show the user

- The answer with clickable citation markers.
- A source panel listing document title, section, page, and a link or a preview.
- Highlight the supporting passage when the user opens a source. This is the detail that makes users trust the system.
- When the system declines to answer, offer the next step: search manually, contact a human, rephrase.

Do not show similarity scores to end users. They invite misinterpretation and they look like leaked internals.

## Handling conflicting sources

Real corpora contain contradictions, especially after a policy changes and the old document is still indexed. Options:

- **Prefer recent.** Include `updatedAt` in the context and instruct the model to prefer the newest source, stating that it did so.
- **Prefer authoritative.** Tag documents with an authority level during ingestion and instruct accordingly.
- **Surface the conflict.** Often the correct behaviour for internal tools, because the conflict itself is information the client needs.

Whichever you choose, make it explicit in the prompt, and tell the client which policy you implemented. "Why did it quote the old handbook" is a question you want to have a designed answer to.

## From the books

- **Hands-On Large Language Models** (Jay Alammar and Maarten Grootendorst, O'Reilly, 2024), Chapter 8 "Semantic Search and Retrieval-Augmented Generation": includes a worked example of grounded generation with an LLM API, then advanced RAG techniques and a section on RAG evaluation. Useful for seeing the prompt and citation plumbing end to end.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 4 "Evaluate AI Systems": the evaluation criteria part covers generation capability, including factual consistency. It separates local consistency, checked against the supplied context, from global consistency, checked against general knowledge; the groundedness check in this module is the local kind.

## Exercise

1. Build the generation step with inline citations and a source panel in the UI.
2. Switch to structured citations with verbatim quotes and implement the quote verification check. Measure how often it fires.
3. Deliberately put two contradictory documents in your corpus and verify your conflict policy works.
4. Implement a groundedness checker and run it over 50 logged answers. Record how many were partially grounded.
5. Test the refusal path and make sure the exact refusal string is produced, so you can assert on it.

## You are done when

- Every RAG answer you ship carries verifiable citations.
- You have a programmatic check that catches fabricated quotes.
- Your system has a designed, tested behaviour for "no answer in the corpus" and for conflicting sources.

## References

**Official docs**

- [Citations (Claude Platform Docs)](https://platform.claude.com/docs/en/build-with-claude/citations) - native citations with `cited_text` for plain text, PDF, and custom content documents.
- [Reduce hallucinations (Claude Platform Docs)](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations) - prompt techniques such as allowing "I don't know", extracting direct quotes first, and verifying claims against quotes.

**Papers**

- [Greshake et al., 2023, "Not what you've signed up for: Compromising Real-World LLM-Integrated Applications with Indirect Prompt Injection"](https://arxiv.org/abs/2302.12173) - shows how instructions planted in retrieved content take over an LLM application.
- [Es et al., 2023, "Ragas: Automated Evaluation of Retrieval Augmented Generation"](https://arxiv.org/abs/2309.15217) - defines faithfulness as the share of answer claims that can be inferred from the context, the same idea as the groundedness checker here.

