# Reading List

Prefer primary sources. Model behaviour, pricing, and capabilities change fast, so a blog post from last year may be actively misleading.

## Read first, and keep returning to

- **Your provider's own documentation.** The concepts guides, not just the API reference. The official prompt engineering, tool calling, structured output, and prompt caching pages are the best material available and they are kept current.
- **Your provider's pricing page.** Check it monthly. Every cost number you quote should come from here, today.
- **Your provider's rate limit documentation.** Know your ceilings before you hit them.

## Papers worth the time

You can be an excellent AI engineer without reading any papers. These are the few with direct practical consequences.

- **Lost in the Middle: How Language Models Use Long Contexts** - why stuffing the context window does not work.
- **Retrieval Augmented Generation for Knowledge Intensive NLP Tasks** - the original RAG paper.
- **Chain of Thought Prompting Elicits Reasoning in Large Language Models** - the reasoning result.
- **Attention Is All You Need** - the transformer. Optional, and interesting.

## Security

- **OWASP Top 10 for LLM Applications** - the standard reference. Read it once properly, then use it as a checklist.
- **Current writing on indirect prompt injection and the lethal trifecta.** This area moves quickly, so search for recent material rather than relying on a bookmark.

## Specifications

- **The Model Context Protocol specification** and the official SDK docs.
- **JSON Schema**, specifically the validation keywords, since you will write a lot of schemas.

## How to keep current without drowning

The volume of AI content is enormous and most of it is noise. A sustainable approach:

- Follow the release notes and changelogs of the two providers you actually use. Everything else is secondary.
- Follow three or four engineers who build things and write about what broke, rather than commentators.
- Ignore benchmark discourse. Your eval set is the only benchmark that matters to your clients.
- When something new appears, wait a month. If it is still being used by people building real systems, look at it then.
- Budget two hours a week. Not more. The time is better spent building.

## Hands on practice

Nothing on this list matters more than shipping the projects. Reading about retrieval for a week teaches you less than building one bad RAG pipeline and fixing it.
