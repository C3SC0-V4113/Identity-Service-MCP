import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type {
  AdminClient,
  AssignProjectRolePayload,
  CreateUserPayload,
  MutationEnvelope,
  ReadmitMembershipPayload,
  RevokeSessionPayload,
  UserTargetPayload,
} from "@cesco_valle/identity-auth-sdk/admin";
import {
  adminApprovalIdParamsSchema,
  adminGetUserAccessQuerySchema,
  adminListPendingApprovalsQuerySchema,
  adminListProjectUsersQuerySchema,
  assignProjectRoleOperationSchema,
  banUserOperationSchema,
  unbanUserOperationSchema,
  createUserOperationSchema,
  decideApprovalSchema,
  readmitMembershipOperationSchema,
  revokeProjectAccessOperationSchema,
  revokeSessionOperationSchema,
} from "@cesco_valle/identity-contracts/admin";
import type { z } from "zod";
import type { AppEnv } from "../env.js";
import type { IdentityAdminClient } from "../identity-admin-client.js";
import { normalizeIdentityError } from "../identity-admin-client.js";
import { mcpErrorResponse, mcpJsonResponse } from "./mcp-response.js";

const getUserAccessStatusToolSchema = adminGetUserAccessQuerySchema.extend({
  userId: revokeProjectAccessOperationSchema.shape.payload.shape.userId,
});
const decideApprovalToolSchema = decideApprovalSchema.extend({
  approvalId: adminApprovalIdParamsSchema.shape.approvalId,
});

type CreateUserInput = z.infer<typeof createUserOperationSchema>;
type UserTargetInput = z.infer<typeof revokeProjectAccessOperationSchema>;
type AssignProjectRoleInput = z.infer<typeof assignProjectRoleOperationSchema>;
type ReadmitMembershipInput = z.infer<typeof readmitMembershipOperationSchema>;
type RevokeSessionInput = z.infer<typeof revokeSessionOperationSchema>;
type ListProjectUsersInput = z.infer<typeof adminListProjectUsersQuerySchema>;
type GetUserAccessStatusInput = z.infer<typeof getUserAccessStatusToolSchema>;
type ListPendingApprovalsInput = z.infer<typeof adminListPendingApprovalsQuerySchema>;
type DecideApprovalInput = z.infer<typeof decideApprovalToolSchema>;

type BaseEnvelopeInput<TPayload> = {
  targetProjectId: string;
  reason: string;
  channel: string;
  idempotencyKey: string;
  ticketRef?: string | undefined;
  operatorUserId?: string | undefined;
  payload: TPayload;
};

type ToolResult = ReturnType<typeof mcpJsonResponse>;

type InvokeOptions = {
  listToolName?: string;
  actionHints?: string[];
};

function toCreateUserPayload(payload: CreateUserInput["payload"]): CreateUserPayload {
  const result: CreateUserPayload = { email: payload.email };
  if (payload.displayName !== undefined) {
    result.displayName = payload.displayName;
  }
  if (payload.password !== undefined) {
    result.password = payload.password;
  }
  if (payload.roleCodes !== undefined) {
    result.roleCodes = payload.roleCodes;
  }
  return result;
}

function toReadmitMembershipPayload(payload: ReadmitMembershipInput["payload"]): ReadmitMembershipPayload {
  const result: ReadmitMembershipPayload = { userId: payload.userId };
  if (payload.roleCodes !== undefined) {
    result.roleCodes = payload.roleCodes;
  }
  return result;
}

function toRevokeSessionPayload(payload: RevokeSessionInput["payload"]): RevokeSessionPayload {
  if (payload.sessionId !== undefined) {
    return { sessionId: payload.sessionId };
  }
  if (payload.userId !== undefined) {
    return { userId: payload.userId };
  }
  throw new Error("Provide exactly one of sessionId or userId.");
}

function toMutationEnvelope<TPayload>(
  input: BaseEnvelopeInput<TPayload>,
  env: AppEnv,
): MutationEnvelope<TPayload> {
  const envelope: MutationEnvelope<TPayload> = {
    targetProjectId: input.targetProjectId,
    reason: input.reason,
    channel: input.channel || env.MCP_DEFAULT_CHANNEL,
    idempotencyKey: input.idempotencyKey,
    correlationId: crypto.randomUUID(),
    payload: input.payload,
  };

  if (input.ticketRef !== undefined) {
    envelope.ticketRef = input.ticketRef;
  }
  if (input.operatorUserId !== undefined) {
    envelope.operatorUserId = input.operatorUserId;
  }

  return envelope;
}

async function invoke(operation: () => Promise<unknown>, options: InvokeOptions = {}): Promise<ToolResult> {
  try {
    const result = await operation();
    return mcpJsonResponse({ ok: true, result }, options);
  } catch (error) {
    return mcpErrorResponse(normalizeIdentityError(error));
  }
}

