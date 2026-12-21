# 02. Streaming Responses

Streaming is mostly a UX feature, and it is the single thing that makes an AI product feel fast. Time to first token matters more to perceived speed than total generation time.

## How it works

The provider returns Server Sent Events. Each event carries a delta, a small piece of the output. You accumulate deltas and render as they arrive. The stream ends with a final event carrying stop reason and usage.

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Your server
    participant M as Model provider

    B->>S: POST /api/chat
    S-->>B: headers for an event stream
    S->>M: request with stream true
    loop while generating
        M-->>S: delta
        S-->>B: data event, delta
    end
    M-->>S: stop reason and usage
    S-->>B: data event, done
    S->>S: persist the full turn and the cost
    Note over B,S: If the user disconnects,<br/>abort the provider request.<br/>Otherwise you pay for unseen tokens.
```


## Server side: Node

```ts
import express from "express";

const app = express();

app.post("/api/chat", express.json(), async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // important behind nginx
  res.flushHeaders();

  const abort = new AbortController();
  req.on("close", () => abort.abort()); // stop billing when the user leaves

  try {
    const stream = await llm.stream({
      system: SYSTEM_PROMPT,
      messages: req.body.messages,
      maxTokens: 1024,
      signal: abort.signal,
    });

    let full = "";
    for await (const delta of stream) {
      full += delta;
      res.write(`data: ${JSON.stringify({ type: "delta", text: delta })}\n\n`);
    }

    res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
    await saveTurn(req.body.conversationId, full);
  } catch (err) {
    res.write(`data: ${JSON.stringify({ type: "error", message: "Generation failed" })}\n\n`);
  } finally {
    res.end();
  }
});
```

Points that bite people:

- `X-Accel-Buffering: no` or nginx will buffer your whole stream and defeat the purpose.
- Abort on client disconnect. Otherwise you pay for tokens nobody sees.
- Never leak provider error details to the client. Log them, return a generic message.
- Persist the accumulated text after the stream completes, not during.

## Server side: Laravel

```php
<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ChatController extends Controller
{
    public function stream(Request $request, \App\Services\LlmClient $llm): StreamedResponse
    {
        $validated = $request->validate([
            'conversation_id' => ['required', 'uuid'],
            'message'         => ['required', 'string', 'max:4000'],
        ]);

        return response()->stream(function () use ($validated, $llm) {
            $full = '';

            foreach ($llm->stream($validated['message']) as $delta) {
                $full .= $delta;
                echo 'data: ' . json_encode(['type' => 'delta', 'text' => $delta]) . "\n\n";

                if (ob_get_level() > 0) {
                    ob_flush();
                }
                flush();

                if (connection_aborted()) {
                    break;
                }
            }

            echo 'data: ' . json_encode(['type' => 'done']) . "\n\n";
            flush();

            \App\Models\Message::create([
                'conversation_id' => $validated['conversation_id'],
                'role'            => 'assistant',
                'content'         => $full,
            ]);
        }, 200, [
            'Content-Type'      => 'text/event-stream',
            'Cache-Control'     => 'no-cache, no-transform',
            'X-Accel-Buffering' => 'no',
        ]);
    }
}
```

With PHP FPM, long lived streaming connections occupy a worker each. Under load this exhausts your pool. For anything beyond light traffic, run the streaming endpoint on Octane, on a separate Node service, or put it behind a dedicated pool.

## Client side

```ts
async function sendMessage(messages: Msg[], onDelta: (t: string) => void) {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
  });

  if (!res.body) throw new Error("No stream");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n\n");
    buffer = lines.pop() ?? "";          // keep the incomplete frame

    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const evt = JSON.parse(line.slice(6));
      if (evt.type === "delta") onDelta(evt.text);
      if (evt.type === "error") throw new Error(evt.message);
    }
  }
}
```

The buffering of partial frames is the bug everyone hits. A chunk boundary can land in the middle of an event, so you must hold the remainder.

## UX details that matter

- Render markdown incrementally but handle unclosed code fences gracefully.
- Show a stop button and wire it to the abort controller.
- Auto scroll, but stop auto scrolling the moment the user scrolls up.
- Show a thinking indicator before the first token, because retrieval and tool calls happen before any text.
- For agents, stream status events too: "searching documents", "querying orders". Perceived latency drops sharply when the user can see progress.

## When not to stream

- Structured output calls. Partial JSON is useless.
- Background jobs and webhooks.
- Anything where you post process the full text before showing it, such as moderation or citation rewriting.

## Exercise

1. Build a streaming chat endpoint in your main stack, end to end, with a working stop button.
2. Put it behind nginx and confirm it still streams. Then remove `X-Accel-Buffering` and watch it break, so you recognise the symptom later.
3. Add status events for a retrieval step and measure the difference in how fast it feels.
4. Load test the PHP version with 50 concurrent streams and observe the worker pool.

## You are done when

- You have a production grade streaming endpoint with abort handling and error isolation.
- You can debug a "streaming stopped working in production" report in minutes, because you know the three usual causes.
