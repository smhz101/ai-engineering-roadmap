# node-agent template

A minimal, safe agent loop. Roughly 300 lines across three files. Read all of it before using it.

- `src/provider.ts` - the provider interface. Only your adapter files import a vendor SDK.
- `src/tools.ts` - the tool registry and the safe execution path: schema validation, authorisation, approval gating, idempotency, timeout, and error as data.
- `src/agent.ts` - the loop, with iteration, cost, wall clock, and duplicate call limits, graceful partial answers, parallel tool execution, and a trace.

## What it deliberately does not do

- Persist run state. Add a table and save `messages` after each iteration if you need resumption.
- Stream. Add it when the user is watching.
- Wrap a framework. If you want one, read `03-agents/06-frameworks.md` first.

## The rule to not break

`AgentContext.userId` and `tenantId` come from your session. Tools authorise against those, never against an identity in the model's arguments. Everything else here is convenience. That part is security.
