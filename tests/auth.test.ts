import { describe, expect, it } from "vitest";
import { isAuthorized } from "../src/auth.js";

function requestWithAuthorization(value?: string): Request {
  return new Request("https://mcp.example.com/mcp", {
    headers: value ? { authorization: value } : {},
  });
}

describe("isAuthorized", () => {
  it("accepts a matching bearer token", async () => {
    await expect(isAuthorized(requestWithAuthorization("Bearer expected-token"), "expected-token")).resolves.toBe(
      true,
    );
  });

  it("rejects missing and invalid tokens", async () => {
    await expect(isAuthorized(requestWithAuthorization(), "expected-token")).resolves.toBe(false);
    await expect(isAuthorized(requestWithAuthorization("Bearer wrong-token"), "expected-token")).resolves.toBe(
      false,
    );
    await expect(isAuthorized(requestWithAuthorization("Basic expected-token"), "expected-token")).resolves.toBe(
      false,
    );
  });
});