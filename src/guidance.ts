import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const SAFE_ADMIN_WORKFLOW = `# Identity admin safe workflow

- Use only the exposed auth.* MCP tools; never access Identity-Service databases directly.
- For reads, page through list responses when cursor/nextCursor/hasMore-style metadata is present.
- For risky mutations, verify the target project/user first, provide a clear reason, and include an explicit idempotencyKey where the tool schema requires one.
- For approval decisions: call auth.listPendingApprovals, identify the exact approvalId and requested action, then call auth.decideApproval with approve or reject plus operatorUserId. auth.decideApproval decides an already-anchored Identity approval.
- Treat tool text content as human-readable and structuredContent as the client-friendly redacted JSON payload.`;

const PAGINATION_GUIDANCE = `# Pagination guidance

List tools keep the raw Identity result under structuredContent.result and may add structuredContent.client.list when a common list shape is detected.
Use itemCount, itemKey, pagination, and actionHints to decide whether to continue. Do not assume fields that are absent from the Identity response.`;

const TELEGRAM_GATEWAY_CONTRACT = `# Telegram gateway contract

- The gateway authenticates to /mcp with Authorization: Bearer <MCP_CLIENT_TOKEN>.
- Keep /healthz public for health checks and route all MCP traffic to /mcp.
- Show concise text content to operators, but prefer structuredContent for buttons, pagination state, approval summaries, and safe follow-up actions.
- Never forward secrets to chat clients; MCP responses redact common sensitive keys before text and structuredContent are returned.`;

const NO_DIRECT_DB_ACCESS = `# Identity boundary

This MCP server is an admin facade over @cesco_valle/identity-auth-sdk/admin. It must not call Identity-Service databases directly, and MCP tools must remain stateless.`;

function textResource(uri: URL, text: string) {
  return {
    contents: [
      {
        uri: uri.href,
        mimeType: "text/markdown",
        text,
      },
    ],
  };
}

function promptMessage(text: string) {
  return {
    messages: [
      {
        role: "user" as const,
        content: { type: "text" as const, text },
      },
    ],
  };
}

export function registerGuidance(server: McpServer): void {
  server.registerResource(
    "identity-admin-safe-workflow",
    "identity-admin://guidance/safe-admin-workflow",
    { title: "Identity admin safe workflow", mimeType: "text/markdown" },
    (uri) => textResource(uri, SAFE_ADMIN_WORKFLOW),
  );

  server.registerResource(
    "identity-admin-pagination",
    "identity-admin://guidance/pagination",
    { title: "Identity admin pagination guidance", mimeType: "text/markdown" },
    (uri) => textResource(uri, PAGINATION_GUIDANCE),
  );

  server.registerResource(
    "identity-admin-telegram-gateway",
    "identity-admin://guidance/telegram-gateway",
    { title: "Telegram gateway responsibilities", mimeType: "text/markdown" },
    (uri) => textResource(uri, TELEGRAM_GATEWAY_CONTRACT),
  );

  server.registerResource(
    "identity-admin-boundary",
    "identity-admin://guidance/no-direct-db-access",
    { title: "Identity admin boundary", mimeType: "text/markdown" },
    (uri) => textResource(uri, NO_DIRECT_DB_ACCESS),
  );

  server.registerPrompt(
    "identity-admin-safe-approval-decision",
    { description: "Guide an agent through listPendingApprovals -> decideApproval safely." },
    () => promptMessage(`${SAFE_ADMIN_WORKFLOW}\n\nFocus on the pending approval workflow and ask for missing operator intent before deciding.`),
  );

  server.registerPrompt(
    "identity-admin-conversational-client",
    { description: "Explain how Claude, Codex, or Telegram clients should consume redacted text plus structuredContent." },
    () => promptMessage(`${PAGINATION_GUIDANCE}\n\n${TELEGRAM_GATEWAY_CONTRACT}`),
  );
}
