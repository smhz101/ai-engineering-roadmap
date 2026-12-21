# 02. Tool Calling

Tool calling, also called function calling, is how a model takes actions and reads real data. It is the mechanism underneath every agent.

## How it works

1. You send tool definitions alongside the conversation: name, description, and a JSON Schema for the parameters.
2. The model, if it decides a tool is needed, returns a structured tool call rather than text: a name and arguments.
3. **Your code executes the tool.** The model does not run anything. It only asks.
4. You append the result to the conversation and call the model again.
5. The model uses the result to answer, or calls another tool.

Step 3 is the one people miss. The model has no capabilities. It emits a request, and your code decides whether to honour it. That is where all of your security lives.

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

## Parallel tool calls

Most current models can request several tools in one turn. Execute independent calls in parallel and keep dependent ones sequential. This is a large latency win on multi lookup tasks.

```ts
const results = await Promise.all(
  response.toolCalls.map((c) => executeTool(c, registry, ctx))
);
```

Be careful with side effecting tools in parallel: two writes to the same record in one turn is a bug waiting to happen. Serialise anything that mutates.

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
