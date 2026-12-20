# 03. Discovery Calls and Scoping

Most failed AI projects were lost in the first conversation, not in the build.

## What discovery is for

Three things:

1. Find out whether there is a real problem worth solving
2. Find out whether you can solve it with what is actually available
3. Get the information you need to quote accurately

It is not for demonstrating how much you know about AI. A client who feels understood buys. A client who has been lectured at compares quotes.

## The questions

**On the problem:**

- Walk me through how this is handled today, step by step.
- Who does it, and how long does it take them?
- How many times does this happen a week?
- What goes wrong with it now?
- What happens if nothing changes?
- Why now? What made you look into this this month?

That last question is the most important one in the call. If the answer is vague, there is no deadline and no budget, and the project will stall.

**On success:**

- If this works perfectly, what is different in six months?
- How would you measure that?
- What would make you consider it a failure?
- Who else has to agree to this?

**On data, which is where projects actually die:**

- Where does this information live right now?
- Is it in one place or several?
- Is it current? Who keeps it up to date?
- Can I see a real sample? Not a clean example, a real one.
- Is any of it personal, financial, or health related?
- Does any of it need to stay in a specific country?
- Can I get API access, or is it manual export?

**On constraints:**

- What is the budget range you had in mind?
- When do you need this live?
- What has to integrate with it?
- Is there anything the system absolutely must not do?

Ask for the budget. Directly. A client who will not indicate a range is not ready to buy, and finding that out in the call saves you a week of proposal writing.

## The red flags

- **"We want AI"** with no problem attached. There is no project here yet. Offer a paid audit.
- **No named owner.** It will not get the client side attention it needs.
- **The data does not exist**, is scattered across inboxes, or is badly out of date. This is the single most common project killer. Scope data cleanup separately or walk away.
- **Expecting 100 percent accuracy.** Set expectations in the call or refuse the project.
- **"Just like ChatGPT but for our business"** with no scope. Narrow it or decline.
- **No budget indication** after being asked twice.
- **Wants a fixed price for an undefined scope.** Offer a paid discovery phase instead.
- **Wants to automate a process nobody has documented.** Automating chaos produces faster chaos.

## Setting expectations in the call

Say these things early, every time:

- "It will be wrong sometimes. The design question is what happens when it is, and we will build for that." This single sentence prevents more disputes than anything else you can say.
- "Everything it says will be traceable to a source, and it will say when it does not know."
- "We will measure it. You will get a report of accuracy and cost."
- "There is an ongoing running cost that depends on usage. I will show you the numbers before we start."
- "Anything that sends a message, moves money, or deletes something will need a human to approve it, at least at first."

Clients who have been sold magic elsewhere find this refreshing, and it positions you as the engineer rather than the salesperson.

## Translating request to solution

| They ask for | They often need |
|---|---|
| An AI agent | A workflow with one AI step |
| A chatbot trained on our data | RAG with citations |
| AI that knows our products | A product search tool plus RAG over policies |
| AI to answer customer emails | Draft generation with human approval |
| Fine tune a model on our documents | RAG, almost always |
| AI to analyse our sales data | A text to SQL tool over their database |
| Full automation | Automation with a human review queue |

Your value in discovery is making this translation and explaining why the simpler thing is better. It is also how you avoid quoting a six week agent build for a two week workflow.

## The scope document

Before any build, write and get sign off on:

1. The problem, in their words
2. What the system will do, as a numbered list
3. What it will explicitly not do
4. The data sources and who provides access, with a date
5. The integrations, named
6. The success metric and how it is measured
7. Failure behaviour: what happens when it is unsure, when a tool is down, when it is out of scope
8. What requires human approval
9. Who the named owner is on their side
10. Timeline with milestones and their dependencies
11. Price: build, monthly, usage treatment
12. What is out of scope and how a change is handled

Item 3 is the one that saves the project. Write down what it will not do, explicitly, and have them acknowledge it.

Item 4 with a date matters because waiting for API credentials is the most common cause of a delayed AI project, and it needs to be visibly their dependency, not your delay.

## Exercise

1. Write your discovery question list and keep it open during calls.
2. Write the five expectation setting sentences in your own words and practise saying them.
3. Build your scope document template with all twelve items.
4. Take one past project that went badly. Identify which discovery question, if asked, would have caught it.
5. Run a discovery call with a real prospect and fill the template from it. Notice what you could not answer.

## You are done when

- You ask for the budget range in every call.
- Every project starts with a signed scope document that includes an explicit not doing list.
- You can translate a client's AI request into the simplest solution that works, and explain why.
