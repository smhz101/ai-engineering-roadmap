# 02. Messaging Channels: WhatsApp, Slack, Telegram

Meeting users where they already are. Each channel has its own constraints, and the constraints matter more than the API.

## The shared architecture

```mermaid
sequenceDiagram
    participant P as Platform, WhatsApp or Slack
    participant H as Your webhook
    participant Q as Queue
    participant W as Worker
    participant M as Model

    P->>H: Inbound message
    H->>H: Verify signature and timestamp
    H->>H: Deduplicate by platform message id
    H-->>P: 200 OK, immediately
    H->>Q: Enqueue the job
    Q->>W: Claim
    W->>W: Load conversation state
    W->>M: Retrieval, tools, generation
    M-->>W: Reply
    W->>P: Send via the channel API
    W->>W: Persist the turn and the cost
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

## WhatsApp

The most commercially valuable channel in Pakistan, India, the Gulf, and much of Latin America, and the most constrained.

Key constraints:

- **The 24 hour customer service window.** You may send free form messages only within 24 hours of the user's last message. Outside it, you must use a pre approved template message. This shapes the entire product: reminders, follow ups, and notifications all need approved templates.
- **Template approval takes time** and templates get rejected. Build the template list into your project timeline.
- **Per conversation pricing**, with categories such as service, marketing, and utility priced differently. Factor this into the client's running cost, not just the model tokens.
- **Business verification** is required and can take weeks. Start it on day one of the project, before you write any code. This is the single most common cause of a delayed WhatsApp project.
- **Rich formatting is limited.** No markdown tables, limited buttons and list options. Design the conversation around that.

Practical notes:

- Use interactive buttons and list messages for structured choices rather than asking the user to type a number.
- Keep messages short. WhatsApp users expect chat, not documents.
- Handle media: users send photos of products, receipts, and error screens. A vision model on an inbound image is often the most useful feature in the whole bot.
- Voice notes are extremely common in some markets. Transcribe them.

## Slack

Best for internal tools: knowledge assistants, ops agents, incident helpers.

- **Respond within 3 seconds** or the user sees a timeout. Acknowledge, then post the real answer.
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
