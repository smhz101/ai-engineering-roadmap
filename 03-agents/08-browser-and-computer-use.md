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

**DOM based.** Give the model the accessibility tree or a simplified DOM, and let it reference elements by role and label. Faster, cheaper, more reliable, and it is what you should prefer when the target is a normal web page.

Good implementations combine them: DOM for structure and targeting, a screenshot when the DOM is uninformative.

## Reliability techniques

- **Prefer accessible selectors.** Role and accessible name survive redesigns far better than CSS classes or XPath.
- **Verify after every action.** Do not assume the click worked. Check for the expected state change before continuing.
- **Idempotency matters more here than anywhere.** A retried "submit order" is a duplicate order.
- **Record a trace of screenshots.** When it fails, you need to see what it saw. A GIF or a screenshot per step is worth the storage.
- **Set tight step limits.** Browser agents wander more than tool agents.
- **Handle the obvious interrupts**: cookie banners, session expiry, two factor prompts, rate limit pages.
- **Never let it handle payments or irreversible financial actions unattended.** This is a hard line, not a guideline.

## Credentials

The part that gets people in trouble.

- Use a dedicated account with the minimum permissions, never the owner's personal login.
- Store credentials in a secrets manager, never in the prompt and never in the repository.
- Prefer a human handing over the sign in interactively where the platform supports it, so the agent never holds the password.
- Check the target site's terms of service. Automated access is prohibited by many, and a client should know the risk before you build on it.
- Log every session.

## Setting client expectations

Be direct in the proposal. Browser automation of a third party site:

- can break at any time without warning, when the site changes
- may violate that site's terms
- needs a maintenance retainer, not a fixed price build

Price it accordingly, with the maintenance built in. A browser automation sold as a one off fixed price project is a liability you will be supporting for free.

## Exercise

1. Build a browser agent that logs into a site you control and extracts a report. Use accessible selectors.
2. Add verification after each step and a screenshot trace. Then change a class name on the page and confirm it still works.
3. Add idempotency to one action that has a side effect, and prove a retry does not duplicate it.
4. Write the paragraph you would put in a client proposal about the risks, in plain language, as if a non technical owner will read it.

## You are done when

- You reach for an API first, every time, and can explain why.
- Your browser agents verify state transitions rather than assuming them.
- You price browser automation with maintenance included.
