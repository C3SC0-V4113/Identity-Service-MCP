import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/env.js";

describe("parseEnv", () => {
  it("defaults MCP_DEFAULT_CHANNEL", () => {
    const env = parseEnv({
      MCP_CLIENT_TOKEN: "0123456789abcdef",
      IDENTITY_BASE_URL: "https://identity.example.com",
      IDENTITY_ADMIN_TOKEN: "identity-token",
    });

    expect(env.MCP_DEFAULT_CHANNEL).toBe("mcp");
  });

  it("rejects invalid base URLs", () => {
    expect(() =>
      parseEnv({
        MCP_CLIENT_TOKEN: "0123456789abcdef",
        IDENTITY_BASE_URL: "not-a-url",
        IDENTITY_ADMIN_TOKEN: "identity-token",
      }),
    ).toThrow();
  });
});
