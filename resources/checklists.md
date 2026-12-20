# Checklists

Print these. Use them.

## Before quoting an AI project

- [ ] I have seen real sample data, not a cleaned example
- [ ] I know where the data lives and who keeps it current
- [ ] API access is confirmed, or manual export is scoped as work
- [ ] I have run a small test with their real content
- [ ] I have written the context budget for each feature
- [ ] I have estimated monthly run cost, with a buffer
- [ ] I have asked for their cost per contact, or the equivalent value anchor
- [ ] I have a budget range from the client
- [ ] There is a named owner on the client side
- [ ] Data residency and privacy requirements are known
- [ ] The not doing list is written
- [ ] Failure behaviour is defined and agreed
- [ ] Usage cost treatment is in writing, with a cap

## Before shipping any AI feature

- [ ] Prompts are in version control with a version string
- [ ] Prompt version is logged with every output
- [ ] All model output passes through a validator
- [ ] Retry logic distinguishes retryable from non retryable errors
- [ ] `stop_reason` is checked, truncation is not treated as success
- [ ] Token usage and cost are logged per call
- [ ] A hard spend cap exists, and it degrades rather than failing open
- [ ] Rate limiting is in place per user and per IP
- [ ] Timeouts are set at every layer
- [ ] The eval set runs in CI and blocks a regression
- [ ] Tracing captures the full conversation or agent run
- [ ] A feature flag can disable the feature without a deploy
- [ ] The failure message is written, reviewed, and leaks no internals
- [ ] A runbook exists

## Before shipping RAG

- [ ] Chunks carry contextual headers
- [ ] Chunks carry full source metadata for citation
- [ ] Reindexing is incremental by content hash
- [ ] Deletes and unpublishes remove chunks from the index
- [ ] Query and document embedding models match, asserted at startup
- [ ] Hybrid search is implemented
- [ ] Reranking is implemented with a calibrated threshold
- [ ] The system can decline to answer, and does
- [ ] Citations are present and quote verified
- [ ] Tenant isolation is enforced in the query and proven by a test
- [ ] Conflict policy between sources is decided and documented
- [ ] Recall at 5 and faithfulness are measured
- [ ] The zero result report exists

## Before shipping an agent

- [ ] Iteration, cost, and wall clock limits are set
- [ ] Limits produce a graceful partial answer, not an exception
- [ ] Loop detection is implemented
- [ ] Every tool validates its arguments
- [ ] Every tool authorises against the session user, never a model supplied identity
- [ ] Side effecting tools are idempotent
- [ ] Destructive actions require human approval
- [ ] Tool results are treated as untrusted input
- [ ] The agent has been audited against the lethal trifecta
- [ ] Run state is durable and resumable
- [ ] A full trace is stored and viewable
- [ ] An authorisation attack test exists and passes
- [ ] Adversarial eval cases run on every change

## Project handover

- [ ] One page architecture diagram
- [ ] Runbook: disable, debug, reindex, alerts, escalation
- [ ] Documented configuration they may change
- [ ] Explicit list of what they must not change
- [ ] Credentials documented and owned by them
- [ ] Error notifications routed to a named person
- [ ] Recorded walkthrough
- [ ] Monthly running cost and what drives it
- [ ] Eval report with current accuracy numbers
- [ ] Support terms and response times
- [ ] Data retention and deletion policy

## Monthly, per live project

- [ ] Review thumbs down comments
- [ ] Check refusal rate trend
- [ ] Check cost against projection
- [ ] Review the most expensive conversations
- [ ] Review the zero result report and send it to the client
- [ ] Run the full eval set
- [ ] Check for provider model deprecations
- [ ] Send the client report
