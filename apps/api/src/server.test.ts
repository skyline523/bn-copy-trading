import { request as httpRequest } from "node:http";
import { io as connectSocket } from "socket.io-client";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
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
      { hostname: "127.0.0.1", port, path, method, headers: { "content-type": "application/json" } },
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
    expect((await jsonRequest(port, "PATCH", `/api/traders/${trader.id}`, { enabled: false })).status).toBe(200);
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

    const stream = httpRequest({ hostname: "127.0.0.1", port, path: "/api/events/stream", method: "GET" });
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
});
