import { describe, expect, it, vi } from "vitest";

const { mockCreateMcpHandler } = vi.hoisted(() => ({ mockCreateMcpHandler: vi.fn() }));

vi.mock("agents/mcp", () => ({
  createMcpHandler: mockCreateMcpHandler,
}));

vi.mock("@modelcontextprotocol/sdk/server/mcp.js", () => ({
  McpServer: class {
    tool(): void {
      /* no-op: tool registration is covered by auth-tools.test.ts */
    }
    registerResource(): void {
      /* no-op: guidance registration is covered by typecheck */
    }
    registerPrompt(): void {
      /* no-op: guidance registration is covered by typecheck */
    }
  },
}));

import worker from "../src/index.js";

const VALID_ENV = {
  MCP_CLIENT_TOKEN: "0123456789abcdef",
  IDENTITY_BASE_URL: "https://identity.example.com",
  IDENTITY_ADMIN_TOKEN: "identity-token",
  MCP_DEFAULT_CHANNEL: "mcp",
};

const ctx = {} as ExecutionContext;

function request(path: string, init?: RequestInit): Request {
  return new Request(`https://mcp.example.com${path}`, init);
}

describe("worker.fetch routing", () => {
  it("serves a public health check", async () => {
    const response = await worker.fetch(request("/healthz"), VALID_ENV, ctx);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      service: "identity-admin-mcp-server",
    });
  });

  it("returns 404 for unknown paths", async () => {
    const response = await worker.fetch(request("/unknown"), VALID_ENV, ctx);

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "not_found" });
  });

  it("returns 500 with field details when the environment is invalid", async () => {
    const response = await worker.fetch(request("/mcp"), { MCP_DEFAULT_CHANNEL: "mcp" }, ctx);

    expect(response.status).toBe(500);
    const body = JSON.parse(await response.text()) as { error: string; details: string[] };
    expect(body.error).toBe("configuration_error");
    expect(body.details).toContain("MCP_CLIENT_TOKEN");
    expect(body.details).toContain("IDENTITY_BASE_URL");
    expect(body.details).toContain("IDENTITY_ADMIN_TOKEN");
  });

  it("rejects /mcp without a bearer token", async () => {
    const response = await worker.fetch(request("/mcp"), VALID_ENV, ctx);

    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain("Bearer");
    await expect(response.json()).resolves.toMatchObject({ error: "unauthorized" });
  });

  it("rejects /mcp with a wrong bearer token", async () => {
    const response = await worker.fetch(
      request("/mcp", { headers: { authorization: "Bearer wrong-token" } }),
      VALID_ENV,
      ctx,
    );

    expect(response.status).toBe(401);
  });

  it("delegates to the MCP handler on a valid authorized request", async () => {
    const handlerResponse = new Response("mcp-ok");
    const handler = vi.fn(() => handlerResponse);
    mockCreateMcpHandler.mockReturnValueOnce(handler);

    const incoming = request("/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${VALID_ENV.MCP_CLIENT_TOKEN}` },
    });
    const response = await worker.fetch(incoming, VALID_ENV, ctx);

    expect(mockCreateMcpHandler).toHaveBeenCalledWith(expect.anything(), { route: "/mcp" });
    expect(handler).toHaveBeenCalledWith(incoming, expect.objectContaining({ MCP_CLIENT_TOKEN: VALID_ENV.MCP_CLIENT_TOKEN }), ctx);
    expect(response).toBe(handlerResponse);
  });
});
