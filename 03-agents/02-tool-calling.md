# 02. Tool Calling

Tool calling, also called function calling, is how a model takes actions and reads real data. It is the mechanism underneath every agent.

## How it works

1. You send tool definitions alongside the conversation: name, description, and a JSON Schema for the parameters.
2. The model, if it decides a tool is needed, returns a structured tool call rather than text: a name and arguments.
3. **Your code executes the tool.** The model does not run anything. It only asks.
4. You append the result to the conversation and call the model again.
5. The model uses the result to answer, or calls another tool.

Step 3 is the one people miss. The model has no capabilities. It emits a request, and your code decides whether to honour it. That is where all of your security lives.

One full round trip, with your code in the middle:

```mermaid
sequenceDiagram
    participant U as User
    participant C as Your code
    participant M as Model
    participant T as Tool or API

    U->>C: Question
    C->>M: messages plus tool definitions
    M-->>C: tool call, get_order_status with arguments
    Note over C: The model only asks. Your code decides.
    C->>C: Validate arguments against the schema
    C->>C: Authorise against the session user, never a model supplied id
    C->>T: Execute
    T-->>C: Result
    C->>M: messages plus tool result
    M-->>C: Final text answer
    C-->>U: Answer
```

## Defining a good tool

```ts
const getOrderStatus: ToolDef = {
  name: "get_order_status",
  description:
    "Look up the current status, items, and shipping details of a single order "
    + "by its order number. Use when the customer asks about a specific order. "
    + "Requires the exact order number. Does not search by customer name or email.",
  parameters: {
    type: "object",
    additionalProperties: false,
    required: ["order_number"],
    properties: {
      order_number: {
        type: "string",
        description: "The order number exactly as the customer provided it, digits only, e.g. 10432",
      },
    },
  },
};
```

> [!TIP]
> `additionalProperties: false` with every property listed in `required` is also the shape that OpenAI's strict mode (`"strict": true` on the function) expects, and strict mode makes the model's arguments conform to your schema. Use it where your provider offers it, and still validate on your side: strict mode guarantees the shape of the arguments, not that the order belongs to this customer.

Rules that determine whether the model uses your tools correctly:

- **The description is the prompt.** It is the only thing telling the model when to use this tool. Say what it does, when to use it, and when not to. The "does not search by name" line prevents a whole class of wrong calls.
- **Describe every parameter**, including the expected format.
- **Use enums** for bounded values.
- **One job per tool.** A `manage_order` tool with an `action` parameter taking seven values will be misused. Split it.
- **Name tools like functions**: `get_order_status`, `search_products`, `create_refund`. Verb plus noun.
- **Keep the tool count low.** Accuracy degrades noticeably past roughly 15 to 20 tools in one call. If you need more, group them and expose only the relevant subset for the current state, or use a two level approach where the model first picks a category.

## Executing safely

This is the part that matters most, and the part tutorials skip.

```ts
type ToolHandler = (args: unknown, ctx: AgentContext) => Promise<unknown>;

interface RegisteredTool {
  def: ToolDef;
  schema: z.ZodTypeAny;        // validate arguments, never trust them
  handler: ToolHandler;
  requiresApproval: boolean;   // side effecting
  idempotent: boolean;
}

async function executeTool(
  call: ToolCall,
  registry: Map<string, RegisteredTool>,
  ctx: AgentContext,
): Promise<string> {
  const tool = registry.get(call.name);
  if (!tool) {
    return JSON.stringify({ error: `Unknown tool: ${call.name}` });
  }

  // 1. Validate arguments against the schema. The model can and will send garbage.
  const parsed = tool.schema.safeParse(call.arguments);
  if (!parsed.success) {
    return JSON.stringify({ error: "Invalid arguments", details: parsed.error.issues });
  }

  // 2. Authorise against the real user, not against the model's claim.
  if (!(await can(ctx.userId, tool.def.name, parsed.data))) {
    return JSON.stringify({ error: "Not authorised to perform this action" });
  }

  // 3. Human approval for destructive actions.
  if (tool.requiresApproval && !ctx.approvals.has(call.id)) {
    return JSON.stringify({ status: "awaiting_approval", call_id: call.id });
  }

  // 4. Idempotency.
  if (tool.idempotent) {
    const cached = await ctx.idempotencyStore.get(call.id);
    if (cached) return cached;
  }

  // 5. Execute with a timeout, and never leak internals on failure.
  try {
    const result = await withTimeout(tool.handler(parsed.data, ctx), 20_000);
    const serialised = JSON.stringify(result);
    if (tool.idempotent) await ctx.idempotencyStore.set(call.id, serialised);
    return serialised;
  } catch (err) {
    ctx.logger.error({ tool: call.name, err }, "tool execution failed");
    return JSON.stringify({ error: "The tool failed. Do not retry with the same arguments." });
  }
}
```

