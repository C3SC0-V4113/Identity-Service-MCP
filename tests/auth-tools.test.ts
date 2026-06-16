import { ApiError } from "@cesco_valle/identity-auth-sdk/admin";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, it } from "vitest";
import type { AppEnv } from "../src/env.js";
import type { IdentityAdminClient } from "../src/identity-admin-client.js";
import { registerIdentityAdminTools } from "../src/tools/auth-tools.js";

type ToolHandler = (input: unknown) => Promise<{ content: Array<{ type: "text"; text: string }>; structuredContent?: Record<string, unknown> }>;
type ToolResponse = { content: Array<{ type: "text"; text: string }>; structuredContent?: Record<string, unknown> };
type MethodOverride = (...args: unknown[]) => unknown;

const ADMIN_METHODS = [
  "listProjectUsers",
  "getUserAccessStatus",
  "listPendingApprovals",
  "createUser",
  "banUser",
  "unbanUser",
  "assignProjectRole",
  "revokeProjectAccess",
  "readmitMembership",
  "revokeSession",
  "decideApproval",
] as const;

function parseToolText(response: ToolResponse | undefined): unknown {
  return JSON.parse(response?.content[0]?.text ?? "null");
}

/**
 * Builds a recording AdminClient: every method stores the arguments it received
 * and returns a default success payload, unless an override is provided.
 */
function createRecordingClient(overrides: Partial<Record<string, MethodOverride>> = {}): {
  client: IdentityAdminClient;
  calls: Record<string, unknown[]>;
} {
  const calls: Record<string, unknown[]> = {};
  const client: Record<string, MethodOverride> = {};

  for (const method of ADMIN_METHODS) {
    client[method] = (...args: unknown[]) => {
      calls[method] = args;
      const override = overrides[method];
      return override ? override(...args) : Promise.resolve({ ok: true, method });
    };
  }

  return { client: client as unknown as IdentityAdminClient, calls };
}

function createEnv(): AppEnv {
  return {
    MCP_CLIENT_TOKEN: "0123456789abcdef",
    IDENTITY_BASE_URL: "https://identity.example.com",
    IDENTITY_ADMIN_TOKEN: "identity-token",
    MCP_DEFAULT_CHANNEL: "mcp-default",
  };
}

function setup(overrides: Partial<Record<string, MethodOverride>> = {}): {
  tools: Record<string, ToolHandler>;
  calls: Record<string, unknown[]>;
  env: AppEnv;
  descriptions: Record<string, string>;
} {
  const tools: Record<string, ToolHandler> = {};
  const descriptions: Record<string, string> = {};
  const server = {
    tool(name: string, description: string, _schema: unknown, handler: ToolHandler): void {
      tools[name] = handler;
      descriptions[name] = description;
    },
  } as unknown as McpServer;

  const { client, calls } = createRecordingClient(overrides);
  const env = createEnv();
  registerIdentityAdminTools(server, client, env);

  return { tools, calls, env, descriptions };
}

