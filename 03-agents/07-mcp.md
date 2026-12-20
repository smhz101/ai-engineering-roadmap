# 07. MCP, the Model Context Protocol

MCP is an open protocol that standardises how applications expose tools, data, and prompts to AI models. Think of it as a common plug: write one server, and any MCP capable client can use it.

## Why it matters commercially

Before MCP, every integration was bespoke: your agent needed custom code for each system it touched, and that code was not reusable across clients. With MCP, you build one server for a system, such as a client's CRM or inventory, and it works with any compliant client.

For an agency this is a real business asset. A well built MCP server for a vertical, such as WooCommerce operations or a property management system, is a reusable product rather than a one off integration.

## The pieces

An MCP server exposes three kinds of capability:

- **Tools**: functions the model can call, with JSON Schema parameters. Same mental model as tool calling, standardised.
- **Resources**: data the client can read, identified by URI. Documents, records, files.
- **Prompts**: reusable prompt templates the user can invoke, typically surfaced as slash commands.

Transports:

- **stdio**: the server runs as a local subprocess. Used for local tools and desktop clients.
- **HTTP with Server Sent Events, or streamable HTTP**: the server is a network service. Used for remote and hosted servers.

For client work that needs authentication and multi user access, you want an HTTP server with proper auth. For developer tooling on one machine, stdio is simpler.

How the pieces fit: the host application creates one MCP client per server, and each server exposes its tools, resources, and prompts over one transport.

```mermaid
flowchart LR
    subgraph Host["MCP host: desktop app, IDE, or your agent"]
        LLM["Model and conversation"]
        C1["MCP client 1"]
        C2["MCP client 2"]
        LLM --- C1
        LLM --- C2
    end
    subgraph Local["Local server, a subprocess"]
        S1["woo-ops server:<br/>tools, resources, prompts"]
    end
    subgraph Remote["Remote server, a network service"]
        S2["CRM server:<br/>tools, resources, prompts"]
    end
    C1 <-->|stdio| S1
    C2 <-->|"Streamable HTTP + auth"| S2
```

A tool call under the current revision of the spec (2026-07-28) runs like this:

```mermaid
sequenceDiagram
    participant H as Host and model
    participant C as MCP client
    participant S as MCP server
    C->>S: server/discover (optional)
    S-->>C: Supported versions and capabilities
    C->>S: tools/list
    S-->>C: Tool names, descriptions, input schemas
    C-->>H: Tools added to the model's tool list
    H->>C: Model asks for get_order
    C->>S: tools/call get_order with orderNumber
    S-->>C: content: text holding the JSON result
    C-->>H: Tool result appended to the conversation
```

> [!IMPORTANT]
> Two protocol revisions matter most when you read older material. The 2025-03-26 revision replaced the original HTTP+SSE transport with Streamable HTTP. The 2026-07-28 revision made MCP stateless: every request carries its protocol version and capabilities, and the `initialize` handshake of earlier revisions is gone (`server/discover` is optional). Check which revisions the clients you target speak, and expect older tutorials to show the handshake.

## A minimal server, TypeScript

```ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({ name: "woo-ops", version: "1.0.0" });

server.tool(
  "get_order",
  "Look up a WooCommerce order by its order number. Returns status, items, totals, and shipping.",
  { orderNumber: z.string().describe("Order number, digits only, e.g. 10432") },
  async ({ orderNumber }) => {
    const order = await woo.getOrder(orderNumber);
    if (!order) {
      return { content: [{ type: "text", text: JSON.stringify({ error: "Order not found" }) }] };
    }
    return {
      content: [{
        type: "text",
        text: JSON.stringify({
          number: order.number,
          status: order.status,
          total: order.total,
          currency: order.currency,
          items: order.line_items.map((li) => ({ name: li.name, qty: li.quantity })),
          shipping_status: order.shipping_status ?? null,
        }),
      }],
    };
  },
);

server.resource(
  "returns-policy",
  "policy://returns",
  async () => ({
    contents: [{ uri: "policy://returns", mimeType: "text/markdown", text: await loadPolicy("returns") }],
  }),
);

const transport = new StdioServerTransport();
await server.connect(transport);
```

> [!NOTE]
> This example uses the v1 TypeScript SDK (`@modelcontextprotocol/sdk` and `server.tool`). The SDK's main branch is now v2, with separate `@modelcontextprotocol/server` and `@modelcontextprotocol/client` packages and `server.registerTool`, and a migration guide from v1. Pin whichever you choose, and match the code to the README of that exact version.

> [!WARNING]
> With the stdio transport, standard output is the protocol channel. A stray `console.log` inside `woo.getOrder` or a library that prints a banner writes non JSON-RPC text into it and breaks the client connection. Send all logging to standard error (`console.error`) or a file.

## Design rules for MCP servers

Mostly the same as for tools, with additions:

