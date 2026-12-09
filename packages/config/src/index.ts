import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  DATABASE_URL: z.string().min(1).default("file:./data/copypulse.db"),
  BINANCE_BASE_URL: z.string().url().default("https://www.binance.com"),
  COLLECTOR_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(1000),
  COLLECTOR_MAX_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(3),
  COLLECTOR_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  COLLECTOR_MAX_RETRY: z.coerce.number().int().min(0).max(8).default(3),
});

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): AppEnv {
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (value !== undefined) cleaned[key] = value;
  }
  return envSchema.parse(cleaned);
}

export function parseDotEnv(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator <= 0) continue;
    const key = trimmed.slice(0, separator).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

export async function loadProjectEnv(cwd: string): Promise<Record<string, string>> {
  try {
    const text = await readFile(resolve(cwd, ".env"), "utf8");
    return parseDotEnv(text);
  } catch (error) {
    if (isNotFound(error)) return {};
    throw error;
  }
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "ENOENT"
  );
}
