# 01. The Chat Completions Mental Model

Every provider's chat API is the same shape underneath. Learn the shape once and the SDKs become details.

## The request

```jsonc
{
  "model": "some-model-id",
  "system": "Standing instructions for the assistant.",
  "messages": [
    { "role": "user",      "content": "Hello" },
    { "role": "assistant", "content": "Hi, how can I help?" },
    { "role": "user",      "content": "What did I just say?" }
  ],
  "tools": [ /* optional tool definitions */ ],
  "max_tokens": 1024,
  "temperature": 0.2,
  "stream": false
}
```

Three roles matter:

- **system**: standing instructions. Some providers take it as a top level field, others as the first message. Functionally the same.
- **user**: input from the human.
- **assistant**: previous model output, plus tool call requests.

Some APIs add a **tool** or **function** role for tool results. Covered in the agents section.

## The response

```jsonc
{
  "content": "Text the model generated",
  "stop_reason": "end_turn" | "max_tokens" | "tool_use" | "stop_sequence",
  "usage": { "input_tokens": 412, "output_tokens": 88 }
}
```

Always read `stop_reason`. Treating a `max_tokens` truncation as a complete answer is a classic production bug: the user gets a sentence that stops mid word and your parser gets invalid JSON.

Always read `usage` and log it. This is how you know what a feature costs.

## Statelessness and history management

There is no session. You rebuild the conversation on every call. Which means you need a history policy from day one.

```ts
interface Msg { role: "user" | "assistant"; content: string }

const MAX_HISTORY_TOKENS = 3000;

function buildMessages(history: Msg[], next: string): Msg[] {
  const trimmed = trimToBudget(history, MAX_HISTORY_TOKENS);
  return [...trimmed, { role: "user", content: next }];
}

function trimToBudget(history: Msg[], budget: number): Msg[] {
  const out: Msg[] = [];
  let used = 0;
  // keep the most recent turns, walking backwards
  for (let i = history.length - 1; i >= 0; i--) {
    const cost = countTokens(history[i].content) + 4; // per message overhead
    if (used + cost > budget) break;
    out.unshift(history[i]);
    used += cost;
  }
  return out;
}
```

Three history strategies, in increasing sophistication:

1. **Sliding window.** Keep the last N turns. Simple, loses early context.
2. **Summarise and replace.** When history exceeds the budget, summarise the oldest half into one assistant message and keep the recent turns verbatim. Best default for support chat.
3. **Retrieve from history.** Store every turn with embeddings and retrieve only the relevant past turns. Best for long running assistants, more machinery.

Always keep the first user message verbatim. It usually contains the actual goal.

## Idempotency and request IDs

Generate a request ID per call, log it with the provider's response ID, and store both with the output. When a client says "the bot said something wrong yesterday", you want to retrieve the exact request that produced it. Without this you are debugging by guessing.

## What to log on every call

```
request_id, user_id, conversation_id, prompt_version, model,
input_tokens, output_tokens, cost, latency_ms, stop_reason,
tool_calls, error, truncated_input_hash
```

Store the prompt and the output too, subject to the client's data policy. You cannot build evals without real examples, and real examples only exist if you logged them.

## Exercise

1. Write a minimal chat client in your main language. No SDK, raw HTTP. You will understand the SDKs better afterwards.
2. Add history trimming with a token budget, and prove it works by logging the token count every turn of a 30 turn conversation.
3. Implement summarise and replace. Compare answer quality against sliding window on a conversation where turn 2 contains a key fact.
4. Add the full logging line above to a database table.

## You are done when

- You can call any chat API from raw HTTP without reading the SDK docs.
- Your chat code has an explicit, tested history policy.
- Every call in your projects is logged with tokens, cost, and stop reason.
