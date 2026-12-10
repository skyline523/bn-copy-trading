import { request as httpRequest } from "node:http";
import { io as connectSocket } from "socket.io-client";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseOrderHistory } from "@copypulse/binance-copy";
import { createStore, migrate, openDatabase } from "@copypulse/database";
import { createApi } from "./server";

function jsonRequest(
  port: number,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const request = httpRequest(
      {
        hostname: "127.0.0.1",
        port,
        path,
        method,
        headers: { "content-type": "application/json" },
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          resolve({ status: response.statusCode ?? 0, body: text ? JSON.parse(text) : {} });
        });
      },
    );
    request.on("error", reject);
    if (body) request.write(JSON.stringify(body));
    request.end();
  });
}

describe("api", () => {
  it("manages traders, rejects secrets, and streams an event", async () => {
    const database = openDatabase(join(mkdtempSync(join(tmpdir(), "copypulse-api-")), "api.db"));
    migrate(database);
    const api = createApi({
      store: createStore(database),
      request: async () => ({
        ok: false,
        code: "TIMEOUT",
        statusCode: null,
        requestStartedAt: 1,
        responseReceivedAt: 2,
        durationMs: 1,
        retryAfterMs: null,
        bodyText: null,
        message: "timeout",
      }),
      pollTrader: async () => ({
        ok: true,
        retryAfterMs: null,
        durationMs: 1,
        processingMs: 1,
        records: 0,
        newEvents: 0,
        statusCode: 200,
        lines: [],
        latestExchangeTime: null,
      }),
    });
    await api.listen(0);
    const address = api.server.address();
    if (address === null || typeof address === "string") throw new Error("port");
    const port = address.port;
    expect((await jsonRequest(port, "GET", "/api/events")).body).toEqual([]);
    const created = await jsonRequest(port, "POST", "/api/traders", {
      url: "https://www.binance.com/copy-trading/lead-details/5237550357789132545",
      nickname: "甲",
    });
    expect(created.status).toBe(201);
    const trader = created.body as { id: string };
    expect(
      (await jsonRequest(port, "PATCH", `/api/traders/${trader.id}`, { enabled: false })).status,
    ).toBe(200);
    const secret = await jsonRequest(port, "PUT", "/api/copy/settings", { apiSecret: "nope" });
    expect(secret.status).toBe(400);
    const saved = await jsonRequest(port, "PUT", "/api/copy/settings", {
      tradingEnabled: true,
      symbolWhitelist: ["BTCUSDT"],
      enabledTraderIds: [trader.id],
    });
    expect(JSON.stringify(saved.body)).not.toContain("apiSecret");
    const started = await jsonRequest(port, "POST", "/api/collector/start");
    expect(started.status).toBe(200);
    expect((await jsonRequest(port, "POST", "/api/collector/start")).status).toBe(409);
    await jsonRequest(port, "POST", "/api/collector/stop");

    const socket = connectSocket(`http://127.0.0.1:${port}`, { path: "/socket.io" });
    const pushed = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("socket timeout")), 3000);
      socket.on("monitor_event", (event: { eventType?: string }) => {
        clearTimeout(timer);
        resolve(event.eventType ?? "");
      });
    });
    await new Promise<void>((resolve, reject) => {
      socket.on("connect", () => resolve());
      socket.on("connect_error", reject);
    });

    const stream = httpRequest({
      hostname: "127.0.0.1",
      port,
      path: "/api/events/stream",
      method: "GET",
    });
    const received = new Promise<string>((resolve, reject) => {
      stream.on("response", (response) => {
        response.on("data", (chunk) => resolve(String(chunk)));
      });
      stream.on("error", reject);
    });
    stream.end();
    await new Promise((resolve) => setTimeout(resolve, 20));
    api.notify({ eventType: "ORDER_DISCOVERED" });
    expect(await received).toContain("ORDER_DISCOVERED");
    expect(await pushed).toBe("ORDER_DISCOVERED");
    stream.destroy();
    socket.close();
    await api.close();
  });

  it("filters orders into csv, records a position diff, and returns a test error code", async () => {
    const database = openDatabase(join(mkdtempSync(join(tmpdir(), "copypulse-api-")), "api.db"));
    migrate(database);
    const store = createStore(database);
    const trader = store.upsertTrader({
      portfolioId: "5237550357789132545",
      nickname: "样本",
      enabled: true,
      pollIntervalMs: 1000,
      now: 1,
    });
    const fixture = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        "../../../packages/binance-copy/fixtures/order-history/2026-12-09-public.json",
      ),
      "utf8",
    );
    const parsed = parseOrderHistory(fixture, trader.id);
    store.applyCycle({
      traderId: trader.id,
      requestedAt: 1,
      receivedAt: 2,
      detectedAt: 3,
      statusCode: 200,
      durationMs: 4,
      bodyText: fixture,
      orders: parsed.orders.map((item) => ({ order: item.order, confidence: item.confidence })),
      alerts: [],
      errorCode: null,
      recordCount: parsed.orders.length,
      latestExchangeTime: parsed.orders[0]?.order.updatedAt ?? null,
    });
    let polls = 0;
    const api = createApi({
      store,
      now: () => 10_000,
      request: async () => ({
        ok: false,
        code: "TIMEOUT",
        statusCode: null,
        requestStartedAt: 1,
        responseReceivedAt: 2,
        durationMs: 1,
        retryAfterMs: null,
        bodyText: null,
        message: "timeout",
      }),
      pollTrader: async () => {
        polls += 1;
        return {
          ok: true,
          retryAfterMs: null,
          durationMs: 1,
          processingMs: 1,
          records: 0,
          newEvents: 0,
          statusCode: 200,
          lines: [],
          latestExchangeTime: null,
        };
      },
    });
    await api.listen(0);
    const address = api.server.address();
    if (address === null || typeof address === "string") throw new Error("port");
    const port = address.port;
    expect((await jsonRequest(port, "GET", "/api/events?symbol=ETHUSDT")).body).toEqual([]);
    const events = (
      await jsonRequest(port, "GET", `/api/events?symbol=BTCUSDT&traderId=${trader.id}`)
    ).body;
    expect(Array.isArray(events) && events.length).toBeGreaterThan(0);
    const emptyCsv = (await jsonRequest(port, "GET", "/api/orders.csv?symbol=ETHUSDT")).body as {
      csv: string;
    };
    expect(emptyCsv.csv.split("\n")).toEqual([
      "traderId,symbol,side,positionSide,quantity,executedQuantity,price,status",
    ]);
    const csv = (
      await jsonRequest(port, "GET", `/api/orders.csv?symbol=BTCUSDT&traderId=${trader.id}`)
    ).body as {
      csv: string;
    };
    expect(csv.csv).toContain("BTCUSDT");
    expect(csv.csv).toContain("0.20500000");
    expect(csv.csv).not.toContain("ETHUSDT");
    expect(
      (await jsonRequest(port, "POST", "/api/positions/compare", { reported: [{ quantity: 1 }] }))
        .status,
    ).toBe(400);
    const compared = await jsonRequest(port, "POST", "/api/positions/compare", {
      reported: [{ traderId: trader.id, symbol: "BTCUSDT", positionSide: "SHORT", quantity: "9" }],
    });
    expect(compared.status).toBe(200);
    expect(JSON.stringify(compared.body)).toContain('"reported":"9"');
    expect((await jsonRequest(port, "GET", "/api/positions/diffs")).body).toEqual(
      expect.arrayContaining([expect.objectContaining({ reported: "9" })]),
    );
    const tested = await jsonRequest(port, "POST", `/api/traders/${trader.id}/test`);
    expect(tested.status).toBe(504);
    expect(tested.body).toMatchObject({ error: "TIMEOUT", polling: "not-started" });
    expect(polls).toBe(0);
    const status = (await jsonRequest(port, "GET", "/api/collector/status")).body as {
      latestError: unknown;
      enabledTraders: number;
    };
    expect(status.latestError).toBeNull();
    expect(status.enabledTraders).toBe(1);
    const metrics = (await jsonRequest(port, "GET", "/api/collector/metrics")).body as {
      errorRate: number;
    };
    expect(metrics.errorRate).toBe(0);
    const forced = await jsonRequest(port, "PUT", "/api/copy/settings", {
      mode: "mainnet",
      apiKey: "hidden",
    });
    expect(forced.status).toBe(400);
    const simulated = (await jsonRequest(port, "PUT", "/api/copy/settings", { mode: "mainnet" }))
      .body as {
      mode: string;
    };
    expect(simulated.mode).toBe("simulation");
    expect((await jsonRequest(port, "DELETE", `/api/traders/${trader.id}`)).status).toBe(204);
    await api.close();
  });
});
