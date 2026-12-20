import crypto from "node:crypto";
import type { LlmProvider, Msg, ToolDef } from "./provider.js";
import { executeTool, type AgentContext, type ToolRegistry } from "./tools.js";

export interface AgentLimits {
  maxIterations: number;
  maxCostUsd: number;
  maxWallClockMs: number;
  maxDuplicateCalls: number;
}

export const DEFAULT_LIMITS: AgentLimits = {
  maxIterations: 10,
  maxCostUsd: 0.5,
  maxWallClockMs: 120_000,
  maxDuplicateCalls: 2,
};

export type StopCause = "completed" | "iteration_limit" | "cost_limit" | "timeout";

export interface TraceEvent {
  type: "model" | "tool";
  iteration: number;
  name?: string;
  args?: unknown;
  ms?: number;
  inputTokens?: number;
  outputTokens?: number;
}

export interface AgentResult {
  runId: string;
  answer: string;
  stopCause: StopCause;
  iterations: number;
  costUsd: number;
  durationMs: number;
  trace: TraceEvent[];
}

function stableStringify(v: unknown): string {
  return JSON.stringify(v, (_k, val) =>
    val && typeof val === "object" && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val as object).sort(([a], [b]) => a.localeCompare(b)))
      : val,
  );
}

export async function runAgent(opts: {
  llm: LlmProvider;
  system: string;
  task: string;
  registry: ToolRegistry;
  ctx: AgentContext;
  limits?: Partial<AgentLimits>;
  estimateCost: (usage: { inputTokens: number; outputTokens: number }, model: string) => number;
  onStatus?: (text: string) => void;
}): Promise<AgentResult> {
  const limits = { ...DEFAULT_LIMITS, ...opts.limits };
  const runId = crypto.randomUUID();
  const startedAt = Date.now();
  const messages: Msg[] = [{ role: "user", content: opts.task }];
  const fingerprints = new Map<string, number>();
  const trace: TraceEvent[] = [];
  let iterations = 0;
  let costUsd = 0;

  const toolDefs: ToolDef[] = [...opts.registry.values()].map((t) => t.def);

  const finish = async (stopCause: StopCause, answer: string): Promise<AgentResult> => ({
    runId,
    answer,
    stopCause,
    iterations,
    costUsd,
    durationMs: Date.now() - startedAt,
    trace,
  });

  const summarise = async (): Promise<string> => {
    const r = await opts.llm.complete({
      system: "Summarise what you determined and what you could not determine. Be honest about the gap. Under 120 words.",
      messages,
      maxTokens: 300,
      temperature: 0,
    });
    costUsd += opts.estimateCost(r.usage, r.model);
    return r.text;
  };

  for (;;) {
    if (iterations >= limits.maxIterations) return finish("iteration_limit", await summarise());
    if (costUsd >= limits.maxCostUsd) return finish("cost_limit", await summarise());
    if (Date.now() - startedAt > limits.maxWallClockMs) return finish("timeout", await summarise());

    iterations++;

    const response = await opts.llm.complete({
      system: opts.system,
      messages,
      tools: toolDefs,
      maxTokens: 2048,
      temperature: 0,
    });

    costUsd += opts.estimateCost(response.usage, response.model);
    trace.push({
      type: "model",
      iteration: iterations,
      inputTokens: response.usage.inputTokens,
      outputTokens: response.usage.outputTokens,
    });

    if (response.toolCalls.length === 0) {
      return finish("completed", response.text);
    }

    messages.push({ role: "assistant", content: response.text, toolCalls: response.toolCalls });

    const toRun: typeof response.toolCalls = [];
    for (const call of response.toolCalls) {
      const fp = `${call.name}:${stableStringify(call.arguments)}`;
      const count = (fingerprints.get(fp) ?? 0) + 1;
      fingerprints.set(fp, count);

      if (count > limits.maxDuplicateCalls) {
        messages.push({
          role: "tool",
          toolCallId: call.id,
          content: JSON.stringify({
            error: "You already called this tool with these exact arguments and received a result.",
            hint: "Do not call it again. Use what you know, or tell the user what you could not determine.",
          }),
        });
        continue;
      }
      toRun.push(call);
    }

    const results = await Promise.all(
      toRun.map(async (call) => {
        opts.onStatus?.(`Running ${call.name}`);
        const t0 = Date.now();
        const content = await executeTool(call, opts.registry, opts.ctx);
        trace.push({ type: "tool", iteration: iterations, name: call.name, args: call.arguments, ms: Date.now() - t0 });
        return { callId: call.id, content };
      }),
    );

    for (const r of results) {
      messages.push({ role: "tool", toolCallId: r.callId, content: r.content });
    }
  }
}
