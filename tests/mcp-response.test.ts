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

  it("recurses into nested objects and arrays", () => {
    const response = mcpJsonResponse({
      users: [
        { id: "1", secret: "x" },
        { id: "2", token: "y" },
      ],
      meta: { nested: { password: "z" } },
    });

    expect(parse(response)).toEqual({
      users: [
        { id: "1", secret: "[REDACTED]" },
        { id: "2", token: "[REDACTED]" },
      ],
      meta: { nested: { password: "[REDACTED]" } },
    });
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
