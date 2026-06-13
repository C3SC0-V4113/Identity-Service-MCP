import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, it } from "vitest";
import type { AppEnv } from "../src/env.js";
import type { IdentityAdminClient } from "../src/identity-admin-client.js";
import { registerIdentityAdminTools } from "../src/tools/auth-tools.js";

type ToolHandler = (input: unknown) => Promise<{ content: Array<{ type: "text"; text: string }> }>;

type RecordedEnvelope = {
  targetProjectId: string;
  reason: string;
  idempotencyKey: string;
  channel: string;
  correlationId: string;
  payload: Record<string, unknown>;
};

function parseToolText(response: { content: Array<{ type: "text"; text: string }> }): unknown {
  return JSON.parse(response.content[0]?.text ?? "null");
}

describe("registerIdentityAdminTools", () => {
  it("maps mutating tools to SDK envelopes with default channel and correlationId", async () => {
    const tools: Record<string, ToolHandler> = {};
    const server = {
      tool(name: string, _description: string, _schema: unknown, handler: ToolHandler): void {
        tools[name] = handler;
      },
    } as unknown as McpServer;

    let recorded: RecordedEnvelope | undefined;
    const client = {
      assignProjectRole(envelope: RecordedEnvelope) {
        recorded = envelope;
        return Promise.resolve({ assigned: true });
      },
      createUser() {
        return Promise.resolve({});
      },
      revokeProjectAccess() {
        return Promise.resolve({});
      },
      revokeSession() {
        return Promise.resolve({});
      },
      banUser() {
        return Promise.resolve({});
      },
      unbanUser() {
        return Promise.resolve({});
      },
      readmitMembership() {
        return Promise.resolve({});
      },
      decideApproval() {
        return Promise.resolve({});
      },
      listProjectUsers() {
        return Promise.resolve([]);
      },
      getUserAccessStatus() {
        return Promise.resolve({});
      },
      listPendingApprovals() {
        return Promise.resolve([]);
      },
    } as unknown as IdentityAdminClient;

    const env: AppEnv = {
      MCP_CLIENT_TOKEN: "0123456789abcdef",
      IDENTITY_BASE_URL: "https://identity.example.com",
      IDENTITY_ADMIN_TOKEN: "identity-token",
      MCP_DEFAULT_CHANNEL: "mcp-default",
    };

    registerIdentityAdminTools(server, client, env);

    const handler = tools["auth.assignProjectRole"];
    expect(handler).toBeDefined();

    const response = await handler?.({
      targetProjectId: "project-1",
      reason: "access grant",
      idempotencyKey: "idem-1",
      payload: { userId: "user-1", roleCodes: ["admin"] },
    });

    expect(parseToolText(response!)).toMatchObject({ ok: true, result: { assigned: true } });
    expect(recorded).toMatchObject({
      targetProjectId: "project-1",
      reason: "access grant",
      idempotencyKey: "idem-1",
      channel: "mcp-default",
      payload: { userId: "user-1", roleCodes: ["admin"] },
    });
    expect(recorded?.correlationId).toEqual(expect.any(String));
  });
});
