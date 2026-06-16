import { createMcpHandler } from "agents/mcp";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ZodError } from "zod";
import { isAuthorized, unauthorizedResponse } from "./auth.js";
import { parseEnv, type AppEnv } from "./env.js";
import { registerGuidance } from "./guidance.js";
import { createIdentityAdminClient } from "./identity-admin-client.js";
import { registerIdentityAdminTools } from "./tools/auth-tools.js";

function createServer(env: AppEnv): McpServer {
  const server = new McpServer({
    name: "identity-admin-mcp-server",
    version: "0.1.0",
  });

  registerIdentityAdminTools(server, createIdentityAdminClient(env), env);
  registerGuidance(server);
  return server;
}

function healthResponse(): Response {
  return Response.json({ ok: true, service: "identity-admin-mcp-server" });
}

function notFoundResponse(): Response {
  return Response.json({ error: "not_found" }, { status: 404 });
}

function configErrorResponse(error: unknown): Response {
  const details = error instanceof ZodError ? error.issues.map((issue) => issue.path.join(".")) : [];
  return Response.json(
    { error: "configuration_error", message: "Worker environment is not configured correctly.", details },
    { status: 500 },
  );
}

export default {
  async fetch(request: Request, rawEnv: unknown, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/healthz") {
      return healthResponse();
    }

    if (url.pathname !== "/mcp") {
      return notFoundResponse();
    }

    let env: AppEnv;
    try {
      env = parseEnv(rawEnv);
    } catch (error) {
      return configErrorResponse(error);
    }

    if (!(await isAuthorized(request, env.MCP_CLIENT_TOKEN))) {
      return unauthorizedResponse();
    }

    const server = createServer(env);
    return createMcpHandler(server, { route: "/mcp" })(request, env, ctx);
  },
} satisfies ExportedHandler;