The order of the checks matters. Each gate returns an error as data and stops before the next one runs:

```mermaid
flowchart TD
    C["Tool call from the model"] --> K{"Tool registered?"}
    K -->|No| E1["Return error: Unknown tool"]
    K -->|Yes| V{"Arguments pass the schema?"}
    V -->|No| E2["Return error: Invalid arguments"]
    V -->|Yes| AU{"Real user authorised?"}
    AU -->|No| E3["Return error: Not authorised"]
    AU -->|Yes| AP{"Needs approval and not yet approved?"}
    AP -->|Yes| E4["Return status: awaiting_approval"]
    AP -->|No| ID{"Idempotent with a cached result?"}
    ID -->|Yes| E5["Return the cached result"]
    ID -->|No| X["Run the handler with a 20 s timeout"]
    X -->|Success| OK["Serialise, cache if idempotent, return"]
    X -->|"Failure or timeout"| F["Log it, return a generic error"]
```

> [!WARNING]
> The idempotency key in this code is `call.id`, which the provider generates fresh for every tool call. It protects you when your own code replays a call (a retry after a crash, a resumed run). It does not protect you when the model asks for the same refund again in a later turn, because that request arrives with a new id. For real side effects, derive the key from the business operation, for example `refund:${orderNumber}:${amount}`, or check the backend for an existing record before acting.

### The authorisation rule

**Scope every tool to the authenticated user in your code, never by a parameter the model supplies.**

Wrong:

```ts
// The model can pass any customer_id it likes, including one it hallucinated
// or one a malicious user told it to use.
async function getOrders(args: { customer_id: string }) {
  return db.orders.where({ customer_id: args.customer_id });
}
```

Right:

```ts
async function getOrders(args: { status?: string }, ctx: AgentContext) {
  return db.orders.where({ customer_id: ctx.authenticatedCustomerId, status: args.status });
}
```

The identity comes from your session, never from the conversation. This is the single most important security rule in agent engineering, and the one most commonly broken in demos that then ship.

### Tool results are untrusted input

A tool that fetches a web page, reads an email, or returns a user generated field is returning content an attacker may control. That content enters the model's context and can contain instructions. Treat tool output as data:

- Wrap it in delimiters and label it as untrusted.
- Strip or escape anything that looks like instructions where you reasonably can.
- Never let tool output expand the agent's permissions.
- Assume the model may be convinced by it, and put your real controls in code.

Covered further in `06-production/03-guardrails-and-security.md`.

## Designing the tool result

What you return shapes the next model decision.

- **Return structured JSON**, not prose.
- **Return only what is needed.** Dumping a 50 field order object wastes tokens and buries the answer. Project the fields the agent needs.
- **Include errors as data**, with guidance: `{"error": "Order not found", "hint": "Ask the customer to confirm the order number"}`. The model handles this far better than an exception does.
- **Paginate.** A tool that can return 10,000 rows must return a page plus a count, never the lot.
- **Make results self describing.** Units, currencies, date formats. `{"delivery_days": 14}` is ambiguous; `{"delivery_estimate": "14 business days"}` is not.

