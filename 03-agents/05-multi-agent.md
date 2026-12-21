# 05. Multi Agent Systems

Several agents, each with a narrower role, coordinating on a task. Genuinely useful in a few situations and massively overused everywhere else.

## Start with the honest warning

A single agent with a good prompt and 8 well designed tools beats a five agent "team" in most real projects. Multi agent systems multiply cost, latency, failure modes, and debugging difficulty. Every handoff is a place where context is lost.

Reach for multiple agents only when one of these is true:

- **Context isolation is needed.** A code review agent and a deployment agent should not share a 200k token context. Separating them keeps each context clean and cheap.
- **Genuinely parallel subtasks.** Researching five competitors is five independent jobs. Fan them out, merge the results. This is the clearest win.
- **Different tool sets with different permissions.** A read only research agent and a write capable action agent, where the separation is a security boundary enforced in code.
- **Different models per role.** A cheap model for extraction subtasks, an expensive one for synthesis.

Not valid reasons: it sounds impressive, a framework tutorial did it that way, or the client asked for "a team of AI agents".

## Patterns

**Orchestrator and workers.** A lead agent decomposes the task, dispatches subtasks to workers, and synthesises their results. The most useful pattern in practice, and the right one for research and analysis tasks.

```mermaid
flowchart TD
    T[Task] --> O["Orchestrator<br/>decomposes and holds the shared budget"]
    O -->|brief 1| W1["Worker A<br/>narrow objective, own tools"]
    O -->|brief 2| W2[Worker B]
    O -->|brief 3| W3[Worker C]
    W1 -->|structured result| O2[Orchestrator synthesises]
    W2 -->|structured result| O2
    W3 -->|structured result| O2
    O2 --> R[One report]
    B[(Shared run budget)] -.caps.-> W1
    B -.caps.-> W2
    B -.caps.-> W3
```

Key design points:

- Workers get a **narrow, fully specified brief**. Vague briefs produce overlapping or useless work. Spell out the objective, the output format, the tools available, and the boundaries.
- Workers return **structured output**, not prose, so the orchestrator can merge reliably.
- Workers do not talk to each other. Routing through the orchestrator keeps it debuggable.
- Cap worker count and worker iterations. Fan out of 5 with 10 iterations each is 50 model calls.

**Router.** One classification step picks a specialist, which then handles the whole conversation. Cheap and effective for support systems with distinct domains. Barely counts as multi agent, which is a point in its favour.

**Sequential pipeline.** Each agent transforms and passes on: research, then draft, then edit, then fact check. Works well for content generation. This is really a workflow with LLM steps, which is the right way to think about it.

**Debate or critique.** One agent produces, another critiques, the first revises. Measurably improves quality on writing and code. Doubles or triples cost. Use for high value output, not for every support reply.

## Context passing

The hardest problem in multi agent systems, and where most of them fail.

- Pass **structured summaries, not raw transcripts.** A worker does not need the orchestrator's full reasoning.
- Pass **the objective explicitly.** A worker that does not know why it is doing something will do it badly.
- Pass **constraints and format requirements.** Including, in a worker brief, an example of the expected output.
- Decide **what the orchestrator does with conflicting worker results**, because it will get them.

```ts
interface WorkerBrief {
  objective: string;          // one sentence, specific
  context: string;            // what the worker needs to know, summarised
  constraints: string[];      // scope boundaries
  outputSchema: object;       // JSON Schema the worker must satisfy
  tools: string[];            // names of tools this worker may use
  maxIterations: number;
  maxCostUsd: number;
}
```

## Cost control

Multi agent cost compounds. Budget at the run level, not the agent level.

```ts
class RunBudget {
  private spent = 0;
  constructor(private limitUsd: number) {}

  reserve(estimateUsd: number): boolean {
    if (this.spent + estimateUsd > this.limitUsd) return false;
    this.spent += estimateUsd;
    return true;
  }

  get remaining(): number { return this.limitUsd - this.spent; }
}
```

Pass the shared budget to every agent in the run. When it is exhausted, the orchestrator synthesises from what it has rather than continuing.

## Debugging

A multi agent run produces a tree, not a line. Your trace must capture parent and child relationships, or you will not be able to follow it. Invest in the trace viewer before you invest in the third agent.

## Exercise

1. Build an orchestrator and worker research agent: input a topic, fan out to 3 workers with structured briefs, synthesise one report with sources.
2. Implement a shared run budget and verify the orchestrator degrades gracefully when it runs out.
3. Compare the same task done by one agent with all the tools versus the multi agent version. Record cost, latency, and quality. Be honest about whether the multi agent version earned its cost.
4. Build a router for a support use case with three domains and measure routing accuracy on 50 real messages.
5. Extend your trace viewer to render the agent tree.

## You are done when

- You default to one agent and can articulate the specific reason when you use more.
- Your multi agent runs share one budget and degrade gracefully.
- You have measured a case where multi agent was not worth it, and you remember it.
