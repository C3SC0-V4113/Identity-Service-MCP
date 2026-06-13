import { z } from "zod";

export const envSchema = z.object({
  MCP_CLIENT_TOKEN: z.string().min(16, "MCP_CLIENT_TOKEN must be at least 16 characters"),
  IDENTITY_BASE_URL: z.string().url(),
  IDENTITY_ADMIN_TOKEN: z.string().min(1),
  MCP_DEFAULT_CHANNEL: z.string().min(1).default("mcp"),
});

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(env: unknown): AppEnv {
  return envSchema.parse(env);
}
