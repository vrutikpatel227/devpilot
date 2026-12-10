import dotenv from "dotenv";
import path from "node:path";
import { z } from "zod";

dotenv.config();

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4100),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  DEVPILOT_JWT_SECRET: z.string().min(1).default("devpilot-local-dev-secret-change-me"),
  DEVPILOT_MCP_API_KEY: z.string().optional().default(""),
  DEVPILOT_WORKSPACE_ROOT: z
    .string()
    .default(path.resolve(process.cwd(), "workspace-sandbox")),
  DATABASE_PROVIDER: z.enum(["supabase", "neon"]).default("neon"),
  DATABASE_URL: z.string().optional().default(""),
  DEVBRIDGE_MCP_URL: z.string().optional().default("http://localhost:4200/mcp"),
  DEVBRIDGE_MCP_TOKEN: z.string().optional().default(""),
  AI_PROVIDER: z.enum(["openai", "anthropic", "gemini"]).default("openai"),
  AI_MODEL: z.string().default("gpt-4o"),
  AI_API_KEY: z.string().optional().default(""),
  GITHUB_TOKEN: z.string().optional().default(""),
  GITHUB_DEFAULT_OWNER: z.string().optional().default(""),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export const env: AppEnv = EnvSchema.parse(process.env);
