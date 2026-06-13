# ADR-0002: Expose Identity Admin Operations as Discrete MCP Tools

## Status

Accepted

## Date

2026-06-13

## Context

The MCP server exposes administrative capabilities over Identity-Service. These tools can mutate users, roles, project access, sessions, bans, readmissions, and approvals. A broad or generic MCP tool would make the admin surface hard to reason about and would hide risk boundaries from agents.

Identity-Service already owns the canonical authorization, risk policy, approval state, audit trail, and idempotency behavior. The MCP server must expose an agent-friendly interface without becoming a second policy engine.

## Decision Drivers

- Keep tool behavior explicit and auditable.
- Make each operation discoverable by name and schema.
- Prevent generic privileged tunnels such as `runAdminAction`.
- Reuse the published Identity contracts and admin SDK.
- Preserve Identity-Service as the source of truth for risk, approval, authorization, and audit.

## Decision

Expose a discrete `auth.*` MCP tool family:

- `auth.createUser`
- `auth.assignProjectRole`
- `auth.revokeProjectAccess`
- `auth.revokeSession`
- `auth.banUser`
- `auth.unbanUser`
- `auth.readmitProjectMembership`
- `auth.listProjectUsers`
- `auth.getUserAccessStatus`
- `auth.listPendingApprovals`
- `auth.decideApproval`

The server must import schemas from `@cesco_valle/identity-contracts/admin` and call Identity-Service through `@cesco_valle/identity-auth-sdk/admin`.

Mutating admin operation tools require an explicit `idempotencyKey`, default `channel` from `MCP_DEFAULT_CHANNEL` when needed, and generate a `correlationId` for mutation envelopes supported by the SDK. `auth.decideApproval` follows the Identity approval-decision contract because the pending approval is already anchored by Identity-Service.

## Consequences

### Positive

- Agents see a clear tool catalog instead of one ambiguous admin gateway.
- Tool schemas stay aligned with the shared Identity package.
- Retry behavior remains safe through Identity-Service idempotency.
- Risk and approval decisions stay centralized in Identity-Service.

### Negative

- Adding an admin operation requires adding a new MCP tool and test.
- The tool catalog is more verbose than a generic command tool.

## Implementation Notes

- Do not add `runAdminAction`, raw HTTP proxy, SQL, Prisma, or database tools.
- Do not hand-write DTOs when a shared contract exists.
- Keep response redaction for common secret fields.
- Treat `pending_approval` as a normal business outcome, not as a transport error.

## Related Decisions

- ADR-0001 selects Cloudflare Workers and stateless MCP handling.
