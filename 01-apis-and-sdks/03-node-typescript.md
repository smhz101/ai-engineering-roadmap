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

The same tree drawn as dependencies. Arrows point from the importer to what it imports, and only the two adapters touch a vendor SDK:

```mermaid
flowchart LR
    R["routes/chat.ts"] --> S["services/triage.ts"]
    S --> I["llm/provider.ts (interface)"]
    S --> PR["prompts/triage/v1.md"]
    S --> SC["schemas/triage.ts (Zod)"]
    S --> L["lib/retry.ts, lib/logger.ts"]
    F["llm/index.ts (factory, reads config)"] --> A1["llm/anthropic.ts"]
    F --> A2["llm/openai.ts"]
    A1 -. implements .-> I
    A2 -. implements .-> I
    A1 --> V1["Anthropic SDK"]
    A2 --> V2["OpenAI SDK"]
    R --> F
```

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

> [!WARNING]
> In Next.js, any environment variable prefixed `NEXT_PUBLIC_` is inlined into the browser bundle at build time. Name a key `NEXT_PUBLIC_LLM_API_KEY` once and it is public, in every deployed build, until you rotate it. Keep keys unprefixed and call the model only from route handlers or server actions.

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

The decision `withRetry` makes after each failed attempt:

```mermaid
flowchart TD
    A["Call fn(attempt, lastError)"] --> B{"Succeeded?"}
    B -- yes --> R["Return result"]
    B -- no --> C["lastError = error message"]
    C --> D{"status is undefined, or in 408, 429, 500, 502, 503, 504, 529?"}
    D -- no --> T["Throw"]
    D -- yes --> E{"attempt === attempts?"}
    E -- yes --> T
    E -- no --> F{"retryAfterMs set?"}
    F -- yes --> G["Wait retryAfterMs"]
    F -- no --> H["Wait baseMs x 2^(attempt - 1) + random jitter up to baseMs"]
    G --> I["attempt + 1"]
    H --> I
    I --> A
```

> [!WARNING]
> Look at the first branch: an error with no `status` counts as retryable. That is deliberate, so the Zod and `JSON.parse` failures in `triageTicket` get a second try with the error fed back. But it also retries the `max_tokens` truncation at the same `maxTokens` (it will truncate again) and any plain bug such as a `TypeError`. Give your own errors a `retryable` flag instead of relying on a missing status.

> [!TIP]
> The official SDKs already retry. Anthropic's TypeScript SDK and `openai-node` both retry twice by default (three attempts) on connection errors, 408, 409, 429 and 5xx, and honour `retry-after`. Wrap an SDK call in `withRetry({ attempts: 3 })` and one request can become nine. Set `maxRetries: 0` on the client inside your adapter so only one layer retries.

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

> [!IMPORTANT]
> A module level counter is per process. Run two instances, or deploy to serverless, and each copy has its own `monthToDateUsd`, so the real ceiling multiplies. Keep the running total in the database or Redis with an atomic increment, and also set a spend limit in the provider console as a backstop. On Anthropic, hitting that cap returns a 429 with no `retry-after` that will not succeed until access resumes, so your retry code must not treat it as a normal rate limit.

## Tooling choices

- **Runtime**: Node 20 or later. Native fetch, native test runner.
- **Validation**: Zod. Use it for env, for model output, and for API input.
- **HTTP**: native fetch for your own adapters, official SDKs when you want streaming and tool calling handled for you.
- **Queue**: BullMQ with Redis for anything that takes more than a few seconds.
- **Tracing**: an LLM observability tool, or at minimum structured logs with a trace ID per conversation.

## From the books

- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 10 "AI Engineering Architecture and User Feedback": builds a production architecture step by step, and one step adds a model router and gateway. Your `LlmProvider` interface plus factory is the smallest version of that gateway; the chapter shows where it goes next, with a router that picks a model per request and a gateway that sits in front of every provider.
- **Prompt Engineering for LLMs** (John Berryman and Albert Ziegler, O'Reilly, 2024), Chapter 4 "Designing LLM Applications": frames an LLM feature as a loop that converts the user's problem into the model's domain and the completion back into the user's. `triageTicket` is exactly that loop: ticket to prompt, completion to validated `Triage` object.
- **Prompt Engineering for LLMs** (John Berryman and Albert Ziegler, O'Reilly, 2024), Chapter 10 "Evaluating LLM Applications": covers offline evaluation with example suites and online evaluation. Read it before you write the 15 eval cases in the exercise.

## Exercise

1. Scaffold the structure above and implement two provider adapters behind one interface.
2. Implement retry, spend guard, and usage logging.
3. Write one service with a Zod validated output and 15 eval cases.
4. Swap the configured provider with an environment variable and confirm every test still passes. That is your lock in test.

## You are done when

- No vendor SDK import exists outside `src/llm/`.
- Changing provider is one environment variable.
- You have a spend ceiling and per request cost logging in a real project.

## References

**Official docs**

- [TypeScript SDK - Claude Platform Docs](https://platform.claude.com/docs/en/api/sdks/typescript) - default retries, timeouts, `streamIdleTimeout`, and abort behaviour of the official client.
- [anthropics/anthropic-sdk-typescript](https://github.com/anthropics/anthropic-sdk-typescript) - source of the Anthropic adapter's dependency; read `helpers.md` for the streaming helpers.
- [openai/openai-node](https://github.com/openai/openai-node) - the OpenAI adapter's dependency; its README documents retries, the 10 minute default timeout, and cancelling with an `AbortSignal`.
- [Zod](https://zod.dev) - schema validation for env, API input, and model output.

**Articles and guides**

- [Exponential Backoff and Jitter (AWS Architecture Blog, Marc Brooker)](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/) - simulations showing why the jitter in `withRetry` matters and which jitter variant spreads load best.
