# 02. Streaming Responses

Streaming is mostly a UX feature, and it is the single thing that makes an AI product feel fast. Time to first token matters more to perceived speed than total generation time.

## How it works

The provider returns Server Sent Events. Each event carries a delta, a small piece of the output. You accumulate deltas and render as they arrive. The stream ends with a final event carrying stop reason and usage.

Your backend sits in the middle: it reads the provider's stream and re-emits its own simpler events to the browser. The full path, including where a stop or a closed tab cuts it off, looks like this:

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Your backend
    participant P as Provider
    B->>S: POST /api/chat
    S->>P: streaming request with abort signal
    loop until the provider finishes
        P-->>S: delta event
        S-->>B: "data: {type: delta, text}"
    end
    P-->>S: final event with stop reason and usage
    S-->>B: "data: {type: done}"
    S->>S: save accumulated text
    opt user clicks stop or closes the tab
        B--xS: connection closed
        S->>P: abort, so you stop paying for tokens
    end
```

> [!IMPORTANT]
> A stream that started with HTTP 200 can still fail halfway. Anthropic's stream can carry an `error` event (for example `overloaded_error`, the streaming twin of a 529) after text has already arrived, and it also sends `ping` events you must ignore. Your adapter has to turn a mid-stream error event into a thrown error, which the official SDKs do for you.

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

> [!WARNING]
> When the client disconnects, `abort.abort()` makes the `for await` loop throw, so execution jumps to `catch` and `saveTurn` never runs. That is fine if a stopped answer should vanish. If your UI keeps partial answers marked as stopped, save `full` in the abort path as well, or the history the next turn resends will not match what the user saw.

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

> [!TIP]
> Laravel 12 also ships `response()->eventStream()`, which sets the `text/event-stream` content type for you and sends a closing event when the generator finishes. With a plain `response()->stream()`, if the closure returns a `Generator`, Laravel flushes between yields and disables nginx buffering itself. Either removes most of the manual `ob_flush()` and header work above.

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

The parsing loop, step by step:

```mermaid
flowchart TD
    A["reader.read()"] --> B{"done?"}
    B -- yes --> Z["Stream finished"]
    B -- no --> C["Decode bytes and append to buffer"]
    C --> D["Split buffer on blank line"]
    D --> E["Keep last piece in buffer: it may be incomplete"]
    E --> F{"Another complete frame?"}
    F -- no --> A
    F -- yes --> G{"Starts with 'data: '?"}
    G -- no --> F
    G -- yes --> H["JSON.parse the rest"]
    H --> I{"evt.type"}
    I -- delta --> J["onDelta(evt.text)"]
    I -- error --> K["throw"]
    J --> F
```

> [!NOTE]
> This parser only understands the format your own server writes: one `data:` line per event. The SSE format allows more, such as `event:` lines, several `data:` lines that join into one message, and comment lines starting with `:` that servers use as keep-alives. If you ever parse a provider's raw stream directly, handle all of those. The browser's built in `EventSource` does, but it only sends GET requests, which is why chat clients read the `fetch` body by hand.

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

## From the books

- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 9 "Inference Optimization": the section on inference performance metrics splits latency into time to first token and time per output token. That split is the reason streaming works: it does nothing for total time and everything for the first number, which is the one users feel.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 10 "AI Engineering Architecture and User Feedback": covers monitoring and user feedback in a production AI app. A stop button is a feedback signal too: log when users stop a stream, because it often means the answer was wrong or too long.
- **Prompt Engineering for LLMs** (John Berryman and Albert Ziegler, O'Reilly, 2024), Chapter 8 "Conversational Agency": has a section on user experience for conversational agents, a good companion to the UX list above when you add status events for tool calls.

## Exercise

1. Build a streaming chat endpoint in your main stack, end to end, with a working stop button.
2. Put it behind nginx and confirm it still streams. Then remove `X-Accel-Buffering` and watch it break, so you recognise the symptom later.
3. Add status events for a retrieval step and measure the difference in how fast it feels.
4. Load test the PHP version with 50 concurrent streams and observe the worker pool.

## You are done when

- You have a production grade streaming endpoint with abort handling and error isolation.
- You can debug a "streaming stopped working in production" report in minutes, because you know the three usual causes.

## References

**Official docs**

- [Streaming messages](https://platform.claude.com/docs/en/build-with-claude/streaming) - the exact event sequence (`message_start` through `message_stop`), `ping` events, and errors inside a stream.
- [Streaming API responses | OpenAI API](https://developers.openai.com/api/docs/guides/streaming-responses) - the same idea on the OpenAI Responses API, for writing a second adapter.
- [HTTP Responses (Laravel 12.x)](https://laravel.com/docs/12.x/responses) - the Streamed Responses section: `response()->stream()`, `response()->eventStream()` and the front end `useStream` hooks.
- [Laravel Octane](https://laravel.com/docs/12.x/octane) - the long lived server option that keeps streams from tying up PHP FPM workers.
- [Module ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) - see `proxy_buffering`: how the `X-Accel-Buffering` response header turns buffering off per response.

**Specifications**

- [Using server-sent events (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) - the event stream format in plain language, including comments and multi line data.
- [HTML Standard: Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) - the normative parsing rules, for when your parser and a provider disagree.
