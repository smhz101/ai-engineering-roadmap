# 04. Memory and State

"Memory" in agent systems covers several different things that get conflated. Separate them.

## Four kinds of memory

**1. Working memory.** The current conversation in the context window. Ephemeral, bounded by your token budget. Managed by trimming and summarising, as covered in the chat API module.

**2. Episodic memory.** Durable records of past conversations and runs. Stored in your database. Retrieved when relevant. This is what lets an assistant say "last time you asked about this, we found X".

**3. Semantic memory.** Facts about the user or the domain, extracted and stored as structured data. "Prefers email over phone." "Account tier is business." "Timezone is Asia/Karachi."

**4. Procedural memory.** Learned workflows and preferences about how to do things. Rare in practice, mostly a research topic. Ignore it for client work.

In practice, for commercial projects, you need 1 and 3, sometimes 2, almost never 4.

## Working memory: the summarise and keep pattern

```ts
const HISTORY_BUDGET = 3000;
const KEEP_RECENT_TURNS = 6;

async function manageHistory(history: Msg[]): Promise<Msg[]> {
  if (countMessagesTokens(history) <= HISTORY_BUDGET) return history;

  const recent = history.slice(-KEEP_RECENT_TURNS);
  const older = history.slice(0, -KEEP_RECENT_TURNS);
  if (older.length === 0) return recent;

  const summary = await llm.complete({
    system: "Summarise this conversation history. Preserve: the user's goal, "
          + "decisions made, facts established, and anything the user asked you to remember. "
          + "Drop pleasantries. Write in third person. Maximum 200 words.",
    messages: [{ role: "user", content: renderTranscript(older) }],
    maxTokens: 350,
    temperature: 0,
  });

  return [
    { role: "assistant", content: `[Earlier conversation summary]\n${summary.text}` },
    ...recent,
  ];
}
```

Always keep the first user message verbatim alongside the summary. It contains the original goal and summaries reliably blur it.

## Semantic memory: extract, store, inject

```ts
const MEMORY_EXTRACTION_PROMPT = `Read this conversation turn and extract any durable
facts about the user that would be useful in future conversations.

Only extract facts the user stated. Do not extract:
- anything you inferred rather than being told
- transient state (what they are doing right now)
- anything you yourself suggested, unless they confirmed it

Output JSON: {"facts":[{"key":"...","value":"...","confidence":"high|medium"}]}
If there is nothing durable, return {"facts":[]}.`;
```

Storage:

```sql
CREATE TABLE user_memory (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL,
  key         text NOT NULL,
  value       text NOT NULL,
  confidence  text NOT NULL,
  source_conversation_id uuid,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, key)
);
```

Then inject the relevant subset into the system prompt at the start of a conversation. Note: the relevant subset, not everything. A system prompt stuffed with 80 facts about the user is both expensive and counterproductive.

### Rules that keep memory from becoming a liability

- **Store what the user said, not what you concluded.** "Mentioned preferring email" is defensible. "Dislikes phone calls" is an inference you cannot support.
- **Never store sensitive categories** unless the client has an explicit legal basis and has asked for it: health, financial detail, protected characteristics, identification numbers. This is a compliance issue, not a design preference.
- **Make it visible and editable.** The user should be able to see and delete what is stored about them. For anything in a GDPR jurisdiction this is a requirement, not a nicety.
- **Handle contradiction.** New information supersedes old. Keep the history of the change rather than silently overwriting, so you can explain it.
- **Expire it.** A preference from two years ago may be stale.
- **Scope by tenant and user.** Same isolation discipline as retrieval.

## Episodic memory

Store full conversation transcripts with embeddings, and retrieve relevant past conversations when a new one starts or when the user references something prior.

Useful for long running professional assistants. Overkill for a support bot where each conversation is independent. Decide based on whether users return and expect continuity.

The cheaper 80 percent version: store a one paragraph summary per conversation, and when a returning user starts a new one, inject their last three summaries. Far less machinery, most of the benefit.

## State for multi step agents

Separate from memory: the state of the current task. For an agent that may pause for human approval, or resume after a failure, you need durable run state.

```sql
CREATE TABLE agent_runs (
  id            uuid PRIMARY KEY,
  user_id       uuid NOT NULL,
  status        text NOT NULL,   -- running | awaiting_approval | completed | failed | aborted
  task          text NOT NULL,
  messages      jsonb NOT NULL,  -- full message array, for resumption
  iterations    integer NOT NULL DEFAULT 0,
  cost_usd      numeric(10,6) NOT NULL DEFAULT 0,
  pending_call  jsonb,           -- the tool call awaiting approval
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
```

Persist after every iteration. This gives you resumability, an audit trail, and the ability to run agents on a queue rather than in a web request, which you want for anything taking more than a few seconds.

## Exercise

1. Implement summarise and keep. Test it on a 40 turn conversation where turn 3 contains a critical fact, and verify the fact survives.
2. Implement semantic memory extraction with the stated restrictions. Run it over 20 real conversation turns and review what it extracted. You will find things it should not have stored, and that is the point of the exercise.
3. Build a user facing view of stored memory with a delete button.
4. Implement durable run state and prove you can kill the process mid run and resume it.
5. Implement contradiction handling and verify a changed preference updates rather than duplicates.

## You are done when

- Your long conversations do not degrade or blow the context budget.
- Stored memory is scoped, visible, deletable, and free of sensitive categories.
- Your agent runs survive a process restart.
