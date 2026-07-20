import "dotenv/config";
import { z } from "zod";

const booleanFromString = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  OPENAI_API_KEY: z.string().min(1, "OPENAI_API_KEY is required"),
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET must contain at least 32 characters"),
  TRUST_PROXY: booleanFromString,
  ALLOW_JOB_URL_FETCHING: booleanFromString,
  JOB_FETCH_ALLOWED_HOSTS: z.string().optional().default(""),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
  throw new Error(`Invalid environment configuration: ${names}`);
}

export const env = {
  ...parsed.data,
  JOB_FETCH_ALLOWED_HOSTS: parsed.data.JOB_FETCH_ALLOWED_HOSTS
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean),
};

export const isProduction = env.NODE_ENV === "production";
