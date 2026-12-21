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

The fan out and merge looks like this:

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

> [!NOTE]
> Anthropic's write-up of its research system reached the same brief format the hard way: each subagent needed an objective, an output format, guidance on tools and sources, and clear task boundaries, and vague briefs led subagents to misread the task or duplicate each other's searches. The same post measured multi agent runs at about 15 times the tokens of a chat interaction.

**Router.** One classification step picks a specialist, which then handles the whole conversation. Cheap and effective for support systems with distinct domains. Barely counts as multi agent, which is a point in its favour.

**Sequential pipeline.** Each agent transforms and passes on: research, then draft, then edit, then fact check. Works well for content generation. This is really a workflow with LLM steps, which is the right way to think about it.

**Debate or critique.** One agent produces, another critiques, the first revises. Measurably improves quality on writing and code. Doubles or triples cost. Use for high value output, not for every support reply.

The other three patterns, side by side:

```mermaid
flowchart LR
    subgraph Router
        R1["Classify the message"] --> R2["One specialist handles<br/>the whole conversation"]
    end
    subgraph Pipeline["Sequential pipeline"]
        P1["Research"] --> P2["Draft"] --> P3["Edit"] --> P4["Fact check"]
    end
    subgraph Debate["Debate or critique"]
        D1["Agent 1 produces"] --> D2["Agent 2 critiques"] --> D3["Agent 1 revises"]
    end
```

## Context passing

The hardest problem in multi agent systems, and where most of them fail.

- Pass **structured summaries, not raw transcripts.** A worker does not need the orchestrator's full reasoning.
- Pass **the objective explicitly.** A worker that does not know why it is doing something will do it badly.
- Pass **constraints and format requirements.** Including, in a worker brief, an example of the expected output.
- Decide **what the orchestrator does with conflicting worker results**, because it will get them.

> [!NOTE]
> For the strongest case against fanning out, read Cognition's "Don't Build Multi-Agents". Its two principles: share full context and full agent traces, not just individual messages, and remember that every action carries implicit decisions, so parallel workers acting on different assumptions produce conflicting results. A narrow, read only research brief is the case where the structured summaries above are enough; a worker that writes or decides needs more context than that.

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

> [!WARNING]
> `reserve` adds the estimate to `spent` and nothing ever corrects it with the real cost, so the budget drifts from your actual spend in both directions. Add a `settle(reservedUsd, actualUsd)` method and call it with each response's real usage. And if workers run as separate processes (queue jobs, serverless functions), an in memory counter does not work at all: keep the budget in the database and reserve with a single atomic update such as `UPDATE ... SET spent = spent + $1 WHERE spent + $1 <= limit_usd`.

Pass the shared budget to every agent in the run. When it is exhausted, the orchestrator synthesises from what it has rather than continuing.

## Debugging

A multi agent run produces a tree, not a line. Your trace must capture parent and child relationships, or you will not be able to follow it. Invest in the trace viewer before you invest in the third agent.

## From the books

- **Building Applications with AI Agents** (Michael Albada, O'Reilly, 2025), Chapter 8 "From One Agent to Many": The chapter on moving from a single agent to several. Check each pattern it presents against the four valid reasons at the top of this module before you adopt it.
- **Prompt Engineering for LLMs** (John Berryman and Albert Ziegler, O'Reilly, 2024), Chapter 9 "LLM Workflows": Its basic and advanced workflow sections are the right frame for the sequential pipeline pattern, which this module already describes as a workflow with LLM steps rather than a team of agents.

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

## References

**Articles and guides**

- [How we built our multi-agent research system](https://www.anthropic.com/research/multi-agent-research-system) - orchestrator and workers in production, with the cost figures and the delegation lessons.
- [Building effective AI agents](https://www.anthropic.com/research/building-effective-agents) - orchestrator-workers and evaluator-optimizer as workflow patterns, before any agent team.
- [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents) - the case for single threaded agents and full context sharing.

**Official docs**

- [Handoffs](https://openai.github.io/openai-agents-python/handoffs/) - OpenAI Agents SDK: one agent passing the conversation to a specialist, the router pattern as a framework feature.

**Papers**

- [Du et al., 2023, "Improving Factuality and Reasoning in Language Models through Multiagent Debate"](https://arxiv.org/abs/2305.14325) - the research behind the debate pattern.
- [Madaan et al., 2023, "Self-Refine: Iterative Refinement with Self-Feedback"](https://arxiv.org/abs/2303.17651) - the single model version of critique and revise; try it before adding a second agent.
