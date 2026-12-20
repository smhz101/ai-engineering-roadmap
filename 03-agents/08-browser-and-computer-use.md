# 08. Computer Use and Browser Agents

Agents that operate a browser or a desktop by taking screenshots and issuing clicks and keystrokes. Impressive, improving fast, and currently the least reliable thing in this repository.

## When it is the right tool

Only when there is no API. That is essentially the whole decision.

Legitimate cases:

- A client's legacy internal system with no API and no database access
- A supplier portal that must be checked daily and offers no integration
- Filling a government or bank form that exists only as a web page
- End to end testing of your own application

If an API, a database, or an export exists, use it. A browser agent is slower by orders of magnitude, more expensive, and will break when someone changes a CSS class.

## How it works

Two broad approaches:

**Vision based.** Screenshot the page, send it to a vision model, get back coordinates to click and text to type. Works on anything visible, including canvas and legacy applications. Slower, more expensive, less precise.

With a provider's computer use tool, the vision approach is ordinary tool calling with screenshots as results:

```mermaid
sequenceDiagram
    participant App as Your code, in a sandboxed VM
    participant Model
    App->>Model: Task + computer use tool
    loop Until the model answers in text
        Model-->>App: tool_use blocks: screenshot, click, type
        App->>App: Run the actions in order, stop at the first failure
        App->>Model: One tool_result per tool_use, screenshots as images
    end
    Model-->>App: Final text answer
```

**DOM based.** Give the model the accessibility tree or a simplified DOM, and let it reference elements by role and label. Faster, cheaper, more reliable, and it is what you should prefer when the target is a normal web page.

> [!TIP]
> In Playwright this is `page.getByRole('button', { name: 'Submit' })`. Playwright's own docs list role locators first and recommend user facing attributes over CSS or XPath selectors, for the same reason: they match how users and assistive technology see the page, so they survive redesigns.

Good implementations combine them: DOM for structure and targeting, a screenshot when the DOM is uninformative.

One step of such an agent, with the reliability rules from the next section built in:

```mermaid
flowchart TD
    O["Observe: accessibility tree,<br/>plus a screenshot if the DOM is uninformative"] --> M["Model picks the next action"]
    M --> I{"Payment or irreversible<br/>financial action?"}
    I -->|Yes| H["Stop: a human does this step"]
    I -->|No| A["Execute the click or keystrokes"]
    A --> T["Save a screenshot to the trace"]
    T --> V{"Expected state change happened?"}
    V -->|No| S{"Step limit reached?"}
    S -->|No| O
    S -->|Yes| F["Finish and report"]
    V -->|Yes| L{"Task done or step limit reached?"}
    L -->|No| O
    L -->|Yes| F
```

## Reliability techniques

- **Prefer accessible selectors.** Role and accessible name survive redesigns far better than CSS classes or XPath.
- **Verify after every action.** Do not assume the click worked. Check for the expected state change before continuing.
- **Idempotency matters more here than anywhere.** A retried "submit order" is a duplicate order.
- **Record a trace of screenshots.** When it fails, you need to see what it saw. A GIF or a screenshot per step is worth the storage.
- **Set tight step limits.** Browser agents wander more than tool agents.
- **Handle the obvious interrupts**: cookie banners, session expiry, two factor prompts, rate limit pages.
- **Never let it handle payments or irreversible financial actions unattended.** This is a hard line, not a guideline.

> [!WARNING]
> Every page the agent reads is untrusted input, including text inside images. Anthropic's computer use docs warn that instructions on web pages or in images can override your prompt. A browser agent that is signed in, reads third party pages, and can submit forms has all three parts of the "lethal trifecta" (private data, untrusted content, a way to send data out), so keep it away from accounts and actions it does not strictly need.

## Credentials

The part that gets people in trouble.

- Use a dedicated account with the minimum permissions, never the owner's personal login.
- Store credentials in a secrets manager, never in the prompt and never in the repository.
- Prefer a human handing over the sign in interactively where the platform supports it, so the agent never holds the password.
- Check the target site's terms of service. Automated access is prohibited by many, and a client should know the risk before you build on it.
- Log every session.

> [!NOTE]
> Anthropic's computer use documentation gives a matching baseline: run in a dedicated virtual machine or container with minimal privileges, keep account login details away from the model, restrict internet access to an allowlist of domains, and have a person confirm anything with real world consequences, including accepting cookies or terms of service.

## Setting client expectations

Be direct in the proposal. Browser automation of a third party site:

- can break at any time without warning, when the site changes
- may violate that site's terms
- needs a maintenance retainer, not a fixed price build

Price it accordingly, with the maintenance built in. A browser automation sold as a one off fixed price project is a liability you will be supporting for free.

## From the books

- **Building Applications with AI Agents** (Michael Albada, O'Reilly, 2025), Chapter 12 "Protecting Agentic Systems" and Chapter 13 "Human-Agent Collaboration": Browser agents are where both chapters bite hardest. Use the first for the credentials and injection risks above, the second for designing the hand over points (sign in, payment, confirmation) that this module treats as hard lines.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 6 "RAG and Agents": The failure modes section (planning failures, tool failures, efficiency failures) gives you vocabulary for why a browser run failed, which you will need when you explain a broken automation to a client.

## Exercise

1. Build a browser agent that logs into a site you control and extracts a report. Use accessible selectors.
2. Add verification after each step and a screenshot trace. Then change a class name on the page and confirm it still works.
3. Add idempotency to one action that has a side effect, and prove a retry does not duplicate it.
4. Write the paragraph you would put in a client proposal about the risks, in plain language, as if a non technical owner will read it.

## You are done when

- You reach for an API first, every time, and can explain why.
- Your browser agents verify state transitions rather than assuming them.
- You price browser automation with maintenance included.

## References

**Official docs**

- [Computer use tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool) - the screenshot and action loop, batch actions, and the security recommendations quoted above.
- [Locators](https://playwright.dev/docs/locators) - role, label, and text locators, the practical form of accessible selectors.
- [Best Practices](https://playwright.dev/docs/best-practices) - why user facing attributes beat CSS and XPath, from the test automation side.

**Articles and guides**

- [The lethal trifecta for AI agents: private data, untrusted content, and external communication](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/) - the risk model for a signed in browser agent.

**Papers**

- [Zhou et al., 2023, "WebArena: A Realistic Web Environment for Building Autonomous Agents"](https://arxiv.org/abs/2307.13854) - a benchmark of realistic web tasks; useful for calibrating how reliable browser agents really are.
- [Deng et al., 2023, "Mind2Web: Towards a Generalist Agent for the Web"](https://arxiv.org/abs/2306.06070) - a large dataset of real website tasks and an early look at DOM based web agents.
