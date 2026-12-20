# 03. Prompt Engineering That Survives Production

Ignore the "100 magic prompts" content. Production prompting is a small set of techniques plus a discipline of versioning and testing.

## The core principle

A prompt is a specification. Vague specification, vague output. If you would not hand the instruction to a new contractor and expect correct work, the model will not do better.

## Anatomy of a production prompt

```
1. Role and scope        Who the model is and what it is responsible for
2. Task                  The specific job, stated imperatively
3. Context               The data it needs, clearly delimited
4. Rules and constraints Explicit do and do not
5. Output format         Exact shape, ideally a schema
6. Examples              Two to five, covering edge cases
7. The actual input      Last, clearly marked
```

Keep the stable parts at the top and the variable parts at the bottom. This is also what prompt caching rewards.

### A worked example

Bad:

```
Summarise this support ticket and tell me how urgent it is.
```

Good:

```
You are a support triage assistant for an e commerce store running WooCommerce.

Task: read one customer support ticket and produce a triage record.

Rules:
- Base everything only on the ticket text. Do not invent order details.
- If the ticket does not state something, use null, never a guess.
- "urgent" means the customer cannot complete a purchase, has been charged
  incorrectly, or reports a security problem. Shipping delays are "normal".
- Keep the summary under 25 words.

Output: a single JSON object matching this schema, no prose, no markdown fence:
{
  "summary": string,
  "category": "billing" | "shipping" | "product" | "account" | "other",
  "urgency": "urgent" | "normal" | "low",
  "order_id": string | null,
  "customer_sentiment": "angry" | "neutral" | "happy"
}

Examples:
<example>
  <ticket>My card was charged twice for order 10432. Fix this now.</ticket>
  <output>{"summary":"Customer double charged on one order","category":"billing","urgency":"urgent","order_id":"10432","customer_sentiment":"angry"}</output>
</example>
<example>
  <ticket>Hi, roughly when will my parcel arrive? No rush.</ticket>
  <output>{"summary":"Customer asking for delivery timeline","category":"shipping","urgency":"low","order_id":null,"customer_sentiment":"neutral"}</output>
</example>

<ticket>
{{TICKET_TEXT}}
</ticket>
```

Notice what changed: a defined role, an explicit definition of the ambiguous word "urgent", a null policy, a hard schema, and examples that teach the edge case rather than the obvious case.

## Techniques worth knowing

**Zero shot.** Just instructions. Fine for simple, unambiguous tasks.

**Few shot.** Add two to five examples. This is the highest leverage technique available. Choose examples that cover your edge cases, not your happy path, because the model already handles the happy path.

**Chain of thought.** Ask for reasoning before the answer. It improves multi step problems. With reasoning models this is built in and you should not ask for it again. When you need a machine readable answer, put reasoning in a separate field:

```json
{ "reasoning": "...", "answer": "..." }
```

and have your code read only `answer`.

**Delimiters.** Wrap untrusted input in clear tags, such as XML style tags. This improves accuracy and is also your first weak line of defence against prompt injection.

**Prefilling.** Some APIs let you begin the assistant's reply. Prefilling with `{` strongly pushes toward JSON. Prefilling with a heading pushes toward a format.

**Decomposition.** Two reliable calls beat one unreliable call. Extract, then classify. Retrieve, then answer. Each step becomes separately testable, which is worth more than the token saving you lose.

**Negative instruction is weak.** "Do not mention pricing" works less reliably than "Only discuss features. If asked about pricing, reply exactly: I will connect you with sales." Give the model the thing to do instead of the thing to avoid.

**Say what to do when uncertain.** Always. "If the context does not contain the answer, say: I do not have that information." Without this line, the model fills the gap.

## Prompts are code

Treat them as such:

- Store them in version control, not in a database row someone edits at 2am and not pasted inline in a controller.
- Give each one a version string and log which version produced which output.
- Never change a prompt without running your eval set. Prompt changes regress silently.
- Template them with a real templating approach, so injection of user data is deliberate.

Suggested layout:

```
prompts/
  triage/
    v1.md
    v2.md
    schema.json
    evals.jsonl
```

```ts
import { readFileSync } from "node:fs";

const PROMPT_VERSION = "triage/v2";

export function buildTriagePrompt(ticket: string): string {
  const tpl = readFileSync(`prompts/${PROMPT_VERSION}.md`, "utf8");
  return tpl.replace("{{TICKET_TEXT}}", ticket);
}
```

## Context engineering

The industry has largely moved from "prompt engineering" to "context engineering", and the rename is meaningful. The question is no longer "what clever wording unlocks the model" but "what is the minimum correct set of information this call needs, and in what order".

Practical rules:

- Retrieve less and better. Five relevant chunks beat twenty mediocre ones.
- Put the question at the end, after the context.
- Strip boilerplate from retrieved documents. Headers, footers, and nav menus burn tokens and dilute attention.
- Summarise conversation history rather than truncating it mid thought.
- Give tool definitions only for the tools that are relevant to the current state. Twenty tool definitions in every call degrades selection accuracy.

## Anti patterns

- Politeness padding. "Please, if you would be so kind" does nothing. Spend those tokens on examples.
- Threats and bribes. "I will tip you 200 dollars" is folklore. Do not ship it.
- One giant prompt that does five jobs. Split it.
- Prompts that embed data that changes, when it should be retrieved.
- Relying on the system prompt for security. It is guidance, not a boundary.

## Exercise

1. Take a prompt from a project you already have and rewrite it with the seven part anatomy. Keep both versions.
2. Build an eval set of 20 inputs with expected outputs for that task. Run both prompts. Measure.
3. Deliberately break it: find three inputs where the better prompt still fails, and add examples that fix those cases without breaking the others.
4. Set up the `prompts/` directory structure with versioning in one real project.

## You are done when

- Every prompt in your projects lives in version control with a version string.
- You have an eval set you run before shipping a prompt change.
- You can take a vague client request and turn it into a specified prompt with a schema and examples in under 20 minutes.

## Further reading

- Your provider's prompt engineering guide. Read it properly, the official ones are good.
- Search for "context engineering" for current thinking on managing what goes into the window.
