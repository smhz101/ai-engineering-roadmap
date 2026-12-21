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

> [!NOTE]
> The response above is simplified. Anthropic's Messages API returns `content` as an array of typed blocks (text, tool use) and has more stop reasons than the four shown, including `refusal`, `pause_turn` and `model_context_window_exceeded`. OpenAI's Chat Completions calls the same field `finish_reason`. Map every value explicitly in your adapter and treat an unknown one as an error, not as success.

## Statelessness and history management

There is no session. You rebuild the conversation on every call. Which means you need a history policy from day one.

Here is what that looks like over two turns. The provider remembers nothing between calls, so your server stores each turn and resends the whole history:

```mermaid
sequenceDiagram
    participant U as User
    participant S as Your server
    participant DB as Database
    participant P as Provider API
    U->>S: "Hello"
    S->>P: system + [user: "Hello"]
    P-->>S: assistant: "Hi, how can I help?"
    S->>DB: store both turns
    S-->>U: "Hi, how can I help?"
    U->>S: "What did I just say?"
    S->>DB: load history
    S->>P: system + [user, assistant, user: "What did I just say?"]
    P-->>S: assistant reply
    S->>DB: store new turns
    S-->>U: assistant reply
```

Every turn resends every earlier turn, so input tokens (and cost) grow with the length of the conversation until you trim.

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

`trimToBudget` walks backwards from the newest message and stops at the first one that does not fit:

```mermaid
flowchart TD
    A["Start at newest message, used = 0"] --> B["cost = countTokens(content) + 4"]
    B --> C{"used + cost > budget?"}
    C -- yes --> F["Stop: return kept messages"]
    C -- no --> D["Prepend message to output, used += cost"]
    D --> E{"Older message left?"}
    E -- yes --> B
    E -- no --> F
```

> [!WARNING]
> As written, this loop drops the first user message as soon as the conversation outgrows the budget, which breaks the rule below about keeping it verbatim. Pin the first user message separately and trim only what sits between it and the recent turns. Trim in user and assistant pairs too, because some providers reject a history that starts with an assistant message.

> [!TIP]
> `countTokens` with a local tokenizer is an estimate, and each provider tokenizes differently. Leave 10 to 20 percent headroom in the budget, or use the provider's token counting endpoint when you need an exact figure (Anthropic's is free to call, with its own rate limit).

Three history strategies, in increasing sophistication:

1. **Sliding window.** Keep the last N turns. Simple, loses early context.
2. **Summarise and replace.** When history exceeds the budget, summarise the oldest half into one assistant message and keep the recent turns verbatim. Best default for support chat.
3. **Retrieve from history.** Store every turn with embeddings and retrieve only the relevant past turns. Best for long running assistants, more machinery.

Always keep the first user message verbatim. It usually contains the actual goal.

## Idempotency and request IDs

Generate a request ID per call, log it with the provider's response ID, and store both with the output. When a client says "the bot said something wrong yesterday", you want to retrieve the exact request that produced it. Without this you are debugging by guessing.

> [!TIP]
> You do not have to invent the provider side. Anthropic returns a `request-id` header on every response, and the same value appears as `request_id` in error bodies. Store it next to your own ID, because it is the first thing provider support asks for.

## What to log on every call

```
request_id, user_id, conversation_id, prompt_version, model,
input_tokens, output_tokens, cost, latency_ms, stop_reason,
tool_calls, error, truncated_input_hash
```

Store the prompt and the output too, subject to the client's data policy. You cannot build evals without real examples, and real examples only exist if you logged them.

## From the books

- **Prompt Engineering for LLMs** (John Berryman and Albert Ziegler, O'Reilly, 2024), Chapter 3 "Moving to Chat": explains how chat models grew out of completion models through RLHF and walks through the chat completion API. Useful background for why the request is a list of role tagged messages: under the hood it is still one document the model continues.
- **Prompt Engineering for LLMs** (John Berryman and Albert Ziegler, O'Reilly, 2024), Chapter 8 "Conversational Agency": its section on managing conversations treats history as context you select and organise, not a transcript you replay. Read it before building summarise and replace.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 2 "Understanding Foundation Models": the sampling section explains what `temperature` actually changes, and the sections on structured outputs and the probabilistic nature of AI explain why the same request can return different answers, which is one more reason to log every call.

## Exercise

1. Write a minimal chat client in your main language. No SDK, raw HTTP. You will understand the SDKs better afterwards.
2. Add history trimming with a token budget, and prove it works by logging the token count every turn of a 30 turn conversation.
3. Implement summarise and replace. Compare answer quality against sliding window on a conversation where turn 2 contains a key fact.
4. Add the full logging line above to a database table.

## You are done when

- You can call any chat API from raw HTTP without reading the SDK docs.
- Your chat code has an explicit, tested history policy.
- Every call in your projects is logged with tokens, cost, and stop reason.

## References

**Official docs**

- [Using the Messages API](https://platform.claude.com/docs/en/build-with-claude/working-with-messages) - states that the API is stateless by default and shows a multi turn request built by hand.
- [Messages - Claude API Reference](https://platform.claude.com/docs/en/api/messages) - every request field and the full list of `stop_reason` values.
- [Conversation state | OpenAI API](https://developers.openai.com/api/docs/guides/conversation-state) - the OpenAI side of the same idea, plus how the context window limits history.
- [Token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting) - exact input token counts before you send, for history budgets.
- [Claude API errors](https://platform.claude.com/docs/en/api/errors) - error shapes and the `request-id` header worth logging on every call.
