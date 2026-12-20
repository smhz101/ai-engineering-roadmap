# n8n templates

`ai-classify-and-branch.json` is the reference workflow: webhook in, AI classification with a structured output parser, branch by category, with retry and an error path.

Import it, then change:

1. The credentials on the chat model node.
2. The categories in the output parser schema and in the Switch node.
3. The classification prompt.
4. The actions on each branch.

## The two things people get wrong

**Session IDs.** If you add a memory node, set its session key to a per user, per conversation value. Leaving it on a default means every user shares one conversation. Test with two simultaneous users before shipping. Every time.

**Error paths.** Set `Retry On Fail` on every node that calls an external service, and add an Error Trigger workflow so failures notify someone instead of disappearing.

## Version control

Export your workflow JSON to git. A nightly export job is enough. Without it you have no history and no rollback.
