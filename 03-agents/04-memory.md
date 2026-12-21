# 04. Memory and State

"Memory" in agent systems covers several different things that get conflated. Separate them.

## Four kinds of memory

**1. Working memory.** The current conversation in the context window. Ephemeral, bounded by your token budget. Managed by trimming and summarising, as covered in the chat API module.

**2. Episodic memory.** Durable records of past conversations and runs. Stored in your database. Retrieved when relevant. This is what lets an assistant say "last time you asked about this, we found X".

**3. Semantic memory.** Facts about the user or the domain, extracted and stored as structured data. "Prefers email over phone." "Account tier is business." "Timezone is Asia/Karachi."

**4. Procedural memory.** Learned workflows and preferences about how to do things. Rare in practice, mostly a research topic. Ignore it for client work.

In practice, for commercial projects, you need 1 and 3, sometimes 2, almost never 4.

How the three kinds you will actually build feed each other and the prompt:

```mermaid
flowchart LR
    subgraph Stores["Durable storage"]
        SM["Semantic memory:<br/>user_memory table"]
        EM["Episodic memory:<br/>past conversations or their summaries"]
    end
    subgraph Prompt["What the model sees this turn"]
        SP["System prompt with<br/>the relevant facts"]
        WM["Working memory:<br/>summary + recent turns"]
    end
    SM -->|"relevant subset only"| SP
    EM -->|"retrieved when relevant"| SP
    WM -->|"extract stated facts"| SM
    WM -->|"store transcript or summary"| EM
```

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

What `manageHistory` does, step by step:

```mermaid
flowchart TD
    H["history"] --> B{"Tokens <= HISTORY_BUDGET?"}
    B -->|Yes| R1["Return history unchanged"]
    B -->|No| S["Split: recent = last 6 messages,<br/>older = everything before"]
    S --> O{"older is empty?"}
    O -->|Yes| R2["Return recent"]
    O -->|No| L["Summarise older, max 200 words"]
    L --> R3["Return summary message + recent"]
```

> [!WARNING]
> `history.slice(-KEEP_RECENT_TURNS)` counts messages, not turns. In an agent, one turn can be an assistant message plus several tool results, so the cut can land between a tool call and its result. Providers reject a tool result whose call is missing (Anthropic requires each `tool_result` to come right after its `tool_use`). Move the cut point back until the recent slice starts with a user message that is not a tool result.

Always keep the first user message verbatim alongside the summary. It contains the original goal and summaries reliably blur it.

> [!IMPORTANT]
> The code above does not do this yet: the first user message goes into `older` and gets summarised like everything else. Pin it explicitly, for example by returning `[firstUserMessage, summaryMessage, ...recent]` and excluding the first message from `older`.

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

> [!WARNING]
> This prompt does not mention the sensitive categories listed further down (health, financial detail, protected characteristics, identification numbers), so it will extract them when a user states them. Add them to the "Do not extract" list and also filter the output in code before it is stored. A prompt is a request to the model, not a control.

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

> [!TIP]
> `UNIQUE (user_id, key)` keeps one current value per fact, which is what injection needs, but an upsert on it overwrites the old value. The contradiction rule below ("keep the history of the change") needs a second, append only table, for example `user_memory_history`, written in the same transaction as the upsert.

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

The `status` column moves between these states:

```mermaid
stateDiagram-v2
    [*] --> running
    running --> awaiting_approval: tool call waits for approval, pending_call set
    awaiting_approval --> running: approved
    running --> completed
    running --> failed
    running --> aborted
    completed --> [*]
    failed --> [*]
    aborted --> [*]
```

Persist after every iteration. This gives you resumability, an audit trail, and the ability to run agents on a queue rather than in a web request, which you want for anything taking more than a few seconds.

## From the books

- **Hands-On Large Language Models** (Jay Alammar and Maarten Grootendorst, O'Reilly, 2024), Chapter 7 "Advanced Text Generation Techniques and Tools": The memory section implements three working memory strategies in LangChain: the full conversation buffer, a windowed buffer of recent turns, and a running conversation summary. Summarise and keep is a hybrid of the last two, and seeing all three side by side makes the trade-off concrete.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 6 "RAG and Agents": The chapter ends its agents half with a Memory section, treating memory as an agent component next to tools and planning, and it sits in the same chapter as RAG. That is the right mental model: episodic memory is retrieval over your own past conversations.
- **Building Applications with AI Agents** (Michael Albada, O'Reilly, 2025), Chapter 6 "Knowledge and Memory": A chapter on what an agent should know and remember across interactions; read it with the "rules that keep memory from becoming a liability" above as your checklist.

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

## References

**Articles and guides**

- [Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) - compaction, structured note taking, and "context rot": why a smaller, curated context beats a full one.

**Official docs**

- [Persistence](https://docs.langchain.com/oss/python/langgraph/persistence) - LangGraph's checkpointers (run state) and stores (long term memory), the framework version of `agent_runs` and `user_memory`.

**Papers**

- [Packer et al., 2023, "MemGPT: Towards LLMs as Operating Systems"](https://arxiv.org/abs/2310.08560) - paging between the context window and external storage, summarise and keep taken to its logical end.
- [Park et al., 2023, "Generative Agents: Interactive Simulacra of Human Behavior"](https://arxiv.org/abs/2304.03442) - a memory stream retrieved by recency, importance, and relevance, plus periodic reflection into higher level facts.
- [Liu et al., 2023, "Lost in the Middle: How Language Models Use Long Contexts"](https://arxiv.org/abs/2307.03172) - evidence for injecting the relevant subset rather than every fact you have.