- **Tool descriptions are the API documentation and the prompt.** Write them for a reader who has no other context.
- **Return structured JSON as text content.** Keep it compact.
- **Project your fields.** Returning a full WooCommerce order object is hundreds of fields and thousands of tokens. Return the ten that matter.
- **Keep the tool count focused.** A server with 60 tools degrades model accuracy. Split into several servers by domain.
- **Errors as data, with a hint**, never as thrown exceptions.
- **Paginate and cap.** Every list tool needs a limit and a total.
- **Do not put secrets in tool descriptions or resource URIs.**

## Security, which is the part to take seriously

MCP servers are a new and genuine attack surface. The threats are real and documented:

**Prompt injection via tool results.** A server that returns user generated content, such as a support ticket body or a web page, is returning attacker controllable text into the model's context. Label it as untrusted data and never let it influence authorisation.

**Over broad permissions.** A server given a full admin API key hands the model the ability to do anything that key can do. Give it the narrowest credential that works. Read only unless writes are required.

**Confused deputy.** The server acts with its own credentials on behalf of a user who may not be authorised for that action. The server must authorise per request against the calling user's identity, not just authenticate itself to the backend.

**Tool shadowing and name collisions.** When multiple servers are connected, a malicious or careless server can define a tool with a name that collides with a trusted one. Namespace your tools and, as a client, pin which server provides which tool.

**Supply chain.** An MCP server is code you are running. Installing a random community server is equivalent to installing an unreviewed dependency with access to your data. Review before you run, and for client systems, build your own.

> [!WARNING]
> The spec itself says that descriptions of tool behaviour, such as annotations, should be treated as untrusted unless they come from a trusted server, and that hosts must get the user's explicit consent before invoking any tool. A tool description goes straight into the model's context, so a malicious server can inject instructions through it before any of its tools is ever called.

Practical checklist for any server you ship:

- Narrowest possible backend credential
- Per request authorisation against the calling user
- Audit log of every tool invocation with arguments and caller
- Rate limits per caller
- Explicit allowlist of destructive operations, each requiring confirmation
- No secrets in descriptions, URIs, or error messages
- Pinned dependencies

## As a client

Most AI development tools and several desktop clients can connect to MCP servers. Practically, this means you can give an AI coding assistant direct access to a client's staging database, their issue tracker, or their CMS, and work against real data.

Be deliberate about which servers are connected during which work, and never connect a production write capable server to an exploratory session.

## From the books

- **Building Applications with AI Agents** (Michael Albada, O'Reilly, 2025), Chapter 4 "Tool Use": The chapter on how agents use tools. Everything in it applies to MCP tools, because MCP changes how tools are delivered to the model, not how the model chooses between them.
- **Building Applications with AI Agents** (Michael Albada, O'Reilly, 2025), Chapter 12 "Protecting Agentic Systems": The book's security chapter. Read it next to the security section above, since an MCP server is one of the main ways an agent gains new permissions.

## Exercise

1. Build an MCP server with three read tools against a real system you already work with, such as WooCommerce, a Laravel app, or your own site.
2. Connect it to an MCP capable client and use it for real work for a day. Note every place the tool descriptions were ambiguous.
3. Add one write tool, gated behind explicit confirmation, with an audit log entry per call.
4. Write the security checklist above as a test or a review document for the server.
5. Add a resource exposing a policy document and a prompt template for a common task.

## You are done when

- You have a working MCP server you actually use.
- You can explain the confused deputy problem and show how your server prevents it.
- You can see MCP servers for a vertical as a productisable asset rather than a one off integration.

## Further reading

- The Model Context Protocol specification and the official SDK documentation.
- Search for current MCP security guidance, since this area is moving quickly.

## References

**Specifications**

- [Specification](https://modelcontextprotocol.io/specification/latest) - the current revision: hosts, clients, servers, server and client features, and the security principles every implementor must follow.
- [Security Best Practices](https://modelcontextprotocol.io/specification/2026-07-28/basic/security_best_practices) - the spec's attack catalogue: the OAuth proxy form of the confused deputy problem, token passthrough, SSRF, local server compromise, scope minimisation.

**Official docs**

- [Architecture overview](https://modelcontextprotocol.io/docs/learn/architecture) - one client per server, the data and transport layers, and a worked JSON-RPC example of `tools/list` and `tools/call`.
- [modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) - the official TypeScript SDK; check its README for v1 and v2 package names.

**Articles and papers**

- [The lethal trifecta for AI agents: private data, untrusted content, and external communication](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/) - why mixing MCP servers that read private data, read untrusted content, and can send data out is dangerous.
- [Greshake et al., 2023, "Not what you've signed up for: Compromising Real-World LLM-Integrated Applications with Indirect Prompt Injection"](https://arxiv.org/abs/2302.12173) - the attack class behind prompt injection via tool results.
