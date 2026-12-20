# 04. Selling Automation as a Service

The commercial reason to learn n8n. Automation is easier to sell than custom software because the value is concrete and the timeline is short.

## Why it sells well

- **Short time to value.** Two weeks from kickoff to something working, rather than three months.
- **Measurable.** "This saves 12 hours a week" is a sentence a business owner can act on.
- **Low commitment for the buyer.** A single workflow is a small decision, and small decisions become large relationships.
- **It leads naturally to a retainer**, because automations need maintenance as the systems they connect keep changing.

## Finding the work

Ask any business owner these questions and you will find three projects:

1. What do you or your team do every day that is the same every time?
2. What information do you copy from one system into another?
3. What do you only find out about too late?
4. What takes you longest on a Monday?
5. Which emails do you answer with roughly the same reply?

The answers are usually: lead handling, quote preparation, invoice processing, report assembly, support triage, and content scheduling. Those are your product lines.

## Packaging it

Do not sell hours. Sell outcomes, as named packages.

**Example package structure:**

- **Audit**, fixed fee, one week. You map their processes, identify automation candidates, estimate time saved and cost for each, and deliver a prioritised roadmap. This de risks the buying decision and is paid work in itself. It also means you never quote a build blind.
- **Build**, fixed fee per automation, two to three weeks. Discovery, build, test, handover documentation, training session.
- **Care**, monthly retainer. Monitoring, error handling, changes when their tools change, monthly report of volume and cost, and a small allowance of changes.

The Care retainer is the business. One off builds are a treadmill. Recurring revenue is what makes the income stable, which is the actual goal.

## Pricing

Anchor on the value, not on your cost. If an automation saves 15 hours a month of someone's time, and that person costs the business a given amount, the annual saving is the anchor. A build fee of a fraction of the first year saving is an easy decision for the buyer.

Always separate and pass through:

- Model and API costs, either at cost with a transparent report, or with a defined markup the client knows about
- Hosting, if you host the n8n instance
- Third party service subscriptions

Never absorb usage based costs into a fixed fee without a cap. That is how a profitable project becomes a loss when volume grows.

## Scoping to avoid pain

- **Write down the trigger, the steps, and the success criterion** for each automation, and get it signed off before building.
- **Define the failure behaviour explicitly** with the client. What happens when the AI is unsure? Who gets notified? This conversation prevents the worst kind of dispute.
- **Cap the number of integrations** in the fixed fee. Each new system is real work.
- **Exclude** data cleanup, which is always worse than they said, and access provisioning, which always takes longer than they said.
- **Require a named owner** on the client side. An automation with no owner is unmaintained within a quarter.

## Handover and the retainer

What you deliver at the end of a build:

1. The working automation, in their own n8n instance or yours, stated clearly which
2. A one page diagram
3. A document of what they may change and what they must not
4. Credentials documented and owned by them
5. Error notifications routed to a named person
6. A recorded walkthrough
7. The running cost and what drives it

Then the Care conversation is natural, because they can see there is something to look after.

## Positioning

You are not competing with the cheapest freelancer on a marketplace. Your position is: a senior engineer who can build the automation, and also build the custom service when the automation is not enough, and who understands the business systems involved.

That combination is rarer than either skill alone, and it is what lets you charge properly.

## Exercise

1. Write the three package descriptions, with prices, for your own business. Actual numbers, not placeholders.
2. Build an audit template: the questions, the output format, the time saved calculation.
3. Take one past client and map three automations you could sell them this month. Write the one paragraph pitch for each.
4. Write the handover document template once, so you never write it from scratch again.
5. Write your own pass through cost policy and the exact sentence you will use to explain it on a call.

## You are done when

- You have named, priced packages rather than an hourly rate.
- You have an audit offer that is paid work and de risks every build you quote.
- You have a retainer offer and at least one client on it.
