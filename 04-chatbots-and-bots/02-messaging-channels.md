# 02. Messaging Channels: WhatsApp, Slack, Telegram

Meeting users where they already are. Each channel has its own constraints, and the constraints matter more than the API.

## The shared architecture

The webhook handler and the worker are separate, and only the handler is on the platform's clock:

```mermaid
sequenceDiagram
    participant P as Channel platform
    participant H as Webhook handler
    participant D as Dedup store
    participant Q as Queue
    participant W as Worker
    participant A as Agent or RAG pipeline
    P->>H: POST inbound message
    H->>H: Verify signature
    H->>D: Claim platform message ID
    D-->>H: Fresh, or already seen
    H->>Q: Enqueue
    H-->>P: ACK 200 within the platform timeout
    Note over P,H: Slack allows 3 seconds, then counts the delivery as failed and retries
    Q->>W: Deliver job
    W->>W: Load conversation state
    W->>A: Run the agent or RAG pipeline
    A-->>W: Reply
    W->>P: Send reply through the channel API
    W->>W: Persist
```

Two rules that apply everywhere:

1. **Acknowledge the webhook immediately and process asynchronously.** Platforms time out in seconds and retry on failure. A synchronous model call in a webhook handler produces duplicate processing under load.
2. **Deduplicate by platform message ID.** Every platform redelivers. Without a dedup table your bot will answer the same message three times.

```ts
app.post("/webhook/whatsapp", async (req, res) => {
  if (!verifySignature(req)) return res.sendStatus(401);
  res.sendStatus(200);                              // ACK first

  const messageId = extractMessageId(req.body);
  const fresh = await dedupe.claim(messageId, { ttlSeconds: 86400 });
  if (!fresh) return;                               // already handled

  await queue.add("handle-message", { payload: req.body });
});
```

> [!WARNING]
> This handler sends the 200 before `queue.add` runs. If the process dies or Redis is down at that moment, the message is lost: the platform saw a success and will not retry, and `dedupe.claim` has already marked it as seen. Enqueueing takes milliseconds, so the safer order is the one in the diagram: claim, enqueue, then ACK, and release the claim if the enqueue throws. Also note the 86400 second TTL: Meta retries failed WhatsApp deliveries for up to 7 days, so keep WhatsApp message IDs at least that long.

> [!NOTE]
> `verifySignature` differs per channel and needs the raw request body. WhatsApp sends an HMAC SHA-256 of the body, keyed with your app secret, in `X-Hub-Signature-256`. Slack signs `v0:timestamp:body`, and you must reject requests whose timestamp is more than five minutes off. Telegram has no HMAC at all: set a `secret_token` when you call `setWebhook` and compare the `X-Telegram-Bot-Api-Secret-Token` header.

## WhatsApp

The most commercially valuable channel in Pakistan, India, the Gulf, and much of Latin America, and the most constrained.

Key constraints:

- **The 24 hour customer service window.** You may send free form messages only within 24 hours of the user's last message. Outside it, you must use a pre approved template message. This shapes the entire product: reminders, follow ups, and notifications all need approved templates.
- **Template approval takes time** and templates get rejected. Build the template list into your project timeline.
- **Per conversation pricing**, with categories such as service, marketing, and utility priced differently. Factor this into the client's running cost, not just the model tokens.
- **Business verification** is required and can take weeks. Start it on day one of the project, before you write any code. This is the single most common cause of a delayed WhatsApp project.
- **Rich formatting is limited.** No markdown tables, limited buttons and list options. Design the conversation around that.

Every outbound WhatsApp message passes this check, which is why reminders and follow ups need templates:

```mermaid
flowchart TD
    A["Need to message a WhatsApp user"] --> B{"Last message from the user within 24 hours?"}
    B -->|yes| C["Free form message, buttons, or list"]
    B -->|no| D{"Approved template for this purpose?"}
    D -->|yes| E["Send the template, priced by its category"]
    D -->|no| F["Cannot send. Submit a template and wait for approval"]
    E --> G["User replies, a new 24 hour window opens"]
    G --> C
```

> [!WARNING]
> WhatsApp pricing changed under this module's feet. Meta moved from per conversation to per message pricing on 1 July 2025, and from 1 October 2026 it charges for service (non template) replies beyond 1,000 free per phone number per month, and for utility templates sent inside the open window. A busy support bot now has a message bill on top of the token bill. Check the current pricing page before every quote.

> [!IMPORTANT]
> Since 15 January 2026, Meta's terms restrict general purpose AI assistants on the WhatsApp Business Platform to markets where Meta is legally required to allow them. A bot scoped to the client's own products, orders, and support is the shape to build and sell; "ChatGPT on WhatsApp" for the public is not.

Practical notes:

- Use interactive buttons and list messages for structured choices rather than asking the user to type a number.
- Keep messages short. WhatsApp users expect chat, not documents.
- Handle media: users send photos of products, receipts, and error screens. A vision model on an inbound image is often the most useful feature in the whole bot.
- Voice notes are extremely common in some markets. Transcribe them.

