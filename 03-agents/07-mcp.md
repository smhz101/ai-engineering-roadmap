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

```mermaid
flowchart LR
    subgraph client["MCP client, the AI application"]
        M[Model]
    end
    subgraph server["Your MCP server"]
        T1["Tools<br/>functions with JSON Schema"]
        R1["Resources<br/>documents and records by URI"]
        P1["Prompts<br/>reusable templates"]
        AUTH["Per request authorisation<br/>against the calling user"]
        LOG[(Audit log)]
    end
    M <-->|stdio or HTTP| T1
    M <--> R1
    M <--> P1
    T1 --> AUTH
    AUTH --> BK["Backend: CRM, store, database<br/>narrowest credential"]
    T1 --> LOG
```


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
