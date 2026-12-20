# 01. What an Agent Actually Is

The word "agent" has been stretched to mean almost anything. Here is a definition you can build against.

**An agent is an LLM running in a loop with tools, where the model decides which tool to call next and when to stop.**

The decisive property is that the control flow is decided by the model, not by your code. That is the whole distinction, and it is the thing that makes agents powerful and dangerous in equal measure.

## The spectrum

It is more useful to think of a spectrum than a binary.

| Pattern | Who decides the next step | Example |
|---|---|---|
| Single call | Your code | Summarise this ticket |
| Chain | Your code, fixed order | Extract, then classify, then store |
| Router | Model picks one branch, once | Decide whether this is billing or shipping |
| Workflow with tools | Your code, model fills steps | Retrieve, answer, verify, send |
| Agent | Model, in a loop | Figure out why this order is late and tell the customer |
| Multi agent | Model, with delegation | Research team with a lead and specialists |

**Most production systems should be workflows, not agents.** A workflow is predictable, cheap, testable, and debuggable. An agent is none of those things. Reach for an agent only when the sequence of steps genuinely cannot be known in advance.

The honest heuristic: if you can draw the flowchart, build the flowchart. An agent is for when you cannot draw it.

## The agent loop

```
messages = [system, user_request]

loop:
  response = model(messages, tools)

  if response has tool calls:
      for each call:
          result = execute(call)
          append tool result to messages
      continue
  else:
      return response.text
```

That is genuinely all of it. Every framework is this loop plus ergonomics, observability, and guardrails. Write it yourself once before you use a framework, because when the framework misbehaves you will need to know what it was supposed to be doing.

## What you must add to make it safe

The bare loop will, left alone, run forever, spend unbounded money, and take real world actions you did not approve. Non negotiable additions:

1. **Iteration cap.** Hard stop at N steps. 10 is a sensible default for most tasks.
2. **Token and cost budget per run.** Track cumulatively, abort when exceeded.
3. **Wall clock timeout.**
4. **Loop detection.** If the model calls the same tool with the same arguments twice, intervene. Three times, abort.
5. **Human approval for destructive actions.** Sending, deleting, paying, publishing. Anything with an external side effect.
6. **Idempotency on side effecting tools.**
7. **A full trace.** Every step, every tool call, every argument, every result. Without this you cannot debug an agent at all.

```ts
interface AgentLimits {
  maxIterations: number;   // 10
  maxCostUsd: number;      // 0.50
  maxWallClockMs: number;  // 120_000
  maxDuplicateCalls: number; // 2
}
```

## When agents are the right answer

- **Variable step count.** "Find out why this shipment is delayed" might need one lookup or five.
- **Exploration.** Research tasks where the next query depends on what the last one found.
- **Recovery.** When a step fails, a good agent tries another route. A chain just breaks.
- **Long tail task variety.** A support assistant handling 200 kinds of request cannot have 200 hand written flows.

## When they are not

- **Deterministic pipelines.** Document in, structured data out. Use a chain.
- **Latency sensitive paths.** Each loop iteration is a round trip. A 6 step agent is slow by construction.
- **Tight cost constraints.** Agents multiply token usage, often by 5 to 10 times versus a single call.
- **High stakes irreversible actions without review.** Do not let an unreviewed agent issue refunds.
- **Anything a SQL query answers.** Seen too often: an agent with five tools reasoning its way to a number that one query returns.

## How to talk to clients about this

Clients ask for "an AI agent" because that is the word they have heard. Your job in discovery is to find out what they actually need, which is usually one of:

- a chatbot over their documents, which is RAG
- an automation that fires on an event, which is a workflow
- a tool that extracts data from documents, which is a single call

Agents cost more to build, more to run, and more to maintain. Sell one when it is the right answer, and be able to explain why a workflow is cheaper and more reliable when it is.

## Exercise

1. Write the agent loop from scratch, no framework, under 150 lines, with all seven safety additions above.
2. Give it two tools: a calculator and a web search or database lookup. Run it on a question that needs both.
3. Deliberately write a prompt that makes it loop, and verify your loop detection catches it.
4. Take three past projects and classify each on the spectrum table. For any you would have called an agent, decide whether a workflow would have been better.

## You are done when

- You can write a safe agent loop from memory.
- You instinctively reach for a workflow first and justify an agent when you choose one.
- Every agent you build has iteration, cost, and time limits, plus a full trace.
