# 01. Chat UX and Conversation Design

The model is rarely the reason a chatbot fails with users. The experience around it usually is.

## What users actually need

**Know what it can do.** An empty chat box with a blinking cursor is the worst possible onboarding. Open with a short statement of scope and three to five suggested questions drawn from real user queries. This single change raises engagement more than any model upgrade.

**See that something is happening.** Stream. Show status for retrieval and tool steps. Never a silent 15 second wait.

**Trust the answer.** Citations, source links, and a visible willingness to say "I do not know".

**Get to a human.** Always. Every support bot needs a visible escape hatch, and the handoff must carry the conversation transcript with it so the user does not repeat themselves. Hiding the handoff to force bot usage produces angry customers and bad reviews.

**Correct it.** Let users rephrase, regenerate, or say "that is not what I meant" and have the system actually use that.

## Design decisions to make deliberately

| Decision | Options | Default I would pick |
|---|---|---|
| Opening | empty, greeting, greeting with suggestions | Greeting with suggestions |
| Scope statement | hidden, in a tooltip, in the opening message | In the opening message |
| Streaming | yes, no | Yes, with status events |
| Markdown rendering | plain text, full markdown | Markdown, with safe link handling |
| Citation display | inline, panel, both | Both |
| Feedback | none, thumbs, thumbs plus comment | Thumbs plus optional comment |
| Human handoff | none, on request, proactive on failure | On request and proactive |
| History | none, session, persistent | Persistent for logged in users |
| Message editing | no, yes | Yes, with regeneration |

With the defaults above, one turn on the wire looks like this:

```mermaid
sequenceDiagram
    participant W as Chat widget
    participant S as Chat server
    participant R as Retrieval and tools
    participant M as Model
    W->>S: User message plus conversation ID
    S-->>W: status "Searching help articles"
    S->>R: Retrieve and run tools
    R-->>S: Passages and tool results
    S->>M: Prompt with passages
    M-->>S: Token stream
    S-->>W: Tokens, rendered as markdown as they arrive
    S-->>W: Citations for the panel
    S-->>W: Done, with a message ID
    W->>S: Thumbs plus optional comment, keyed by message ID
```

> [!TIP]
> If you stream over Server Sent Events, send status, tokens, citations, and done as separate named events (the `event:` field) so the widget can route each to the right place instead of parsing one mixed stream. Also do not auto scroll to the bottom while tokens arrive: keep the view at the start of the answer so the user can read it from the top.

> [!WARNING]
> Rendering model output as markdown is an injection surface. A prompt injected through retrieved content can make the model emit a link or an image whose URL carries conversation data to an attacker's server. Allow only links to domains you list, open them with `rel="noopener noreferrer"`, and do not render remote images from model output at all.

## Conversation design

**Scope statement.** Write it as the product owner, not the engineer. "I can help with orders, shipping, returns, and product questions. For account or billing issues I will connect you with the team."

**Failure messages matter more than success messages.** The three you must write deliberately:

- No answer in the corpus: "I do not have information about that. Would you like me to connect you with the team?"
- Tool failure: "I could not reach our order system just now. Let me connect you with someone who can check manually."
- Out of scope: "That is outside what I can help with. Here is how to reach the right team."

None of those should expose an error code, a model name, or a stack trace.

**Proactive handoff triggers.** Hand off automatically when:

- the user expresses frustration twice
- the same question is asked three times
- a refusal has been given twice in one conversation
- the user asks for a human, in any phrasing
- the topic touches legal, medical, financial advice, or a complaint

Implement these as rules in code, not as prompt instructions. They need to be reliable.

Every turn passes through the rules before the model is called, and every failure path ends in a written message or a handoff:

```mermaid
flowchart TD
    A[User message] --> B["Detect the language of this message"]
    B --> C{"Any handoff rule fires?"}
    subgraph Rules["Handoff rules, checked in code"]
        R1["Frustration expressed twice"]
        R2["Same question asked three times"]
        R3["Two refusals in this conversation"]
        R4["User asks for a human, any phrasing"]
        R5["Legal, medical, financial, or complaint"]
    end
    Rules -.-> C
    C -->|yes| H["Hand off to a human with the transcript"]
    C -->|no| D["Retrieve and run tools"]
    D --> E{Outcome}
    E -->|answer found| F["Short answer first, then detail and citations"]
    E -->|no answer in corpus| G["No answer message, offer the team"]
    E -->|tool failure| T["Tool failure message"]
    E -->|out of scope| O["Out of scope message with the right contact"]
    G -->|user accepts| H
    T --> H
```

