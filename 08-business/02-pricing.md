# 02. Pricing AI Projects

AI projects have a cost structure most developers have never priced before: an ongoing variable cost that scales with usage and that you do not fully control.

## The three components

**1. Build.** Your time to deliver. Fixed fee where scope is clear, which it should be for a productized service.

**2. Run.** Model and infrastructure costs, which continue forever and vary with volume.

**3. Maintain.** Monitoring, fixes, content updates, and adaptation as providers and the client's systems change. Recurring.

Pricing only the first is the mistake that turns a profitable project into an unpaid support obligation.

## Never absorb usage cost without a cap

The rule. State it in every proposal.

Three workable models:

**Pass through with transparency.** The client's own provider account, or your account with a monthly statement at cost. Cleanest, no margin on usage, no risk.

**Pass through with markup.** The same, with a stated percentage. Covers your overhead on managing it. Be open about the percentage; clients accept it when it is disclosed and resent it when they discover it.

**Included up to a cap.** "Includes up to 2,000 conversations per month, then a stated rate per additional thousand." Simplest for the client to understand and the easiest to sell. Set the cap from measured data, with margin, and make the overage rate cover your worst case.

Whichever you use, put a hard technical spend ceiling in the system that degrades gracefully. A pricing model is not a cost control.

> [!WARNING]
> Enforce the ceiling per client in your own code, counted from the token usage each API response reports. A spend limit on your provider account protects you as a whole, not each client: one client's runaway agent loop can use up the budget every other client depends on.

## Estimating the run cost

Before you can price, you must measure. From your cost calculator:

```
cost per conversation = tokens in  * input price
                      + tokens out * output price
                      + retrieval and reranking
                      + any per message channel fee
```

Then:

```
monthly run cost = cost per conversation * expected volume
                 + hosting
                 + vector store
                 + observability
                 + channel fees
```

Apply a buffer. On your first project of a type, double it. Real traffic includes retries, failed parses, agent loops, and users who discover the bot is fun. Your happy path estimate is always low.

Then sanity check against the client's volume. If they handle 3,000 support contacts a month and your bot handles 60 percent, that is 1,800 conversations, not 3,000.

> [!TIP]
> Check which provider discounts your design actually uses before you price. Work that does not need an instant answer, such as overnight document extraction, can go through Anthropic's batch API at half the standard rate, and prompt caching makes a repeated system prompt far cheaper on cache hits. Price from the discounted rate only for the traffic that really gets it.

## Value based anchoring

Cost tells you the floor. Value tells you the price.

For a support bot:

```
contacts per month                         3,000
deflection rate achieved                      55%
contacts deflected                          1,650
cost per human handled contact      (client's figure)
monthly saving                 = 1,650 * that figure
```

Ask the client for their cost per contact during discovery. Most know it or can get it. That number, not your token cost, is what your price should be anchored to.

For document extraction: documents per month, minutes of manual entry each, cost of that labour.

For lead response: leads per month, current response time, conversion difference between a 5 minute response and a 5 hour one.

How cost and value combine into a price:

```mermaid
flowchart TD
    subgraph Floor["Cost: the floor"]
        CPC["Cost per conversation"] --> Run["Monthly run cost"]
        Run --> Buf["Apply a buffer, doubled on a first project of a type"]
        Buf --> Vol["Sanity check against the client's real volume"]
    end
    subgraph Value["Value: the price"]
        Ask["Client's cost per contact, asked in discovery"] --> Save["Monthly saving = contacts deflected x cost per contact"]
    end
    Vol --> Price["Price: build fee a fraction of the first year saving, monthly a smaller fraction of the monthly saving"]
    Save --> Price
    Price --> Pilot["Make the numbers credible: measure them in a pilot"]
```

> [!TIP]
> Illustrative numbers: if the client says a human handled contact costs them 4 dollars, 1,650 deflected contacts save 6,600 dollars a month. A monthly fee of 1,500 dollars is then an easy yes, and your token cost for those conversations is irrelevant to the conversation.

