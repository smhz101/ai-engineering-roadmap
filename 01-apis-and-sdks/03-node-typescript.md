# 03. Node and TypeScript Setup

The reference stack for AI work. Most provider SDKs, agent frameworks, and vector database clients are TypeScript first, so this is where you will have the least friction.

## Project shape

```
src/
  llm/
    provider.ts        Interface
    anthropic.ts       Adapter
    openai.ts          Adapter
    index.ts           Factory, reads config
  prompts/
    triage/v1.md
  schemas/
    triage.ts          Zod schemas
  services/
    triage.ts          Business logic, provider agnostic
  routes/
    chat.ts
  lib/
    tokens.ts
    retry.ts
    logger.ts
evals/
  triage.jsonl
  run.ts
```

Rule: business logic imports the interface, never a provider SDK directly. Only files in `src/llm/` import vendor SDKs.

## Environment and configuration

```ts
// src/config.ts
import { z } from "zod";

const Env = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LLM_PROVIDER: z.enum(["anthropic", "openai"]).default("anthropic"),
  LLM_API_KEY: z.string().min(1),
  LLM_MODEL_SMALL: z.string(),
  LLM_MODEL_MID: z.string(),
  LLM_MODEL_FRONTIER: z.string(),
  LLM_MAX_MONTHLY_USD: z.coerce.number().default(200),
});

export const config = Env.parse(process.env);
```

Fail at boot if a key is missing. Discovering a missing API key from a 500 at 2am is avoidable.

Never ship a provider key to the browser. Every model call goes through your server. This sounds obvious and it is still one of the most common mistakes in AI side projects.

## The provider interface

```ts
// src/llm/provider.ts
export type Role = "user" | "assistant";
export interface Msg { role: Role; content: string }

export interface ToolDef {
  name: string;
  description: string;
  parameters: object;       // JSON Schema
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
}

export interface CompleteOptions {
  system?: string;
  messages: Msg[];
  tools?: ToolDef[];
  maxTokens: number;
  temperature?: number;
  jsonSchema?: object;
  signal?: AbortSignal;
}

export interface CompleteResult {
  text: string;
  toolCalls: ToolCall[];
  stopReason: "end_turn" | "max_tokens" | "tool_use" | "stop_sequence";
  usage: Usage;
  model: string;
}

export interface LlmProvider {
  complete(o: CompleteOptions): Promise<CompleteResult>;
  stream(o: CompleteOptions): AsyncIterable<string>;
  embed(texts: string[]): Promise<number[][]>;
}
```

## A service that does not know about vendors

```ts
// src/services/triage.ts
import { readFileSync } from "node:fs";
import { TriageSchema, type Triage } from "../schemas/triage.js";
import type { LlmProvider } from "../llm/provider.js";
import { withRetry } from "../lib/retry.js";
import { logUsage } from "../lib/logger.js";

const PROMPT_VERSION = "triage/v1";
const template = readFileSync(`src/prompts/${PROMPT_VERSION}.md`, "utf8");

export async function triageTicket(
  llm: LlmProvider,
  ticket: string,
  ctx: { userId: string; requestId: string },
): Promise<Triage> {
  return withRetry(async (attempt, lastError) => {
    const started = Date.now();

    const result = await llm.complete({
      system: template,
      messages: [{
        role: "user",
        content: lastError
          ? `<ticket>${ticket}</ticket>\n\nYour previous output was rejected: ${lastError}. Return corrected JSON only.`
          : `<ticket>${ticket}</ticket>`,
      }],
      maxTokens: 400,
      temperature: 0,
      jsonSchema: TriageSchema.jsonSchema,
    });

    logUsage({
      ...ctx,
      promptVersion: PROMPT_VERSION,
      model: result.model,
      usage: result.usage,
      latencyMs: Date.now() - started,
      stopReason: result.stopReason,
      attempt,
    });

    if (result.stopReason === "max_tokens") {
      throw new Error("Output truncated, raise maxTokens");
    }

    return TriageSchema.parse(JSON.parse(result.text));
  }, { attempts: 3 });
}
```

## Retry with backoff

```ts
// src/lib/retry.ts
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504, 529]);

export class ProviderError extends Error {
  constructor(message: string, readonly status?: number, readonly retryAfterMs?: number) {
    super(message);
  }
}

export async function withRetry<T>(
  fn: (attempt: number, lastError?: string) => Promise<T>,
  opts: { attempts?: number; baseMs?: number } = {},
): Promise<T> {
  const attempts = opts.attempts ?? 3;
  const baseMs = opts.baseMs ?? 500;
  let lastError: string | undefined;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn(attempt, lastError);
    } catch (err) {
      const e = err as ProviderError;
      lastError = e.message;

      const retryable = e.status === undefined || RETRYABLE_STATUS.has(e.status);
      if (!retryable || attempt === attempts) throw err;

      const jitter = Math.random() * baseMs;
      const delay = e.retryAfterMs ?? baseMs * 2 ** (attempt - 1) + jitter;
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  throw new Error("unreachable");
}
```

Honour `Retry-After` when the provider sends it. Do not retry a 400, a 401, or a content policy refusal. Retrying a validation error against the same prompt just burns money.

## Spend guard

```ts
// src/lib/spend.ts
let monthToDateUsd = 0; // in reality, read from your database

export function assertBudget(estimatedUsd: number): void {
  if (monthToDateUsd + estimatedUsd > config.LLM_MAX_MONTHLY_USD) {
    throw new Error("Monthly LLM budget exceeded");
  }
}
```

Put a hard spend ceiling in every project, including the ones you build for yourself. A runaway agent loop at 3am is a genuine financial risk, not a theoretical one.

## Tooling choices

- **Runtime**: Node 20 or later. Native fetch, native test runner.
- **Validation**: Zod. Use it for env, for model output, and for API input.
- **HTTP**: native fetch for your own adapters, official SDKs when you want streaming and tool calling handled for you.
- **Queue**: BullMQ with Redis for anything that takes more than a few seconds.
- **Tracing**: an LLM observability tool, or at minimum structured logs with a trace ID per conversation.

## Exercise

1. Scaffold the structure above and implement two provider adapters behind one interface.
2. Implement retry, spend guard, and usage logging.
3. Write one service with a Zod validated output and 15 eval cases.
4. Swap the configured provider with an environment variable and confirm every test still passes. That is your lock in test.

## You are done when

- No vendor SDK import exists outside `src/llm/`.
- Changing provider is one environment variable.
- You have a spend ceiling and per request cost logging in a real project.
