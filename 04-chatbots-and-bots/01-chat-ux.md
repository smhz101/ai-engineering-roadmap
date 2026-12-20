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

**Tone.** Match the client's brand, and keep it short. Long chat answers are not read. Two to four sentences unless the question needs more. Put the answer first and the detail after.

## Multilingual

If users write in Urdu, Arabic, Hindi, or any language other than the corpus language:

- Detect the language of the user message, not of the conversation.
- Answer in the user's language while retrieving in the corpus language. Translate the query for retrieval, answer in the user's language, and cite the original source.
- Check right to left rendering properly, including mixed direction text with numbers and Latin product names, which is where layouts usually break.
- Test refusal and handoff messages in every supported language.

## Widget implementation notes

- Keep the widget bundle small. A 500 KB chat widget on a client's storefront will be blamed for the page speed score.
- Load it lazily, on interaction, not on page load.
- Respect `prefers-reduced-motion` and keyboard navigation. Chat widgets are frequently inaccessible and it is easy to avoid.
- Persist conversation ID in storage so a page navigation does not lose the thread.
- Rate limit per IP and per session server side, not in the widget.

## Exercise

1. Take any chatbot you have built or used and write down its scope statement, its three failure messages, and its handoff triggers. If they do not exist, that is the finding.
2. Build a chat UI with streaming, status events, citations panel, thumbs feedback, and a working human handoff that carries the transcript.
3. Implement the proactive handoff rules in code and test each trigger.
4. Test the whole thing in a second language, including right to left if relevant.

## You are done when

- Every bot you ship opens with scope plus suggestions and has a visible handoff.
- Your failure messages are written deliberately and reviewed by the client.
- Handoff triggers are enforced in code, not hoped for in a prompt.
