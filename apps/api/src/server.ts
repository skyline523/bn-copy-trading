import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { Server } from "socket.io";
import { requestOrderHistory } from "@copypulse/binance-copy";
import type { createStore } from "@copypulse/database";
import { inferPositions } from "@copypulse/domain/position";
import { summarizeDurations } from "@copypulse/domain/metrics";
import { runScheduler, type ScheduledTrader } from "../../collector/src/scheduler";

type Store = ReturnType<typeof createStore>;

export interface ApiOptions {
  store: Store;
  now?: () => number;
  request?: typeof requestOrderHistory;
  pollTrader?: (trader: ScheduledTrader, pageNumber: number) => Promise<{
    ok: boolean;
    retryAfterMs: number | null;
    durationMs: number;
    processingMs: number;
    records: number;
    newEvents: number;
    statusCode: number | null;
    lines: string[];
    latestExchangeTime: number | null;
  }>;
}

export function createApi(options: ApiOptions) {
  const now = options.now ?? Date.now;
  const listeners = new Set<(payload: unknown) => void>();
  let running = false;
  const owner = "api-collector";

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    try {
      if (request.method === "GET" && url.pathname === "/api/events/stream") {
        response.writeHead(200, {
          "content-type": "text/event-stream",
          "cache-control": "no-cache",
          connection: "keep-alive",
        });
        const send = (payload: unknown) => response.write(`data: ${JSON.stringify(payload)}\n\n`);
        listeners.add(send);
        request.on("close", () => listeners.delete(send));
        return;
      }

      const body = await readBody(request);
      const result = await route(url, request.method ?? "GET", body);
      response.writeHead(result.status, { "content-type": "application/json" });
      response.end(JSON.stringify(result.body));
    } catch (error) {
      response.writeHead(500, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: error instanceof Error ? error.message : "error" }));
    }
  }

  async function route(url: URL, method: string, body: unknown): Promise<{ status: number; body: unknown }> {
    const store = options.store;
    if (method === "GET" && url.pathname === "/api/traders") return { status: 200, body: store.listTraders() };
    if (method === "POST" && url.pathname === "/api/traders") {
      const input = asRecord(body);
      const portfolioId = portfolioFromInput(String(input.portfolioId ?? input.url ?? ""));
      if (!portfolioId) return { status: 400, body: { error: "portfolioId" } };
      return {
        status: 201,
        body: store.upsertTrader({
          portfolioId,
          nickname: String(input.nickname ?? portfolioId),
          enabled: input.enabled !== false,
          pollIntervalMs: Number(input.pollIntervalMs ?? 1000),
          now: now(),
        }),
      };
    }
    const traderMatch = url.pathname.match(/^\/api\/traders\/([^/]+)$/);
    if (traderMatch && method === "PATCH") {
      const input = asRecord(body);
      const updated = store.updateTrader(decodeURIComponent(traderMatch[1] ?? ""), {
        ...(typeof input.nickname === "string" ? { nickname: input.nickname } : {}),
        ...(typeof input.enabled === "boolean" ? { enabled: input.enabled } : {}),
        ...(typeof input.pollIntervalMs === "number" ? { pollIntervalMs: input.pollIntervalMs } : {}),
        now: now(),
      });
      return updated ? { status: 200, body: updated } : { status: 404, body: { error: "not-found" } };
    }
    if (traderMatch && method === "DELETE") {
      const deleted = store.deleteTrader(decodeURIComponent(traderMatch[1] ?? ""));
      return { status: deleted ? 204 : 404, body: deleted ? {} : { error: "not-found" } };
    }
    const testMatch = url.pathname.match(/^\/api\/traders\/([^/]+)\/test$/);
    if (testMatch && method === "POST") {
      const trader = store.getTrader(decodeURIComponent(testMatch[1] ?? ""));
      if (!trader) return { status: 404, body: { error: "not-found" } };
      const response = await (options.request ?? requestOrderHistory)({
        baseUrl: "https://www.binance.com",
        portfolioId: trader.portfolioId,
        pageNumber: 1,
        pageSize: 5,
        timeoutMs: 5000,
        now,
      });
      return { status: 200, body: response };
    }
    if (method === "GET" && url.pathname === "/api/events") {
      return {
        status: 200,
        body: store.listEvents({
          ...(url.searchParams.get("traderId") ? { traderId: url.searchParams.get("traderId") ?? "" } : {}),
          ...(url.searchParams.get("eventType") ? { eventType: url.searchParams.get("eventType") ?? "" } : {}),
          ...(url.searchParams.get("since") ? { since: Number(url.searchParams.get("since")) } : {}),
          ...(url.searchParams.get("until") ? { until: Number(url.searchParams.get("until")) } : {}),
          limit: Number(url.searchParams.get("limit") ?? 50),
          offset: Number(url.searchParams.get("offset") ?? 0),
        }),
      };
    }
    if (method === "GET" && url.pathname === "/api/orders") {
      return {
        status: 200,
        body: store.listOrders({
          ...(url.searchParams.get("since") ? { since: Number(url.searchParams.get("since")) } : {}),
          ...(url.searchParams.get("until") ? { until: Number(url.searchParams.get("until")) } : {}),
          limit: Number(url.searchParams.get("limit") ?? 50),
          offset: Number(url.searchParams.get("offset") ?? 0),
        }),
      };
    }
    if (method === "GET" && url.pathname === "/api/positions") {
      const fills = store.listFills().map((row) => {
        const record = row as Record<string, unknown>;
        const side = asSide(record.side);
        const positionSide = asPositionSide(record.position_side);
        return {
          traderId: String(record.trader_id),
          symbol: String(record.symbol),
          side,
          positionSide,
          executedQuantity: record.executed_quantity === null ? null : String(record.executed_quantity),
          updatedAt: record.updated_at_exchange === null ? null : Number(record.updated_at_exchange),
        };
      });
      return { status: 200, body: inferPositions(fills) };
    }
    if (method === "GET" && url.pathname === "/api/collector/status") {
      return {
        status: 200,
        body: { running, latestSuccessAt: store.latestSuccess(), traders: store.listTraders().length },
      };
    }
    if (method === "GET" && url.pathname === "/api/collector/metrics") {
      const metrics = store.metrics(now() - 60_000);
      const summary = summarizeDurations(metrics.durations);
      return {
        status: 200,
        body: {
          samples: metrics.samples,
          errors: metrics.errors,
          successRate: metrics.successRate,
          recentEvents: metrics.recentEvents,
          p50: summary.p50,
          p95: summary.p95,
          p99: summary.p99,
        },
      };
    }
    if (method === "POST" && url.pathname === "/api/collector/start") {
      if (running || !store.acquireLock(owner, now())) {
        return { status: 409, body: { error: "collector-locked" } };
      }
      running = true;
      if (options.pollTrader) {
        void runScheduler({
          traders: store.listTraders().filter((trader) => trader.enabled).map(toScheduled),
          maxConcurrency: 3,
          once: false,
          now,
          sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
          random: Math.random,
          shouldStop: () => !running,
          pollTrader: options.pollTrader,
        }).finally(() => store.releaseLock(owner));
      }
      return { status: 200, body: { running } };
    }
    if (method === "POST" && url.pathname === "/api/collector/stop") {
      running = false;
      store.releaseLock(owner);
      return { status: 200, body: { running } };
    }
    if (method === "GET" && url.pathname === "/api/copy/settings") {
      return { status: 200, body: store.getCopySettings() };
    }
    if (method === "PUT" && url.pathname === "/api/copy/settings") {
      const input = asRecord(body);
      if ("apiSecret" in input || "apiKey" in input) {
        return { status: 400, body: { error: "secrets-are-not-accepted" } };
      }
      const current = store.getCopySettings();
      return {
        status: 200,
        body: store.saveCopySettings({
          ...current,
          killSwitch: Boolean(input.killSwitch ?? current.killSwitch),
          tradingEnabled: Boolean(input.tradingEnabled ?? current.tradingEnabled),
          mode: input.mode === "testnet" ? "testnet" : "simulation",
          symbolWhitelist: Array.isArray(input.symbolWhitelist)
            ? input.symbolWhitelist.map(String)
            : current.symbolWhitelist,
          maxOrderQty: typeof input.maxOrderQty === "string" ? input.maxOrderQty : current.maxOrderQty,
          enabledTraderIds: Array.isArray(input.enabledTraderIds)
            ? input.enabledTraderIds.map(String)
            : current.enabledTraderIds,
          updatedAt: now(),
        }),
      };
    }
    if (method === "GET" && url.pathname === "/api/copy/orders") {
      return { status: 200, body: store.listCopyOrders() };
    }
    if (method === "GET" && url.pathname === "/api/orders.csv") {
      const rows = store.listOrders({ limit: 1000, offset: 0 }) as Array<Record<string, unknown>>;
      const header = "traderId,symbol,side,positionSide,quantity,executedQuantity,price,status";
      const lines = rows.map((row) =>
        [
          row.trader_id,
          row.symbol,
          row.side,
          row.position_side,
          row.quantity,
          row.executed_quantity,
          row.price,
          row.status,
        ]
          .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
          .join(","),
      );
      return { status: 200, body: { csv: [header, ...lines].join("\n") } };
    }
    return { status: 404, body: { error: "not-found" } };
  }

  const server = createServer((request, response) => {
    void handle(request, response);
  });
  const sockets = new Server(server, { path: "/socket.io", cors: { origin: true } });
  const seenEvents = new Set<string>();
  for (const event of options.store.listEvents({ limit: 200, offset: 0 })) {
    seenEvents.add(eventKey(event));
  }
  const watch = setInterval(() => {
    const fresh = options.store.listEvents({ limit: 50, offset: 0 });
    for (const event of [...fresh].reverse()) {
      const key = eventKey(event);
      if (seenEvents.has(key)) continue;
      seenEvents.add(key);
      sockets.emit("monitor_event", event);
      for (const listener of listeners) listener(event);
    }
  }, 400);

  return {
    server,
    notify(payload: unknown) {
      sockets.emit("monitor_event", payload);
      for (const listener of listeners) listener(payload);
    },
    listen(port: number) {
      return new Promise<void>((resolve) => server.listen(port, "127.0.0.1", () => resolve()));
    },
    close() {
      running = false;
      clearInterval(watch);
      sockets.close();
      return new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}

function eventKey(event: {
  eventType: string;
  detectedAt: number;
  orderId: string | null;
  payload: Record<string, unknown>;
}): string {
  return String(event.payload.dedupeKey ?? `${event.eventType}:${event.orderId ?? ""}:${event.detectedAt}`);
}

function toScheduled(trader: { id: string; portfolioId: string; nickname: string; enabled: boolean; pollIntervalMs: number }): ScheduledTrader {
  return trader;
}

function asSide(value: unknown): "BUY" | "SELL" | null {
  if (value === "BUY" || value === "SELL") return value;
  return null;
}

function asPositionSide(value: unknown): "LONG" | "SHORT" | "BOTH" | null {
  if (value === "LONG" || value === "SHORT" || value === "BOTH") return value;
  return null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function portfolioFromInput(value: string): string {
  const trimmed = value.trim();
  const match = trimmed.match(/(\d{6,})$/);
  return match?.[1] ?? trimmed;
}

function readBody(request: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    request.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      if (text.trim() === "") {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(text) as unknown);
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}