export function registerIdentityAdminTools(
  server: McpServer,
  client: IdentityAdminClient,
  env: AppEnv,
): void {
  const operations: AdminClient = client;

  server.tool(
    "auth.createUser",
    "Create a user in Identity-Service through the admin SDK. Requires an explicit idempotencyKey, reason, and safe channel metadata. Do not include secrets in the user-facing summary.",
    createUserOperationSchema.shape,
    async (input: CreateUserInput) =>
      invoke(() =>
        operations.createUser(
          toMutationEnvelope<CreateUserPayload>(
            { ...input, channel: input.channel || env.MCP_DEFAULT_CHANNEL, payload: toCreateUserPayload(input.payload) },
            env,
          ),
        ),
      ),
  );

  server.tool(
    "auth.assignProjectRole",
    "Assign project roles to a user. Requires an explicit idempotencyKey and a clear reason/ticket reference when available. Verify the user and project before mutation.",
    assignProjectRoleOperationSchema.shape,
    async (input: AssignProjectRoleInput) =>
      invoke(() =>
        operations.assignProjectRole(
          toMutationEnvelope<AssignProjectRolePayload>(
            { ...input, channel: input.channel || env.MCP_DEFAULT_CHANNEL },
            env,
          ),
        ),
      ),
  );

  server.tool(
    "auth.revokeProjectAccess",
    "Revoke a user's project access. Requires an explicit idempotencyKey and a clear reason. Prefer checking auth.getUserAccessStatus first when the current state is unclear.",
    revokeProjectAccessOperationSchema.shape,
    async (input: UserTargetInput) =>
      invoke(() =>
        operations.revokeProjectAccess(
          toMutationEnvelope<UserTargetPayload>(
            { ...input, channel: input.channel || env.MCP_DEFAULT_CHANNEL },
            env,
          ),
        ),
      ),
  );

  server.tool(
    "auth.revokeSession",
    "Revoke an Identity-Service session by sessionId or userId. Requires an explicit idempotencyKey. Use the narrowest target available and explain the operational reason.",
    revokeSessionOperationSchema.shape,
    async (input: RevokeSessionInput) =>
      invoke(() =>
        operations.revokeSession(
          toMutationEnvelope<RevokeSessionPayload>(
            { ...input, channel: input.channel || env.MCP_DEFAULT_CHANNEL, payload: toRevokeSessionPayload(input.payload) },
            env,
          ),
        ),
      ),
  );

  server.tool(
    "auth.banUser",
    "Ban a user. Requires an explicit idempotencyKey and a policy-backed reason. Confirm the target user before calling.",
    banUserOperationSchema.shape,
    async (input: UserTargetInput) =>
      invoke(() =>
        operations.banUser(
          toMutationEnvelope<UserTargetPayload>(
            { ...input, channel: input.channel || env.MCP_DEFAULT_CHANNEL },
            env,
          ),
        ),
      ),
  );

  server.tool(
    "auth.unbanUser",
    "Unban a user. Requires an explicit idempotencyKey and a policy-backed reason. Confirm the target user before calling.",
    unbanUserOperationSchema.shape,
    async (input: UserTargetInput) =>
      invoke(() =>
        operations.unbanUser(
          toMutationEnvelope<UserTargetPayload>(
            { ...input, channel: input.channel || env.MCP_DEFAULT_CHANNEL },
            env,
          ),
        ),
      ),
  );

  server.tool(
    "auth.readmitProjectMembership",
    "Readmit a revoked project membership. Requires an explicit idempotencyKey and a clear reason. Confirm intended roleCodes before mutation.",
    readmitMembershipOperationSchema.shape,
    async (input: ReadmitMembershipInput) =>
      invoke(() =>
        operations.readmitMembership(
          toMutationEnvelope<ReadmitMembershipPayload>(
            { ...input, channel: input.channel || env.MCP_DEFAULT_CHANNEL, payload: toReadmitMembershipPayload(input.payload) },
            env,
          ),
        ),
      ),
  );

  server.tool(
    "auth.listProjectUsers",
    "List Identity-Service users for a project. Use limit/cursor-style pagination fields when provided by the Identity response; continue listing until the requested user or page boundary is found.",
    adminListProjectUsersQuerySchema.shape,
    async (query: ListProjectUsersInput) =>
      invoke(() => operations.listProjectUsers(query), {
        listToolName: "auth.listProjectUsers",
        actionHints: ["Use auth.getUserAccessStatus for a specific user when the list result is not enough."],
      }),
  );

  server.tool(
    "auth.getUserAccessStatus",
    "Get a user's access status for a project. Use before risky mutations when the current state is unclear.",
    getUserAccessStatusToolSchema.shape,
    async ({ userId, targetProjectId }: GetUserAccessStatusInput) =>
      invoke(() => operations.getUserAccessStatus(userId, { targetProjectId })),
  );

  server.tool(
    "auth.listPendingApprovals",
    "List pending approvals for safe review. Page through results when the response includes cursor/nextCursor/hasMore metadata, inspect the exact approvalId and requested action, then call auth.decideApproval only with an explicit approve/reject decision.",
    adminListPendingApprovalsQuerySchema.shape,
    async (query: ListPendingApprovalsInput) =>
      invoke(() => operations.listPendingApprovals(query), {
        listToolName: "auth.listPendingApprovals",
        actionHints: ["After selecting one approvalId from the listed items, call auth.decideApproval with approve or reject."],
      }),
  );

  server.tool(
    "auth.decideApproval",
    "Approve or reject a pending approval that was already anchored by Identity-Service. Use auth.listPendingApprovals first, verify the approvalId and business reason, then provide operatorUserId and optional decisionReason. Do not create a new idempotency envelope for this Identity-contract decision.",
    decideApprovalToolSchema.shape,
    async ({ approvalId, decision, operatorUserId, decisionReason }: DecideApprovalInput) => {
      const body = { decision, operatorUserId, ...(decisionReason === undefined ? {} : { decisionReason }) };
      return invoke(() => operations.decideApproval(approvalId, body));
    },
  );
}

