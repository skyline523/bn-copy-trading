import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { ADAPTER_PHASE } from "@copypulse/binance-copy";
import { loadProjectEnv, parseEnv, type AppEnv } from "@copypulse/config";
import { tradersFileSchema, type TradersFile } from "@copypulse/contracts";
import { ZodError } from "zod";

const placeholderId = /replace_with/i;

export interface CliIo {
  log: (line: string) => void;
  error: (line: string) => void;
  env: NodeJS.ProcessEnv;
  cwd: string;
  loadEnvFile: boolean;
  now: () => Date;
}

export async function runCli(argv: string[], partial: Partial<CliIo> = {}): Promise<number> {
  const io: CliIo = {
    log: partial.log ?? ((line) => console.log(line)),
    error: partial.error ?? ((line) => console.error(line)),
    env: partial.env ?? process.env,
    cwd: partial.cwd ?? process.cwd(),
    loadEnvFile: partial.loadEnvFile ?? true,
    now: partial.now ?? (() => new Date()),
  };

  let command = "dev";
  let configArg: string | undefined;
  let json = false;
  let overrides: Record<string, string> = {};

  try {
    const parsed = parseArgs({
      args: argv,
      options: {
        config: { type: "string" },
        "log-level": { type: "string" },
        "poll-interval": { type: "string" },
        "max-concurrency": { type: "string" },
        once: { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        help: { type: "boolean", default: false },
      },
      allowPositionals: true,
      strict: true,
    });
    if (parsed.values.help) {
      io.log(helpText());
      return 0;
    }
    if (parsed.positionals.length > 1) {
      io.error(`Unexpected argument: ${parsed.positionals[1]}`);
      io.error(helpText());
      return 1;
    }
    const positional = parsed.positionals[0] ?? (parsed.values.once ? "once" : "dev");
    if (positional !== "check" && positional !== "dev" && positional !== "once") {
      io.error(`Unknown command: ${positional}`);
      io.error(helpText());
      return 1;
    }
    command = positional === "dev" && parsed.values.once ? "once" : positional;
    configArg = parsed.values.config;
    json = parsed.values.json === true;
    overrides = {
      ...(parsed.values["log-level"] ? { LOG_LEVEL: parsed.values["log-level"] } : {}),
      ...(parsed.values["poll-interval"]
        ? { COLLECTOR_POLL_INTERVAL_MS: parsed.values["poll-interval"] }
        : {}),
      ...(parsed.values["max-concurrency"]
        ? { COLLECTOR_MAX_CONCURRENCY: parsed.values["max-concurrency"] }
        : {}),
    };
  } catch (error) {
    io.error(formatError(error));
    io.error(helpText());
    return 1;
  }

  const fileEnv = io.loadEnvFile ? await loadProjectEnv(io.cwd) : {};
  let env: AppEnv;
  try {
    env = parseEnv({ ...fileEnv, ...io.env, ...overrides });
  } catch (error) {
    io.error(formatError(error));
    return 1;
  }

  const configPath = resolve(io.cwd, configArg ?? "traders.json");
  let traders: TradersFile;
  try {
    const raw = await readFile(configPath, "utf8");
    traders = tradersFileSchema.parse(JSON.parse(raw) as unknown);
  } catch (error) {
    io.error(
      error instanceof Error && "code" in error && error.code === "ENOENT"
        ? `Cannot read trader config: ${configPath}`
        : formatError(error),
    );
    return 1;
  }

  if (traders.traders.some((trader) => placeholderId.test(trader.portfolioId))) {
    io.error("portfolioId still contains REPLACE_WITH. Use a public Portfolio ID in traders.json.");
    return 1;
  }

  const enabled = traders.traders.filter((trader) => trader.enabled).length;
  const perTraderInterval = traders.traders.some((trader) => trader.pollIntervalMs !== undefined);
  const summary = {
    command,
    traders: traders.traders.length,
    enabled,
    pollIntervalMs: env.COLLECTOR_POLL_INTERVAL_MS,
    maxConcurrency: env.COLLECTOR_MAX_CONCURRENCY,
    timeoutMs: env.COLLECTOR_REQUEST_TIMEOUT_MS,
    adapter: ADAPTER_PHASE,
    network: "not-called",
    polling: command === "check" ? "not-started" : "not-implemented",
    perTraderIntervalApplied: false,
    aggressivePoll: env.COLLECTOR_POLL_INTERVAL_MS < 1000,
    configPath,
  };

  if (json) {
    io.log(JSON.stringify(summary));
    return 0;
  }

  io.log(
    stamp(
      io.now(),
      "INFO",
      `command=${summary.command} traders=${summary.traders} enabled=${summary.enabled} poll=${summary.pollIntervalMs} concurrency=${summary.maxConcurrency} adapter=${summary.adapter} network=${summary.network}`,
    ),
  );
  if (summary.aggressivePoll) {
    io.log(
      stamp(
        io.now(),
        "WARN",
        "poll interval is below 1000ms. Confirm the public endpoint limit before keeping it.",
      ),
    );
  }
  if (perTraderInterval) {
    io.log(
      stamp(
        io.now(),
        "INFO",
        "per-trader pollIntervalMs is stored and will be applied by the P0-3 scheduler.",
      ),
    );
  }
  if (command !== "check") {
    io.log(
      stamp(
        io.now(),
        "INFO",
        "polling loop is task P0-3 and is not implemented. No Binance request was sent.",
      ),
    );
  }
  return 0;
}

function stamp(now: Date, level: string, message: string): string {
  const hours = String(now.getUTCHours()).padStart(2, "0");
  const minutes = String(now.getUTCMinutes()).padStart(2, "0");
  const seconds = String(now.getUTCSeconds()).padStart(2, "0");
  const millis = String(now.getUTCMilliseconds()).padStart(3, "0");
  return `[${hours}:${minutes}:${seconds}.${millis}Z] [${level}] ${message}`;
}

function formatError(error: unknown): string {
  if (error instanceof ZodError) {
    return error.issues
      .map((issue) => `${issue.path.join(".") || "value"}: ${issue.message}`)
      .join("\n");
  }
  if (error instanceof SyntaxError) return `Invalid JSON: ${error.message}`;
  if (error instanceof Error) return error.message;
  return "Unknown error";
}

function helpText(): string {
  return `Usage: copypulse-collector <check|dev|once> [options]

Options:
  --config <path>         Trader file. Default: ./traders.json
  --log-level <level>     fatal|error|warn|info|debug|trace
  --poll-interval <ms>    Desired poll interval. Default: 1000
  --max-concurrency <n>   Bounded trader concurrency, 1-10. Default: 3
  --once                  Validate config and exit. Polling is not implemented yet.
  --json                  Print one JSON summary
  --help                  Show this help
`;
}