> [!IMPORTANT]
> Keep the counters for these rules (frustration count, refusal count, repeated question count) in the conversation record on the server, not in the prompt or the widget. "Frustrated" and "same question" need a detector: a cheap classifier call or an embedding similarity check with a threshold. Log every time a rule fires so you can tune the thresholds against real transcripts.

**Tone.** Match the client's brand, and keep it short. Long chat answers are not read. Two to four sentences unless the question needs more. Put the answer first and the detail after.

## Multilingual

If users write in Urdu, Arabic, Hindi, or any language other than the corpus language:

- Detect the language of the user message, not of the conversation.
- Answer in the user's language while retrieving in the corpus language. Translate the query for retrieval, answer in the user's language, and cite the original source.
- Check right to left rendering properly, including mixed direction text with numbers and Latin product names, which is where layouts usually break.
- Test refusal and handoff messages in every supported language.

> [!TIP]
> Put `dir="auto"` on the element that wraps each message bubble. The browser then sets the direction from the first strong character of that message, so an Urdu reply and an English product name in the next bubble both render correctly without you detecting direction yourself.

## Widget implementation notes

- Keep the widget bundle small. A 500 KB chat widget on a client's storefront will be blamed for the page speed score.
- Load it lazily, on interaction, not on page load.
- Respect `prefers-reduced-motion` and keyboard navigation. Chat widgets are frequently inaccessible and it is easy to avoid.
- Persist conversation ID in storage so a page navigation does not lose the thread.
- Rate limit per IP and per session server side, not in the widget.

## From the books

- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 10 "AI Engineering Architecture and User Feedback": the second half of the chapter treats the conversation itself as a feedback source. Rephrasing, regenerating, abandoning, and asking for a human are signals you can extract and log, and it covers how to design explicit feedback such as thumbs so that it does not annoy users. This is the theory behind the correction and feedback rows in the table above.
- **Prompt Engineering for LLMs** (John Berryman and Albert Ziegler, O'Reilly, 2024), Chapter 8 "Conversational Agency": ends with a section on building a conversational agent, covering how to manage the conversation state you send to the model and the user experience around it. Useful when you decide what history to keep per turn.
- **Conversational Design** (Erika Hall, A Book Apart, 2018) (chapter not verified): written before LLM chatbots, it argues that every interface should behave like a good human conversation partner. Its principles, such as being cooperative, quick and clear, and tolerant of errors, map directly onto the scope statement and the failure messages in this module.

## Exercise

1. Take any chatbot you have built or used and write down its scope statement, its three failure messages, and its handoff triggers. If they do not exist, that is the finding.
2. Build a chat UI with streaming, status events, citations panel, thumbs feedback, and a working human handoff that carries the transcript.
3. Implement the proactive handoff rules in code and test each trigger.
4. Test the whole thing in a second language, including right to left if relevant.

## You are done when

- Every bot you ship opens with scope plus suggestions and has a visible handoff.
- Your failure messages are written deliberately and reviewed by the client.
- Handoff triggers are enforced in code, not hoped for in a prompt.

## References

**Articles and guides**

- [10 Guidelines for Designing Your Site's AI Chatbots](https://www.nngroup.com/articles/ai-chatbots-design-guidelines/) - Nielsen Norman Group research on scope messages, clickable suggestions, autoscrolling, and persistence across pages.
- [Amershi et al., 2019, "Guidelines for Human-AI Interaction"](https://www.microsoft.com/en-us/research/publication/guidelines-for-human-ai-interaction/) - 18 tested guidelines, including making clear what the system can do and supporting efficient correction.
- [People + AI Guidebook](https://pair.withgoogle.com/guidebook/) - Google PAIR's guidance on trust, feedback, and graceful failure in AI products.

**Official docs**

- [Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) - MDN reference for named events and the connection limits that matter for a streaming widget.
- [Structural markup and right-to-left text in HTML](https://www.w3.org/International/questions/qa-html-dir) - W3C guidance on `dir`, `dir="auto"` for user generated content, and mixed direction text.
- [prefers-reduced-motion CSS media feature](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion) - how to switch off typing animations and transitions for users who ask for less motion.
