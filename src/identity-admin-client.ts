import { ApiError, createAdminClient } from "@cesco_valle/identity-auth-sdk/admin";
import type { AppEnv } from "./env.js";

export type IdentityAdminClient = ReturnType<typeof createAdminClient>;

export function createIdentityAdminClient(env: AppEnv): IdentityAdminClient {
  return createAdminClient({
    baseUrl: env.IDENTITY_BASE_URL,
    token: env.IDENTITY_ADMIN_TOKEN,
    fetch: (input, init) => globalThis.fetch(input, init),
  });
}

export function normalizeIdentityError(error: unknown): { status: number; code: string; message: string } {
  if (error instanceof ApiError) {
    return {
      status: error.status ?? 502,
      code: "identity_api_error",
      message: error.message,
    };
  }

  if (error instanceof Error) {
    return { status: 500, code: "identity_admin_mcp_error", message: error.message };
  }

  return { status: 500, code: "identity_admin_mcp_error", message: "Unknown error" };
}
