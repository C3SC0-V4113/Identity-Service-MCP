import { describe, expect, it } from "vitest";
import { mcpErrorResponse, mcpJsonResponse } from "../src/tools/mcp-response.js";

function parse(response: { content: Array<{ type: "text"; text: string }> }): unknown {
  return JSON.parse(response.content[0]?.text ?? "null");
}

describe("mcpJsonResponse", () => {
  it("returns a single text content block with pretty JSON", () => {
    const response = mcpJsonResponse({ ok: true });

    expect(response.content).toHaveLength(1);
    expect(response.content[0]?.type).toBe("text");
    expect(response.content[0]?.text).toBe('{\n  "ok": true\n}');
    expect(response.structuredContent).toEqual({ ok: true });
  });

  it("redacts case-insensitive sensitive keys", () => {
    const response = mcpJsonResponse({
      Token: "a",
      PASSWORD: "b",
      authorization: "c",
      credential: "d",
    });

    expect(parse(response)).toEqual({
      Token: "[REDACTED]",
      PASSWORD: "[REDACTED]",
      authorization: "[REDACTED]",
      credential: "[REDACTED]",
    });
  });

  it("redacts apiKey, api_key and api-key variants", () => {
    const response = mcpJsonResponse({ apiKey: "1", api_key: "2", "api-key": "3" });

    expect(parse(response)).toEqual({
      apiKey: "[REDACTED]",
      api_key: "[REDACTED]",
      "api-key": "[REDACTED]",
    });
  });

  it("returns redacted structuredContent alongside text", () => {
    const response = mcpJsonResponse({ ok: true, result: { token: "abc", name: "Ada" } });

    expect(response.structuredContent).toEqual({
      ok: true,
      result: { token: "[REDACTED]", name: "Ada" },
    });
    expect(parse(response)).toEqual(response.structuredContent);
  });

  it("recurses into nested objects and arrays", () => {
    const response = mcpJsonResponse({
      users: [
        { id: "1", secret: "x" },
        { id: "2", token: "y" },
      ],
      meta: { nested: { password: "z" } },
    });

    expect(parse(response)).toMatchObject({
      users: [
        { id: "1", secret: "[REDACTED]" },
        { id: "2", token: "[REDACTED]" },
      ],
      meta: { nested: { password: "[REDACTED]" } },
    });
  });

  it("adds defensive list metadata for common list shapes", () => {
    const response = mcpJsonResponse(
      { ok: true, result: { users: [{ id: "1" }, { id: "2" }], nextCursor: "next-1", hasMore: true } },
      { listToolName: "auth.listProjectUsers", actionHints: ["Check access status when needed."] },
    );

    expect(response.structuredContent.client).toEqual({
      list: {
        kind: "list",
        itemKey: "users",
        itemCount: 2,
        pagination: { nextCursor: "next-1", hasMore: true },
        actionHints: [
          "Check access status when needed.",
          "To continue pagination, call auth.listProjectUsers again with the returned cursor/nextCursor when the Identity response provides one.",
        ],
      },
    });
  });

  it("wraps array values so structuredContent remains an object", () => {
    const response = mcpJsonResponse([{ id: "1", token: "secret" }]);

    expect(response.structuredContent).toEqual({
      result: [{ id: "1", token: "[REDACTED]" }],
      client: {
        list: {
          kind: "list",
          itemKey: "result",
          itemCount: 1,
        },
      },
    });
    expect(parse(response)).toEqual(response.structuredContent);
  });

  it("wraps primitive values so structuredContent remains an object", () => {
    const response = mcpJsonResponse("ok");

    expect(response.structuredContent).toEqual({ result: "ok" });
    expect(parse(response)).toEqual({ result: "ok" });
  });

  it("leaves non-sensitive values untouched", () => {
    const response = mcpJsonResponse({ id: "1", displayName: "Ada", count: 3, active: true });

    expect(parse(response)).toEqual({ id: "1", displayName: "Ada", count: 3, active: true });
  });
});

describe("mcpErrorResponse", () => {
  it("wraps the error under ok:false and redacts it", () => {
    const response = mcpErrorResponse({ message: "denied", token: "leak" });

    expect(parse(response)).toEqual({
      ok: false,
      error: { message: "denied", token: "[REDACTED]" },
    });
  });
});
