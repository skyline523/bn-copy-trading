import { mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { ADAPTER_PHASE, parseOrderHistory, requestOrderHistory } from "@copypulse/binance-copy";
import { loadProjectEnv, parseEnv, type AppEnv } from "@copypulse/config";
import { tradersFileSchema, type TradersFile } from "@copypulse/contracts";
import { createStore, migrate, openDatabase } from "@copypulse/database";
import { clockSkewMs, observedLagMs } from "@copypulse/domain/metrics";
import { ZodError } from "zod";
import { formatEventLine, formatMetricLine, formatMonitorLine } from "./format";
import { runScheduler, type PollOutcome, type ScheduledTrader } from "./scheduler";

const placeholderId = /replace_with/i;

export interface CliIo {
  log: (line: string) => void;
  error: (line: string) => void;
  env: NodeJS.ProcessEnv;
  cwd: string;
  loadEnvFile: boolean;
  now: () => Date;
  bindSignals?: boolean;
  pollTrader?: (trader: ScheduledTrader, pageNumber: number) => Promise<PollOutcome>;
}

export async function runCli(argv: string[], partial: Partial<CliIo> = {}): Promise<number> {
  const io: CliIo = {
    log: partial.log ?? ((line) => console.log(line)),
    error: partial.error ?? ((line) => console.error(line)),
    env: partial.env ?? process.env,
    cwd: partial.cwd ?? process.cwd(),
    loadEnvFile: partial.loadEnvFile ?? true,
    now: partial.now ?? (() => new Date()),
    bindSignals: partial.bindSignals ?? true,
    ...(partial.pollTrader ? { pollTrader: partial.pollTrader } : {}),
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
    network: command === "check" ? "not-called" : "pending",
    polling: command === "check" ? "not-started" : command,
    perTraderIntervalApplied: false,
    aggressivePoll: env.COLLECTOR_POLL_INTERVAL_MS < 1000,
    configPath,
  };

  if (json && command === "check") {
    io.log(JSON.stringify(summary));
    return 0;
  }

  if (!json) {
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
          "per-trader pollIntervalMs overrides the shared poll interval for that trader.",
        ),
      );
    }
  }
  if (command === "check") return 0;

  const stop = { value: false };
  const onStop = () => {
    stop.value = true;
  };
  if (io.bindSignals) {
    process.on("SIGINT", onStop);
    process.on("SIGTERM", onStop);
  }
  let closeLive: (() => void) | undefined;
  try {
    const scheduled = traders.traders
      .filter((trader) => trader.enabled)
      .map((trader) => ({
        id: trader.portfolioId,
        portfolioId: trader.portfolioId,
        nickname: trader.nickname,
        enabled: true,
        pollIntervalMs: trader.pollIntervalMs ?? env.COLLECTOR_POLL_INTERVAL_MS,
      }));
    const live = io.pollTrader ? undefined : await livePoller(io, env, traders.traders);
    closeLive = live?.close;
    const pollTrader = io.pollTrader ?? live?.poll;
    if (!pollTrader) throw new Error("Collector has no poller.");
    const result = await runScheduler({
      traders: scheduled,
      maxConcurrency: env.COLLECTOR_MAX_CONCURRENCY,
      maxRetry: env.COLLECTOR_MAX_RETRY,
      once: command === "once",
      now: () => io.now().getTime(),
      sleep: (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms)),
      random: Math.random,
      shouldStop: () => stop.value,
      pollTrader: async (trader, pageNumber) => {
        const outcome = await pollTrader(trader, pageNumber);
        for (const line of outcome.lines) io.log(line);
        return outcome;
      },
    });
    const summaryLine = {
      ...summary,
      network: io.pollTrader ? "mocked" : "requested",
      polling: command,
      polls: result.polls,
    };
    io.log(
      json
        ? JSON.stringify(summaryLine)
        : formatMonitorLine(io.now(), "INFO", `polls=${result.polls}`),
    );
    return 0;
  } catch (error) {
    io.error(formatError(error));
    return 1;
  } finally {
    closeLive?.();
    if (io.bindSignals) {
      process.off("SIGINT", onStop);
      process.off("SIGTERM", onStop);
    }
  }
}