A build fee of a fraction of the first year saving, plus a monthly that is a smaller fraction of the monthly saving, is an easy decision for a buyer who believes the numbers. Your job is to make the numbers credible, which means measuring them during a pilot rather than asserting them in a proposal.

## The pilot

For a client who is unsure, a paid pilot is the right instrument:

- Fixed, modest fee
- Narrow scope: one use case, a subset of content, a limited user group
- Four to six weeks
- A defined success metric agreed in advance
- A stated price for the full rollout if the metric is met

This de risks the decision, gets you paid for the discovery work, and gives you real volume data to price the full project accurately. It also filters out clients who will not commit, before you spend weeks on a proposal.

## Common pricing mistakes

- **Hourly for AI work.** You are paid for a prompt iteration that took 20 minutes and delivered the project, and penalised for being efficient.
- **Fixed fee including unlimited usage.** The failure mode described above.
- **No maintenance in the quote.** Then providing it free because you cannot abandon a client.
- **Pricing against marketplace rates.** Those buyers are not your buyers.
- **Quoting before measuring.** Run a small test with their real content before you put a number on paper.
- **Free pilots.** A free pilot signals the work has no value and attracts clients who will not buy.

## Payment terms

- Deposit before starting. Half is reasonable for a build.
- Milestone payments on anything over a few weeks.
- Monthly fees in advance, not arrears.
- Usage costs billed monthly with the statement attached.
- Late payment terms written down.

For international clients, be explicit about currency, the payment method, and who bears the transfer cost.

> [!IMPORTANT]
> Provider prices and models change during a contract, and models get retired. Write in the proposal that usage is billed at the provider's rate at the time of use, and that a forced model migration is a scoped change, so a price rise or a retirement is not silently your cost.

## From the books

- **Value-Based Fees** (Alan Weiss, Wiley, 3rd ed. 2021), Chapter 2 "The Lunacy of Time-and-Materials Models": the long form of this module's case against hourly billing, that time based fees punish efficiency and cap your income. Useful when a client asks for an hourly rate.
- **Value-Based Fees** (Alan Weiss, Wiley, 3rd ed. 2021), Chapter 4 "How to Establish Value-Based Fees": ties the fee to agreed business objectives and measures of value rather than to effort, which is the same move as anchoring on the client's cost per contact.
- **Pricing Creativity: A Guide to Profit Beyond the Billable Hour** (Blair Enns, 2018): argues for value based pricing in service firms and for presenting the client with options rather than a single number. Read it before writing your pilot and rollout offers (chapter not verified).
- **Hourly Billing Is Nuts** (Jonathan Stark): a short book aimed at independent consultants making the switch from hourly to value pricing, with practical wording for the conversation (chapter not verified).

## Exercise

1. Build a pricing calculator spreadsheet: inputs are volume and token estimates, outputs are your run cost, your floor price, and the value anchored price.
2. Take one past project and reprice it with this model. Compare to what you actually charged.
3. Write your pilot offer: scope, fee, duration, success metric, and the rollout price.
4. Write the usage cost paragraph for your standard proposal, in plain language a non technical owner will understand.
5. For your two product lines, set actual prices. Write them down and use them.

## You are done when

- You never quote an AI project without a usage cap or pass through stated in writing.
- You ask every prospect for their cost per contact, or the equivalent, during discovery.
- You have a paid pilot offer and have used it at least once.

## References

**Official docs**

- [Pricing (Claude Platform Docs)](https://platform.claude.com/docs/en/about-claude/pricing) - per million token prices, cache prices, and batch prices, the inputs to your run cost formula.
- [Batch processing (Claude Platform Docs)](https://platform.claude.com/docs/en/build-with-claude/batch-processing) - half price asynchronous processing for work that can wait up to 24 hours.
- [Prompt caching (Claude Platform Docs)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) - how cache writes and hits are priced, for a long system prompt reused on every call.

**Articles and guides**

- [Hourly Billing Is Nuts](https://jonathanstark.com/hbin) - Jonathan Stark's book page, with the core argument for pricing outcomes instead of hours.
- [Win Without Pitching](https://www.winwithoutpitching.com/) - Blair Enns's firm, whose writing on value pricing and selling expertise sits behind this module's anchoring advice.
