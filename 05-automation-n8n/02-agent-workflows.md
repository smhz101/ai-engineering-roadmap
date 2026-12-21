# 02. Building Agent Workflows in n8n

Going beyond a single AI node to a system a client depends on.

## Reference architecture: inbound lead handling

A real, sellable automation.

```mermaid
flowchart TD
    A["Trigger: website form, inbox or CRM webhook"] --> B[Normalise the payload]
    B --> C{Already in the CRM?}
    C -- yes --> D[Update the existing contact]
    C -- no --> E[Enrich by company domain]
    E --> F[AI scoring with structured output]
    D --> F
    F --> G{Score}
    G -- high --> H["Create deal, notify Slack with buttons"]
    G -- medium --> I["Create contact, add to nurture"]
    G -- low --> J["Log only, send templated reply"]
    H --> K[Draft reply in brand voice]
    I --> K
    K --> L{Human approves?}
    L -- yes --> M[Send]
    L -- no --> N[Edit or discard]
    M --> O[Log the outcome]
    J --> O
    N --> O
```

Design notes that make this production grade rather than a demo:

- **Dedupe before enriching.** Enrichment calls cost money.
- **Score with a structured parser**, so the Switch can branch on a real field.
- **Never auto send the first reply** in the first version. Create a draft or require approval. Earn the client's trust, then automate further.
- **Log every decision** to a sheet or a database table the client can see. This is both your debugging tool and your proof of value.
- **Make the scoring criteria a parameter**, not hard coded in the prompt, so the client can adjust what counts as a good lead without calling you.

## Reference architecture: document processing

```
Trigger: new file in Drive, email attachment, or upload webhook
  |
  v
Branch by file type
  |-- PDF  -> extract text (and OCR if no text layer)
  |-- image-> vision model extraction
  +-- docx -> extract
  |
  v
AI extraction (Basic LLM Chain + schema + auto fixing parser)
  |
  v
Validate (Code node: business rules, totals, required fields)
  |
  v
Switch on validation
  |-- valid   -> write to the system of record
  +-- invalid -> route to a human review queue with the extracted draft
  |
  v
Notify and archive
```

The human review queue for invalid extractions is what makes this acceptable to a finance team. Never silently drop a failed extraction.

## Keeping workflows maintainable

Canvas spaghetti is a real problem, and it is what makes clients give up on maintaining the automation themselves.

- **One workflow, one job.** Use sub workflows aggressively.
- **Name every node** for what it does in the business, not `HTTP Request3`.
- **Add sticky notes** explaining the why, not the what. This is the documentation the client will actually read.
- **Keep credentials in n8n credentials**, never hard coded in a node.
- **Version control.** Export workflow JSON to a git repository. n8n has source control features on some plans, and a nightly export to git works otherwise. Without this you have no history and no rollback.
- **Separate environments.** A development instance and a production instance, or at minimum clearly separated workflows with different credentials.

## Testing

Weaker than in code, so compensate:

- Pin input data on triggers during development
- Build a test workflow that fires 20 representative payloads through the production workflow and checks the outputs
- Keep a golden set of inputs and expected classifications, the same discipline as in the evals module
- Test the failure paths deliberately: what happens when the CRM is down, when the model returns invalid JSON, when the file is corrupt

## Handing over to a client

What a client needs to maintain an automation:

1. A one page diagram of what it does
2. Documented variables they may change, such as scoring criteria and email templates
3. A clear statement of what they must not change
4. Where errors go and who gets notified
5. The monthly running cost and what drives it
6. Your support terms

Write this down and include it in the delivery. It is also what justifies a retainer.

## Exercise

1. Build the lead handling workflow end to end against real tools, with approval before sending.
2. Build the document processing workflow with a human review queue.
3. Refactor both into sub workflows so no canvas has more than 15 nodes.
4. Set up nightly workflow JSON export to a git repository.
5. Write the handover document for one of them, as if for a non technical client.

## You are done when

- Your workflows are versioned in git.
- Every automation you deliver has a handover document and a named error path.
- You have shipped at least one automation where a human approves before the irreversible step.
