# 07. Evaluating a RAG System

If you cannot measure it, you cannot improve it, and you certainly cannot defend it to a client who says "it gave a wrong answer yesterday".

## Evaluate the two halves separately

A wrong answer has two possible causes: retrieval did not find the right passage, or generation mishandled a passage it had. These need different fixes, so measure them separately.

### Retrieval metrics

Build a golden set: questions paired with the chunk IDs that should be retrieved.

- **Recall at k**: fraction of questions where at least one correct chunk appears in the top k. This is the ceiling on your answer quality. Target above 0.9 at k equal to 5.
- **Precision at k**: fraction of retrieved chunks that are relevant. Low precision wastes tokens and dilutes attention.
- **MRR, mean reciprocal rank**: 1 divided by the rank of the first correct chunk, averaged. Sensitive to whether the right thing is at position 1 or position 4, which reranking is supposed to fix.
- **NDCG at k**: use when relevance is graded rather than binary.

```ts
interface GoldenCase { question: string; relevantChunkIds: string[] }

export function recallAtK(cases: GoldenCase[], retrieved: Map<string, string[]>, k: number): number {
  let hits = 0;
  for (const c of cases) {
    const top = (retrieved.get(c.question) ?? []).slice(0, k);
    if (top.some((id) => c.relevantChunkIds.includes(id))) hits++;
  }
  return hits / cases.length;
}

export function mrr(cases: GoldenCase[], retrieved: Map<string, string[]>): number {
  let total = 0;
  for (const c of cases) {
    const top = retrieved.get(c.question) ?? [];
    const idx = top.findIndex((id) => c.relevantChunkIds.includes(id));
    if (idx !== -1) total += 1 / (idx + 1);
  }
  return total / cases.length;
}
```

### Generation metrics

These need judgement, so you use a model as a judge, validated against human labels.

- **Faithfulness / groundedness**: is every claim supported by the retrieved context? This is the hallucination metric and the most important one.
- **Answer relevance**: does the answer address the question asked?
- **Completeness**: does it cover everything the context supports?
- **Citation accuracy**: do the citations point at passages that actually support the claims?
- **Refusal correctness**: does it decline when it should, and only when it should? Measure both false refusals and missed refusals.

## Building the golden set

The single highest value artefact in an AI project, and the one clients never ask for and always benefit from.

Sources for questions:

1. **Real user questions** from logs, once you have them. Best source by far.
2. **The client's own support history.** Ask for 100 real tickets during discovery. This is worth more than any specification document.
3. **Generated from chunks.** Have a model read each chunk and write a question that chunk answers. Fast way to bootstrap 100 cases, but these questions are unnaturally well aligned with the source, so they overstate your performance. Use them as a floor, not a measure.
4. **Adversarial cases, written by you.** Questions with no answer in the corpus. Questions whose answer changed. Questions that span two documents. Ambiguous questions. Questions in the user's second language. These find the real failures.

Aim for 50 to 100 cases minimum, with at least 20 percent adversarial. Store as JSONL in the repository, versioned with the code.

```jsonl
{"id":"q001","question":"How long do refunds take?","relevant_chunk_ids":["c_412"],"expected_answer_contains":["14 business days"],"should_answer":true}
{"id":"q002","question":"What is your policy on crypto payments?","relevant_chunk_ids":[],"should_answer":false,"notes":"not covered in corpus, must refuse"}
{"id":"q003","question":"Compare digital and physical return windows","relevant_chunk_ids":["c_412","c_418"],"should_answer":true,"notes":"multi hop"}
```

## LLM as judge

```
You are evaluating an answer produced by a retrieval system.

QUESTION: {{question}}
RETRIEVED CONTEXT: {{context}}
ANSWER: {{answer}}

Score each dimension 1 to 5 and give a one sentence reason.

faithfulness: every claim in the answer is supported by the context (5) down to
  the answer contains claims contradicted by or absent from the context (1)
relevance: the answer directly addresses the question (5) down to off topic (1)
completeness: covers everything the context supports (5) down to misses most of it (1)

Output JSON only:
{"faithfulness":{"score":n,"reason":"..."},
 "relevance":{"score":n,"reason":"..."},
 "completeness":{"score":n,"reason":"..."}}
```

Important discipline: **validate your judge**. Hand label 30 examples yourself, run the judge on the same 30, and measure agreement. If the judge disagrees with you more than about 20 percent of the time, fix the judge prompt before trusting any of its numbers. An unvalidated judge produces confident nonsense, and people build on it for months.

Use a strong model as the judge, run it at temperature 0, and never use the same prompt for generating and judging.

## The eval harness

```ts
// evals/run.ts
import { readFileSync, writeFileSync } from "node:fs";

interface Result {
  caseId: string;
  retrievedIds: string[];
  answer: string;
  refused: boolean;
  scores: Record<string, number>;
  latencyMs: number;
  costUsd: number;
}

async function main() {
  const cases = readFileSync("evals/golden.jsonl", "utf8")
    .trim().split("\n").map((l) => JSON.parse(l));

  const results: Result[] = [];

  for (const c of cases) {
    const started = Date.now();
    const out = await ragPipeline(c.question);
    const scores = c.should_answer
      ? await judge(c.question, out.context, out.answer)
      : { refusal_correct: out.refused ? 5 : 1 };

    results.push({
      caseId: c.id,
      retrievedIds: out.chunks.map((x) => x.id),
      answer: out.answer,
      refused: out.refused,
      scores,
      latencyMs: Date.now() - started,
      costUsd: out.costUsd,
    });
  }

  const report = {
    runAt: new Date().toISOString(),
    gitSha: process.env.GIT_SHA,
    promptVersion: PROMPT_VERSION,
    recallAt5: recallAtK(cases, toMap(results), 5),
    mrr: mrr(cases, toMap(results)),
    avgFaithfulness: mean(results.map((r) => r.scores.faithfulness ?? 0)),
    refusalAccuracy: refusalAccuracy(cases, results),
    p95LatencyMs: percentile(results.map((r) => r.latencyMs), 95),
    totalCostUsd: results.reduce((a, r) => a + r.costUsd, 0),
    results,
  };

  writeFileSync(`evals/runs/${Date.now()}.json`, JSON.stringify(report, null, 2));
  console.table({
    recallAt5: report.recallAt5,
    mrr: report.mrr,
    avgFaithfulness: report.avgFaithfulness,
    refusalAccuracy: report.refusalAccuracy,
  });
}
```

Run it in CI on every change to a prompt, a chunking parameter, a model, or a retrieval setting. Store the runs. The history is what lets you say "recall dropped when we changed the chunk size on the 14th".

## Online evaluation

Offline evals do not catch everything. In production also track:

- thumbs up and down rate, and read the comments on the down votes weekly
- refusal rate, a sudden rise usually means retrieval broke
- handoff to human rate
- questions with zero retrieved results above threshold, which is your content gap report and is genuinely valuable to the client
- latency and cost per conversation

The zero result report is worth selling on its own. "Here are the 40 things your customers asked that your documentation does not answer" is a deliverable a client will pay for.

## Exercise

1. Build a 60 case golden set over a real corpus, with at least 12 adversarial cases.
2. Implement the harness and get a baseline on all metrics.
3. Validate your judge against 30 of your own labels and report the agreement rate.
4. Make one change, such as adding reranking, and produce a before and after comparison table.
5. Wire the harness into CI so a prompt change cannot merge without an eval run.
6. Build the zero result report as a weekly query.

## You are done when

- You have a versioned golden set in every RAG project.
- You can state your recall at 5 and faithfulness score from memory for your current project.
- No prompt or chunking change ships without an eval run.
