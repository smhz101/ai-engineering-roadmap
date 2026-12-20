# 02. Building Agent Workflows in n8n

Going beyond a single AI node to a system a client depends on.

## Reference architecture: inbound lead handling

A real, sellable automation.

```
Trigger: webhook from the website form, or Gmail trigger, or CRM webhook
  |
  v
Normalise the payload (Set node)
  |
  v
Dedupe: check CRM for an existing contact by email
  |
  v
Enrich: company lookup by domain (HTTP Request)
  |
  v
AI: score and classify the lead (Basic LLM Chain + structured output)
  |     fit score, urgency, project type, budget signal, summary
  v
Switch on score
  |-- high  -> create CRM deal, notify Slack with buttons, draft a reply
  |-- medium-> create CRM contact, add to nurture sequence
  +-- low   -> log only, send a polite templated reply
  |
  v
Draft reply (Basic LLM Chain, brand voice prompt)
  |
  v
Human approval (Slack buttons, or Gmail draft rather than send)
  |
  v
Send, then log the outcome
```

Design notes that make this production grade rather than a demo:

- **Dedupe before enriching.** Enrichment calls cost money.
- **Score with a structured parser**, so the Switch can branch on a real field.
- **Never auto send the first reply** in the first version. Create a draft or require approval. Earn the client's trust, then automate further.
- **Log every decision** to a sheet or a database table the client can see. This is both your debugging tool and your proof of value.
- **Make the scoring criteria a parameter**, not hard coded in the prompt, so the client can adjust what counts as a good lead without calling you.

The approval step with the Slack node's Send and Wait for Response operation works like this:

```mermaid
sequenceDiagram
    participant N as n8n lead workflow
    participant SL as Slack
    participant A as Approver
    N->>SL: Post the draft reply with Approve and Decline buttons
    Note over N: Execution pauses until someone responds
    A->>SL: Clicks Approve
    SL->>N: Signed callback to the n8n Request URL
    N->>N: Verify the signature, check Restrict Who Can Approve
    N->>N: Resume with approved, respondedAt, and the responder
    N->>N: Send, then log the outcome
```

> [!WARNING]
> If Restrict Who Can Approve is left empty, anyone who can see the Slack message can approve the send, including any guests in that channel. Set it to the named approvers. Also prefer in-Slack approval buttons over link buttons: a link button opens an n8n page, and n8n cannot tell who clicked it, so your log loses the "who approved" field you will want in a dispute.

## Reference architecture: document processing

Every file ends in one of two places, the system of record or a person's review queue:

```mermaid
flowchart TD
    A["Trigger: new file in Drive, email attachment, or upload webhook"] --> B{"Branch by file type"}
    B -->|PDF| P["Extract text, OCR if no text layer"]
    B -->|image| I["Vision model extraction"]
    B -->|docx| D["Extract"]
    P --> X["AI extraction: Basic LLM Chain, schema, auto fixing parser"]
    I --> X
    D --> X
    X --> V["Validate in a Code node: business rules, totals, required fields"]
    V --> S{"Switch on validation"}
    S -->|valid| W["Write to the system of record"]
    S -->|invalid| H["Human review queue with the extracted draft"]
    W --> N["Notify and archive"]
    H --> N
```

The human review queue for invalid extractions is what makes this acceptable to a finance team. Never silently drop a failed extraction.

> [!TIP]
> In the validation Code node, recompute totals from the extracted line items and compare them with the extracted total, rather than trusting either number on its own. A mismatch is the cheapest and most reliable signal that the model misread a row, and it is exactly the case a finance reviewer wants to see.

## Keeping workflows maintainable

Canvas spaghetti is a real problem, and it is what makes clients give up on maintaining the automation themselves.

- **One workflow, one job.** Use sub workflows aggressively.
- **Name every node** for what it does in the business, not `HTTP Request3`.
- **Add sticky notes** explaining the why, not the what. This is the documentation the client will actually read.
- **Keep credentials in n8n credentials**, never hard coded in a node.
- **Version control.** Export workflow JSON to a git repository. n8n has source control features on some plans, and a nightly export to git works otherwise. Without this you have no history and no rollback.

> [!NOTE]
> n8n's built in Git backed environments are on the Business and Enterprise self hosted plans and the Enterprise cloud plan. On anything else, a nightly cron of `n8n export:workflow --backup --output=<dir>/` writes one pretty printed file per workflow, which diffs well in git. Exported credentials stay encrypted unless you pass `--decrypted`; never commit a decrypted export.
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

## From the books

- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 4 "Evaluate AI Systems": how to define evaluation criteria for your application and build an evaluation pipeline. The golden set of inputs and expected classifications in the testing section above is the small, practical version of what this chapter describes.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 10 "AI Engineering Architecture and User Feedback": its sections on monitoring and on AI pipeline orchestration cover what to log and how to chain components, which is the job your decision log and named error paths are doing in n8n.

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

## References

**Official docs**

- [Approvals](https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.slack/approvals) - the Slack node's Send and Wait for Response operation, signature checks, and approver restrictions.
- [Wait](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.wait/) - resuming on a webhook call with `$execution.resumeUrl`, and limiting wait time.
- [Break workflows into smaller parts](https://docs.n8n.io/flow-logic/subworkflows/) - sub workflows with Execute Sub-workflow; their executions do not count toward plan limits.
- [Structured Output Parser](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.outputparserstructured/) - defining the schema the scoring and extraction steps return.
- [Use the command line](https://docs.n8n.io/hosting/cli-commands/) - `export:workflow` and `export:credentials` flags for nightly git backups.
- [Environments (Classic)](https://docs.n8n.io/source-control-environments/) - n8n's Git branch based environments, and which plans include them.