describe("registerIdentityAdminTools", () => {
  it("registers the full auth.* tool catalog", () => {
    const { tools } = setup();
    expect(Object.keys(tools).sort()).toEqual(
      [
        "auth.assignProjectRole",
        "auth.banUser",
        "auth.createUser",
        "auth.decideApproval",
        "auth.getUserAccessStatus",
        "auth.listPendingApprovals",
        "auth.listProjectUsers",
        "auth.readmitProjectMembership",
        "auth.revokeProjectAccess",
        "auth.revokeSession",
        "auth.unbanUser",
      ].sort(),
    );
  });

  describe("mutation envelope shaping", () => {
    it("defaults channel from env and generates a correlationId", async () => {
      const { tools, calls } = setup();

      const response = await tools["auth.assignProjectRole"]?.({
        targetProjectId: "project-1",
        reason: "access grant",
        idempotencyKey: "idem-1",
        payload: { userId: "user-1", roleCodes: ["admin"] },
      });

      expect(parseToolText(response)).toMatchObject({ ok: true, result: { ok: true } });
      const envelope = calls.assignProjectRole?.[0] as Record<string, unknown>;
      expect(envelope).toMatchObject({
        targetProjectId: "project-1",
        reason: "access grant",
        idempotencyKey: "idem-1",
        channel: "mcp-default",
        payload: { userId: "user-1", roleCodes: ["admin"] },
      });
      expect(envelope.correlationId).toEqual(expect.any(String));
    });

    it("honors an explicit channel over the env default", async () => {
      const { tools, calls } = setup();

      await tools["auth.banUser"]?.({
        targetProjectId: "project-1",
        reason: "abuse",
        idempotencyKey: "idem-2",
        channel: "ops-console",
        payload: { userId: "user-1" },
      });

      expect((calls.banUser?.[0] as Record<string, unknown>).channel).toBe("ops-console");
    });

    it("forwards optional ticketRef and operatorUserId when present", async () => {
      const { tools, calls } = setup();

      await tools["auth.unbanUser"]?.({
        targetProjectId: "project-1",
        reason: "appeal accepted",
        idempotencyKey: "idem-3",
        ticketRef: "TICKET-9",
        operatorUserId: "operator-7",
        payload: { userId: "user-1" },
      });

      expect(calls.unbanUser?.[0]).toMatchObject({
        ticketRef: "TICKET-9",
        operatorUserId: "operator-7",
      });
    });

    it("omits optional ticketRef and operatorUserId when absent", async () => {
      const { tools, calls } = setup();

      await tools["auth.revokeProjectAccess"]?.({
        targetProjectId: "project-1",
        reason: "offboarding",
        idempotencyKey: "idem-4",
        payload: { userId: "user-1" },
      });

      const envelope = calls.revokeProjectAccess?.[0] as Record<string, unknown>;
      expect(envelope).not.toHaveProperty("ticketRef");
      expect(envelope).not.toHaveProperty("operatorUserId");
    });
  });

  describe("payload normalization", () => {
    it("includes only provided optional fields for createUser", async () => {
      const { tools, calls } = setup();

      await tools["auth.createUser"]?.({
        targetProjectId: "project-1",
        reason: "new hire",
        idempotencyKey: "idem-5",
        payload: { email: "new@example.com", displayName: "New User", roleCodes: ["member"] },
      });

      expect((calls.createUser?.[0] as { payload: unknown }).payload).toEqual({
        email: "new@example.com",
        displayName: "New User",
        roleCodes: ["member"],
      });
    });

    it("reduces createUser payload to email when optionals are absent", async () => {
      const { tools, calls } = setup();

      await tools["auth.createUser"]?.({
        targetProjectId: "project-1",
        reason: "new hire",
        idempotencyKey: "idem-6",
        payload: { email: "minimal@example.com" },
      });

      expect((calls.createUser?.[0] as { payload: unknown }).payload).toEqual({
        email: "minimal@example.com",
      });
    });

    it("maps revokeSession by sessionId", async () => {
      const { tools, calls } = setup();

      await tools["auth.revokeSession"]?.({
        targetProjectId: "project-1",
        reason: "stolen device",
        idempotencyKey: "idem-7",
        payload: { sessionId: "session-1" },
      });

      expect((calls.revokeSession?.[0] as { payload: unknown }).payload).toEqual({
        sessionId: "session-1",
      });
    });

    it("maps revokeSession by userId", async () => {
      const { tools, calls } = setup();

      await tools["auth.revokeSession"]?.({
        targetProjectId: "project-1",
        reason: "force logout",
        idempotencyKey: "idem-8",
        payload: { userId: "user-1" },
      });

      expect((calls.revokeSession?.[0] as { payload: unknown }).payload).toEqual({
        userId: "user-1",
      });
    });

    it("returns an error response when revokeSession lacks an identifier", async () => {
      const { tools, calls } = setup();

      const response = await tools["auth.revokeSession"]?.({
        targetProjectId: "project-1",
        reason: "ambiguous",
        idempotencyKey: "idem-9",
        payload: {},
      });

      expect(parseToolText(response)).toMatchObject({ ok: false });
      expect(calls.revokeSession).toBeUndefined();
    });

    it("includes roleCodes for readmitMembership only when provided", async () => {
      const withRoles = setup();
      await withRoles.tools["auth.readmitProjectMembership"]?.({
        targetProjectId: "project-1",
        reason: "rehire",
        idempotencyKey: "idem-10",
        payload: { userId: "user-1", roleCodes: ["member"] },
      });
      expect((withRoles.calls.readmitMembership?.[0] as { payload: unknown }).payload).toEqual({
        userId: "user-1",
        roleCodes: ["member"],
      });

      const withoutRoles = setup();
      await withoutRoles.tools["auth.readmitProjectMembership"]?.({
        targetProjectId: "project-1",
        reason: "rehire",
        idempotencyKey: "idem-11",
        payload: { userId: "user-1" },
      });
      expect((withoutRoles.calls.readmitMembership?.[0] as { payload: unknown }).payload).toEqual({
        userId: "user-1",
      });
    });
  });

  describe("read tools", () => {
    it("describes pagination and safe approval decisions for conversational agents", () => {
      const { descriptions } = setup();

      expect(descriptions["auth.listProjectUsers"]).toContain("pagination");
      expect(descriptions["auth.listPendingApprovals"]).toContain("auth.decideApproval");
      expect(descriptions["auth.decideApproval"]).toContain("auth.listPendingApprovals");
    });

    it("forwards the query for listProjectUsers", async () => {
      const { tools, calls } = setup();

      await tools["auth.listProjectUsers"]?.({ targetProjectId: "project-1", limit: 25 });

      expect(calls.listProjectUsers?.[0]).toEqual({ targetProjectId: "project-1", limit: 25 });
    });

    it("splits userId and query for getUserAccessStatus", async () => {
      const { tools, calls } = setup();

      await tools["auth.getUserAccessStatus"]?.({ userId: "user-1", targetProjectId: "project-1" });

      expect(calls.getUserAccessStatus).toEqual([["user-1", { targetProjectId: "project-1" }]][0]);
    });

    it("forwards the query for listPendingApprovals", async () => {
      const { tools, calls } = setup();

      await tools["auth.listPendingApprovals"]?.({ targetProjectId: "project-1", limit: 10 });

      expect(calls.listPendingApprovals?.[0]).toEqual({ targetProjectId: "project-1", limit: 10 });
    });

    it("adds structuredContent list metadata for pending approvals", async () => {
      const { tools } = setup({
        listPendingApprovals: () =>
          Promise.resolve({ approvals: [{ approvalId: "approval-1" }], nextCursor: "next", hasMore: true }),
      });

      const response = await tools["auth.listPendingApprovals"]?.({ targetProjectId: "project-1", limit: 10 });

      expect(response?.structuredContent).toMatchObject({
        ok: true,
        result: { approvals: [{ approvalId: "approval-1" }], nextCursor: "next", hasMore: true },
        client: {
          list: {
            kind: "list",
            itemKey: "approvals",
            itemCount: 1,
            pagination: { nextCursor: "next", hasMore: true },
          },
        },
      });
      expect(JSON.parse(response?.content[0]?.text ?? "null")).toEqual(response?.structuredContent);
    });
  });

  describe("decideApproval", () => {
    it("forwards approvalId and a decision body without decisionReason", async () => {
      const { tools, calls } = setup();

      await tools["auth.decideApproval"]?.({
        approvalId: "approval-1",
        decision: "approve",
        operatorUserId: "operator-1",
      });

      expect(calls.decideApproval).toEqual([
        "approval-1",
        { decision: "approve", operatorUserId: "operator-1" },
      ]);
    });

    it("includes decisionReason when provided", async () => {
      const { tools, calls } = setup();

      await tools["auth.decideApproval"]?.({
        approvalId: "approval-2",
        decision: "reject",
        operatorUserId: "operator-2",
        decisionReason: "policy violation",
      });

      expect(calls.decideApproval?.[1]).toEqual({
        decision: "reject",
        operatorUserId: "operator-2",
        decisionReason: "policy violation",
      });
    });
  });

  describe("error handling", () => {
    it("normalizes ApiError from Identity-Service", async () => {
      const { tools } = setup({
        banUser: () => {
          throw new ApiError(409, "conflict", "User already banned", { detail: "x" });
        },
      });

      const response = await tools["auth.banUser"]?.({
        targetProjectId: "project-1",
        reason: "abuse",
        idempotencyKey: "idem-12",
        payload: { userId: "user-1" },
      });

      expect(parseToolText(response)).toEqual({
        ok: false,
        error: { status: 409, code: "identity_api_error", message: "User already banned" },
      });
    });

    it("normalizes unexpected errors to a generic MCP error", async () => {
      const { tools } = setup({
        createUser: () => {
          throw new Error("boom");
        },
      });

      const response = await tools["auth.createUser"]?.({
        targetProjectId: "project-1",
        reason: "new hire",
        idempotencyKey: "idem-13",
        payload: { email: "x@example.com" },
      });

      expect(parseToolText(response)).toEqual({
        ok: false,
        error: { status: 500, code: "identity_admin_mcp_error", message: "boom" },
      });
    });
  });

  describe("secret redaction", () => {
    it("redacts sensitive fields in a successful result", async () => {
      const { tools } = setup({
        createUser: () =>
          Promise.resolve({
            userId: "user-1",
            password: "super-secret",
            nested: { token: "abc", displayName: "ok" },
          }),
      });

      const response = await tools["auth.createUser"]?.({
        targetProjectId: "project-1",
        reason: "new hire",
        idempotencyKey: "idem-14",
        payload: { email: "x@example.com" },
      });

      const expected = {
        ok: true,
        result: {
          userId: "user-1",
          password: "[REDACTED]",
          nested: { token: "[REDACTED]", displayName: "ok" },
        },
      };
      expect(parseToolText(response)).toEqual(expected);
      expect(response?.structuredContent).toEqual(expected);
    });
  });
});
