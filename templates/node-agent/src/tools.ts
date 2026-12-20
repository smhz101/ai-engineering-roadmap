import { z } from "zod";
import type { ToolCall, ToolDef } from "./provider.js";

export interface AgentContext {
  /** The authenticated user. Tools scope to this, never to a model supplied id. */
  userId: string;
  tenantId: string;
  approvals: Set<string>;
  idempotency: Map<string, string>;
  logger: { info: (o: object, m: string) => void; error: (o: object, m: string) => void };
}

export interface RegisteredTool<T = unknown> {
  def: ToolDef;
  schema: z.ZodType<T>;
  handler: (args: T, ctx: AgentContext) => Promise<unknown>;
  requiresApproval: boolean;
  idempotent: boolean;
  authorise?: (args: T, ctx: AgentContext) => Promise<boolean>;
}

export type ToolRegistry = Map<string, RegisteredTool<never>>;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("tool timeout")), ms)),
  ]);
}

export async function executeTool(
  call: ToolCall,
  registry: ToolRegistry,
  ctx: AgentContext,
  timeoutMs = 20_000,
): Promise<string> {
  const tool = registry.get(call.name) as RegisteredTool<unknown> | undefined;
  if (!tool) {
    return JSON.stringify({ error: `Unknown tool: ${call.name}` });
  }

  const parsed = tool.schema.safeParse(call.arguments);
  if (!parsed.success) {
    return JSON.stringify({
      error: "Invalid arguments",
      details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
    });
  }

  if (tool.authorise && !(await tool.authorise(parsed.data, ctx))) {
    return JSON.stringify({ error: "Not authorised to perform this action" });
  }

  if (tool.requiresApproval && !ctx.approvals.has(call.id)) {
    return JSON.stringify({ status: "awaiting_approval", call_id: call.id });
  }

  if (tool.idempotent) {
    const cached = ctx.idempotency.get(call.id);
    if (cached) return cached;
  }

  try {
    const result = await withTimeout(tool.handler(parsed.data, ctx), timeoutMs);
    const serialised = JSON.stringify(result);
    if (tool.idempotent) ctx.idempotency.set(call.id, serialised);
    return serialised;
  } catch (err) {
    ctx.logger.error({ tool: call.name, err: String(err) }, "tool execution failed");
    return JSON.stringify({
      error: "The tool failed.",
      hint: "Do not retry with the same arguments. Try a different approach or report the problem.",
    });
  }
}