> [!NOTE]
> Anthropic's API has a dedicated flag for failures: send the error as a `tool_result` with `is_error: true`. Its docs also warn that the model may call the tool again after an error, so cap retries in your loop. Module 03's duplicate call detection is that cap.

## Parallel tool calls

Most current models can request several tools in one turn. Execute independent calls in parallel and keep dependent ones sequential. This is a large latency win on multi lookup tasks.

```ts
const results = await Promise.all(
  response.toolCalls.map((c) => executeTool(c, registry, ctx))
);
```

> [!WARNING]
> `Promise.all` rejects as soon as one promise rejects, and the other results are lost. `executeTool` catches handler errors, but a throw before its `try` block (from `can()` or the idempotency store) still escapes. Providers require a result for every tool call in the turn (Anthropic requires one `tool_result` per `tool_use`, in the message that immediately follows), so a lost result breaks the next request. Use `Promise.allSettled`, or make sure `executeTool` never throws, and turn every failure into an error result.

Be careful with side effecting tools in parallel: two writes to the same record in one turn is a bug waiting to happen. Serialise anything that mutates.

## From the books

- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 6 "RAG and Agents": The Tools section treats the tool inventory as the thing that defines what an agent can do, and the failure modes section lists the tool level failures (invalid tool, valid tool with wrong parameters, wrong output) that the validation and error results in this module are designed to catch.
- **Building Applications with AI Agents** (Michael Albada, O'Reilly, 2025), Chapter 4 "Tool Use": A full chapter on the mechanism this module covers. Read it for a second view on tool interfaces, then compare its examples against the authorisation rule above.
- **Prompt Engineering for LLMs** (John Berryman and Albert Ziegler, O'Reilly, 2024), Chapter 8 "Conversational Agency": Its Tool Usage section looks at tool definitions from the prompt engineer's side, which is the right lens for the rule that the description is the prompt.

## Exercise

1. Build a tool registry with schema validation, authorisation, approval gating, idempotency, and timeouts.
2. Give an agent three read tools against a real database and one write tool behind approval.
3. Write an attack test: craft a user message that tries to make the agent read another customer's data. Verify it fails at the authorisation layer, not at the prompt layer.
4. Deliberately return a malformed tool result and observe how the agent recovers. Improve the error hint until it recovers gracefully.
5. Measure the latency difference between sequential and parallel execution on a three lookup task.

## You are done when

- No tool in your code trusts an identity from the model's arguments.
- Every write tool is gated and idempotent.
- You have written and passed your own authorisation attack test.

## References

**Official docs**

- [Tool use with Claude](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview) - the round trip, parallel tool use, and the option to limit the model to one call per turn.
- [Handle tool calls](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls) - the ordering rules for tool results and how to signal errors with `is_error`.
- [Function calling](https://developers.openai.com/api/docs/guides/function-calling) - OpenAI's version of the same loop, strict mode, and its soft guide of fewer than 20 functions available at the start of a turn.

**Articles and guides**

- [Writing effective tools for agents](https://www.anthropic.com/research/writing-tools-for-agents) - namespacing, token efficient results, and error messages that tell the agent how to fix its call.
- [The lethal trifecta for AI agents: private data, untrusted content, and external communication](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/) - why tool results must be treated as untrusted input.

**Papers**

- [Schick et al., 2023, "Toolformer: Language Models Can Teach Themselves to Use Tools"](https://arxiv.org/abs/2302.04761) - the early research case that models can decide when and how to call an API.
- [Greshake et al., 2023, "Not what you've signed up for: Compromising Real-World LLM-Integrated Applications with Indirect Prompt Injection"](https://arxiv.org/abs/2302.12173) - the attack behind "tool results are untrusted input".
- [Kim et al., 2023, "An LLM Compiler for Parallel Function Calling"](https://arxiv.org/abs/2312.04511) - planning independent calls to run in parallel, the research version of the latency win above.
