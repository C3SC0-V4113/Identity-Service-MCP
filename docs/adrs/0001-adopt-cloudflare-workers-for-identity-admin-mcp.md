# ADR-0001: Adopt Cloudflare Workers for Identity Admin MCP

## Status

Accepted

## Date

2026-06-13

## Context

We need a production-ready MCP server that exposes Identity-Service admin operations to MCP clients without granting direct database access. The server must be small, stateless at the tool level, easy to deploy, and secured for administrative use.

## Decision Drivers

- Run close to MCP clients with low operational overhead.
- Protect the MCP endpoint with bearer authentication.
- Avoid direct Identity-Service database access.
- Use the Identity admin SDK as the only integration boundary.
- Keep tools stateless and require idempotency for mutations.

## Considered Options

### Cloudflare Workers with Agents SDK `createMcpHandler`

- Pros: native Worker deployment, stateless MCP support without Durable Objects, Streamable HTTP support, simple operations.
- Cons: no built-in persistent MCP session state.

### Cloudflare Workers with `McpAgent`

- Pros: built-in per-session Durable Object state and richer Agent features.
- Cons: unnecessary state and configuration for this stateless admin toolset.

### Node.js server on a container platform

- Pros: familiar runtime and flexible hosting.
- Cons: higher operational surface, more infrastructure to secure and maintain.

## Decision

Use Cloudflare Workers with the Agents SDK `createMcpHandler` and `McpServer` for a stateless remote MCP server.

## Rationale

The toolset does not need server-side session memory. Cloudflare's current MCP guidance identifies `createMcpHandler()` as the simplest fit for stateless MCP tools, while `McpAgent` is better when session state or Durable Objects are required. This keeps the admin surface smaller and easier to audit.

## Consequences

### Positive

- Minimal infrastructure and deployment complexity.
- No Durable Object state to manage or migrate.
- Clear security boundary: bearer-protected `/mcp`, public `/healthz`, SDK-only Identity-Service calls.
- Explicit idempotency and correlation metadata for administrative mutations.

### Negative

- No persistent MCP session state.
- If future tools need elicitation or resumable state, the server may need to migrate to `McpAgent`.

## Implementation Notes

- Validate Worker environment with Zod.
- Generate a new `McpServer` per request to avoid cross-client leakage with modern MCP SDK versions.
- Require `idempotencyKey` for all mutating tool schemas.
- Generate `correlationId` for admin operation mutation envelopes supported by the Identity SDK.
- Redact common secret fields in MCP responses.