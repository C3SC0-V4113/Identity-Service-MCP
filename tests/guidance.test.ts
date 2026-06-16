import { describe, expect, it } from "vitest";
import { registerGuidance } from "../src/guidance.js";

type ResourceRegistration = {
  name: string;
  uri: string;
  metadata: { title?: string; mimeType?: string };
  callback: (uri: URL) => { contents: Array<{ uri: string; mimeType: string; text: string }> };
};

type PromptRegistration = {
  name: string;
  config: { description?: string };
  callback: () => { messages: Array<{ role: string; content: { type: string; text: string } }> };
};

class FakeMcpServer {
  readonly resources: ResourceRegistration[] = [];
  readonly prompts: PromptRegistration[] = [];

  registerResource(
    name: string,
    uri: string,
    metadata: ResourceRegistration["metadata"],
    callback: ResourceRegistration["callback"],
  ): void {
    this.resources.push({ name, uri, metadata, callback });
  }

  registerPrompt(name: string, config: PromptRegistration["config"], callback: PromptRegistration["callback"]): void {
    this.prompts.push({ name, config, callback });
  }
}

describe("registerGuidance", () => {
  it("registers the four guidance resources with URI, title, mime type, and text content", () => {
    const server = new FakeMcpServer();

    registerGuidance(server as never);

    expect(server.resources).toHaveLength(4);
    expect(server.resources.map(({ name, uri, metadata }) => ({ name, uri, metadata }))).toEqual([
      {
        name: "identity-admin-safe-workflow",
        uri: "identity-admin://guidance/safe-admin-workflow",
        metadata: { title: "Identity admin safe workflow", mimeType: "text/markdown" },
      },
      {
        name: "identity-admin-pagination",
        uri: "identity-admin://guidance/pagination",
        metadata: { title: "Identity admin pagination guidance", mimeType: "text/markdown" },
      },
      {
        name: "identity-admin-telegram-gateway",
        uri: "identity-admin://guidance/telegram-gateway",
        metadata: { title: "Telegram gateway responsibilities", mimeType: "text/markdown" },
      },
      {
        name: "identity-admin-boundary",
        uri: "identity-admin://guidance/no-direct-db-access",
        metadata: { title: "Identity admin boundary", mimeType: "text/markdown" },
      },
    ]);

    for (const resource of server.resources) {
      const response = resource.callback(new URL(resource.uri));

      expect(response.contents).toHaveLength(1);
      expect(response.contents[0]).toMatchObject({
        uri: resource.uri,
        mimeType: "text/markdown",
      });
      expect(response.contents[0]?.text).toContain("# ");
    }
  });

  it("registers the two guidance prompts with descriptions and user text messages", () => {
    const server = new FakeMcpServer();

    registerGuidance(server as never);

    expect(server.prompts).toHaveLength(2);
    expect(server.prompts.map(({ name, config }) => ({ name, config }))).toEqual([
      {
        name: "identity-admin-safe-approval-decision",
        config: { description: "Guide an agent through listPendingApprovals -> decideApproval safely." },
      },
      {
        name: "identity-admin-conversational-client",
        config: {
          description: "Explain how Claude, Codex, or Telegram clients should consume redacted text plus structuredContent.",
        },
      },
    ]);

    const messages = server.prompts.map((prompt) => prompt.callback().messages);

    expect(messages[0]).toHaveLength(1);
    expect(messages[0]?.[0]?.role).toBe("user");
    expect(messages[0]?.[0]?.content.type).toBe("text");
    expect(messages[0]?.[0]?.content.text).toContain("Focus on the pending approval workflow");

    expect(messages[1]).toHaveLength(1);
    expect(messages[1]?.[0]?.role).toBe("user");
    expect(messages[1]?.[0]?.content.type).toBe("text");
    expect(messages[1]?.[0]?.content.text).toContain("Telegram gateway contract");
  });
});
