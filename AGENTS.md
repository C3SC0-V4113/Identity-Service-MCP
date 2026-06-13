# AGENTS.md

## Project nature

This repository contains a TypeScript Cloudflare Worker remote MCP server for Identity-Service admin operations.

## Rules for agents

- Own only files in this repository.
- Do not call Identity-Service databases directly; use `@cesco_valle/identity-auth-sdk/admin` only.
- Keep MCP tools stateless.
- Keep `/healthz` public and `/mcp` protected by bearer token `MCP_CLIENT_TOKEN`.
- Require explicit `idempotencyKey` in admin operation mutation schemas. `auth.decideApproval` follows the Identity contract and decides an already-anchored approval.
- Generate and propagate `correlationId` for admin operation mutation envelopes supported by the Identity SDK.
- Default mutation `channel` to `MCP_DEFAULT_CHANNEL` when omitted.
- Do not add OAuth v1.
- Do not commit secrets or `.dev.vars`.

## Validation

Run before handoff when feasible:

```bash
pnpm typecheck
pnpm test
pnpm build
```