async function livePoller(
  io: CliIo,
  env: AppEnv,
  configured: TradersFile["traders"],
): Promise<{
  poll: (trader: ScheduledTrader, pageNumber: number) => Promise<PollOutcome>;
  close: () => void;
}> {
  const databasePath = resolve(io.cwd, env.DATABASE_URL.replace(/^file:/, ""));
  mkdirSync(dirname(databasePath), { recursive: true });
  const database = openDatabase(databasePath);
  migrate(database);
  const store = createStore(database);
  const owner = `collector-${process.pid}`;
  if (!store.acquireLock(owner, io.now().getTime())) {
    database.close();
    throw new Error("Another collector already holds the lock.");
  }
  try {
    const ids = new Map<string, string>();
    let clockSkewLogged = false;
    for (const trader of configured) {
      const row = store.upsertTrader({
        portfolioId: trader.portfolioId,
        nickname: trader.nickname,
        enabled: trader.enabled,
        pollIntervalMs: trader.pollIntervalMs ?? env.COLLECTOR_POLL_INTERVAL_MS,
        now: io.now().getTime(),
      });
      ids.set(trader.portfolioId, row.id);
    }
    const poll = async (trader: ScheduledTrader, pageNumber: number): Promise<PollOutcome> => {
      const started = io.now().getTime();
      const response = await requestOrderHistory({
        baseUrl: env.BINANCE_BASE_URL,
        portfolioId: trader.portfolioId,
        pageNumber,
        pageSize: 20,
        timeoutMs: env.COLLECTOR_REQUEST_TIMEOUT_MS,
        now: () => io.now().getTime(),
      });
      const received = io.now().getTime();
      const traderId = ids.get(trader.portfolioId) ?? trader.id;
      if (!response.ok) {
        return {
          ok: false,
          retryAfterMs: response.retryAfterMs,
          durationMs: response.durationMs ?? received - started,
          processingMs: 0,
          records: 0,
          newEvents: 0,
          statusCode: response.statusCode,
          latestExchangeTime: null,
          lines: [
            formatMonitorLine(
              io.now(),
              "WARN",
              `trader=${trader.nickname} code=${response.code} retryIn=${response.retryAfterMs ?? 0}ms`,
            ),
          ],
        };
      }
      const parsed = parseOrderHistory(response.bodyText, traderId);
      const detectedAt = io.now().getTime();
      const latestExchangeTime = parsed.orders.reduce<number | null>((latest, item) => {
        const candidate = item.order.updatedAt;
        if (candidate === null) return latest;
        return latest === null ? candidate : Math.max(latest, candidate);
      }, null);
      const applied = store.applyCycle({
        traderId,
        requestedAt: response.requestStartedAt,
        receivedAt: response.responseReceivedAt,
        detectedAt,
        statusCode: response.statusCode,
        durationMs: response.durationMs,
        bodyText: response.bodyText,
        orders: parsed.orders.map((item) => ({ order: item.order, confidence: item.confidence })),
        alerts: parsed.alerts,
        errorCode: parsed.upstream?.success === false ? parsed.upstream.code : null,
        recordCount: parsed.orders.length,
        latestExchangeTime,
      });
      const upstreamFailed = parsed.upstream?.success === false;
      const lines = [
        formatMonitorLine(
          io.now(),
          upstreamFailed ? "WARN" : "INFO",
          upstreamFailed
            ? `trader=${trader.nickname} poll=upstream-rejected code=${parsed.upstream?.code ?? "unknown"} duration=${response.durationMs}ms records=${parsed.orders.length}`
            : `trader=${trader.nickname} poll=success duration=${response.durationMs}ms records=${parsed.orders.length}`,
        ),
        ...applied.events.map((event) => formatEventLine(io.now(), trader.nickname, event)),
      ];
      if (!clockSkewLogged && response.dateHeader) {
        const reference = Date.parse(response.dateHeader);
        if (!Number.isNaN(reference)) {
          lines.unshift(
            formatMonitorLine(
              io.now(),
              "INFO",
              `clockSkewMs=${clockSkewMs(response.responseReceivedAt, reference)} reference=response-date`,
            ),
          );
          clockSkewLogged = true;
        }
      }
      const lag = observedLagMs(detectedAt, applied.events[0]?.eventTimeExchange ?? null);
      lines.push(formatMetricLine(io.now(), trader.nickname, detectedAt - received, lag));
      return {
        ok: parsed.upstream?.success !== false,
        retryAfterMs: null,
        durationMs: response.durationMs,
        processingMs: detectedAt - received,
        records: parsed.orders.length,
        newEvents: applied.events.length,
        statusCode: response.statusCode,
        latestExchangeTime,
        lines,
      };
    };
    return {
      poll,
      close: () => {
        store.releaseLock(owner);
        database.close();
      },
    };
  } catch (error) {
    store.releaseLock(owner);
    database.close();
    throw error;
  }
}

function stamp(now: Date, level: string, message: string): string {
  return formatMonitorLine(now, level, message);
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
  --once                  Poll each enabled trader once and exit.
  --json                  Print one JSON summary
  --help                  Show this help
`;
}