## Slack

Best for internal tools: knowledge assistants, ops agents, incident helpers.

- **Respond within 3 seconds** or the user sees a timeout. Acknowledge, then post the real answer.
- Slack retries a failed delivery up to three times (almost immediately, after 1 minute, after 5 minutes) and marks each retry with an `x-slack-retry-num` header. Repeated failures can get your event subscription disabled, which is one more reason to ACK first.
- **Threads are your conversation boundary.** Use `thread_ts` as the conversation ID. This maps cleanly and users understand it.
- Use **Block Kit** for structured output: sections, buttons, context blocks for citations.
- **Approval flows are natural here.** A button in a Slack message is a good human in the loop gate for an agent action.
- Respect **channel versus DM** scope. A bot that answers in a public channel exposes answers to everyone in it, which matters if your retrieval is permission scoped.
- Mind the **per user permission problem**: if the bot has access to everything and answers whoever asks, it leaks. Scope retrieval by the asking user's actual permissions.

## Telegram

The simplest API of the three, and useful for consumer bots and internal tooling.

- Long polling or webhooks, both straightforward.
- Inline keyboards for structured choices.
- Generous message limits and good media support.
- No template or window restrictions, which makes it the easiest channel for proactive messaging.
- Weak identity: anyone can message the bot, so you need your own account linking for anything personalised.

## Cross channel design

If a client wants more than one channel, build the core as a channel agnostic service and write thin adapters.

```ts
interface ChannelAdapter {
  name: string;
  parseInbound(payload: unknown): InboundMessage;
  sendText(conversationId: string, text: string): Promise<void>;
  sendChoices(conversationId: string, prompt: string, options: Choice[]): Promise<void>;
  supportsRichText: boolean;
  maxMessageLength: number;
}
```

Then the agent produces an abstract response, and the adapter renders it within the channel's constraints. Without this, you will write the same bot three times.

The adapters are the only code that knows a channel exists:

```mermaid
flowchart LR
    WA["WhatsApp webhook"] --> WAA["WhatsApp adapter"]
    SL["Slack Events API"] --> SLA["Slack adapter"]
    TG["Telegram webhook"] --> TGA["Telegram adapter"]
    WAA -->|parseInbound| Core["Channel agnostic core: state, agent, RAG"]
    SLA -->|parseInbound| Core
    TGA -->|parseInbound| Core
    Core -->|"abstract response"| R{"Render per channel"}
    R -->|"sendText, sendChoices"| WAA
    R -->|"sendText, sendChoices"| SLA
    R -->|"sendText, sendChoices"| TGA
```

## From the books

- **Designing Data-Intensive Applications** (Martin Kleppmann, O'Reilly, 2017), Chapter 11 "Stream Processing": the section on messaging systems explains what happens when consumers crash, how brokers redeliver, and why redelivery means you must design for duplicates. Its fault tolerance section frames idempotence as the practical way to get effectively once processing, which is exactly what the dedup table gives you.
- **Release It!** (Michael T. Nygard, Pragmatic Bookshelf, 2nd ed. 2018), Chapter 5 "Stability Patterns": timeouts, bulkheads, and circuit breakers. A channel worker calls a model, a retrieval store, and a channel API in sequence; each of those calls needs a timeout, and a slow model must not exhaust the workers that send replies.

## Exercise

1. Build the webhook, dedup, queue, and worker architecture for one channel.
2. Implement the channel adapter interface and add a second channel behind it.
3. For WhatsApp, draft five template messages for a real use case and note which categories they fall into.
4. Handle an inbound image and an inbound voice note end to end.
5. Build one approval flow using Slack buttons that gates an agent write action.

## You are done when

- Your webhook handlers ACK immediately and deduplicate.
- You have a channel adapter abstraction, not three copies of the bot.
- You can explain the WhatsApp 24 hour window and template requirements to a client before quoting the project.

## References

**Official docs**

- [Create a webhook endpoint](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint) - WhatsApp verification handshake, `X-Hub-Signature-256` validation, and the 7 day retry window.
- [Service messages](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages) - Meta's definition of the 24 hour customer service window and what you may send inside and outside it.
- [Pricing on the WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) - current per message pricing, categories, and the free tier; read before every quote.
- [New pricing policy for AI Providers leveraging the WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/ai-providers) - the restriction on general purpose AI assistants and where it applies.
- [The Events API](https://docs.slack.dev/apis/events-api/) - Slack's 3 second rule, retry schedule, and retry headers.
- [Verifying requests from Slack](https://docs.slack.dev/authentication/verifying-requests-from-slack) - the signing scheme and the five minute replay window.
- [Telegram Bot API](https://core.telegram.org/bots/api) - `setWebhook`, `secret_token`, inline keyboards, and retry behaviour on non 2xx responses.
