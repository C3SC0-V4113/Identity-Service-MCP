# ADR-0003: Use Project-Local Agent Instructions and ADR Skill Lock

## Status

Accepted

## Date

2026-06-13

## Context

This repository is small, but it exposes administrative tools. Future work will likely be performed by agents that need durable local context about architecture, security boundaries, and documentation expectations.

Relying on chat history or global memory alone is not enough. The repository needs local agent instructions and a reproducible skill lock so future agents know how to maintain ADRs and avoid unsafe implementation shortcuts.

## Decision Drivers

- Keep architectural context close to the code.
- Make future agent work safer and more consistent.
- Preserve traceability for significant decisions.
- Avoid depending only on global skills or prior conversation state.

## Decision

Add and version:

- `AGENTS.md` with repository-specific rules;
- project-local `architecture-decision-records` skill under `.agents/skills/`;
- `skills-lock.json` pinning the skill source and hash.

The ADR skill is used when creating, updating, superseding, or reviewing architectural decisions. `AGENTS.md` defines the MCP server's hard boundaries: no direct Identity database access, no OAuth in v1, no committed secrets, explicit idempotency for admin operation mutations, and SDK-only Identity integration.

## Consequences

### Positive

- Future agents can recover repository rules without asking the user again.
- ADR creation follows a consistent local process.
- The skill lock makes the installed skill auditable and reproducible.

### Negative

- The repo carries additional agent-support files.
- Skill updates require deliberate lock changes.

## Implementation Notes

- Keep generated technical artifacts in English unless explicitly requested otherwise.
- Update ADRs when changing framework, deployment model, tool shape, auth model, or Identity integration boundary.
- Do not use local agent instructions to override Identity-Service's canonical authorization and audit ownership.

## Related Decisions

- ADR-0001 selects the runtime/deployment architecture.
- ADR-0002 fixes the MCP tool boundary.
