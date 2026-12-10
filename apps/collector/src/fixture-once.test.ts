import { readFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseOrderHistory } from "@copypulse/binance-copy";
import { createStore, migrate, openDatabase } from "@copypulse/database";
import { formatEventLine } from "./format";

const fixture = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    "../../../packages/binance-copy/fixtures/order-history/2026-12-09-public.json",
  ),
  "utf8",
);

describe("fixture once output", () => {
  it("prints a new order and an update, and omits price when the source has none", () => {
    const database = openDatabase(join(mkdtempSync(join(tmpdir(), "copypulse-once-")), "once.db"));
    migrate(database);
    const store = createStore(database);
    const trader = store.upsertTrader({
      portfolioId: "public-a",
      nickname: "Trader A",
      enabled: true,
      pollIntervalMs: 1000,
      now: 1,
    });
    const parsed = parseOrderHistory(fixture, trader.id);
    const order = parsed.orders[0]?.order;
    if (!order) throw new Error("missing order");
    const now = new Date("2026-12-09T13:10:01.125Z");
    const discovered = store.applyCycle({
      traderId: trader.id,
      requestedAt: 1,
      receivedAt: 2,
      detectedAt: 3,
      statusCode: 200,
      durationMs: 4,
      bodyText: fixture,
      orders: [{ order, confidence: "fallback" }],
      alerts: [],
      errorCode: null,
      recordCount: 1,
      latestExchangeTime: order.updatedAt,
    });
    const newLine = formatEventLine(now, "Trader A", discovered.events[0]!);
    expect(newLine).toContain("[NEW_ORDER]");
    expect(newLine).toContain("symbol=BTCUSDT");
    expect(newLine).not.toContain("price=");
    const updated = store.applyCycle({
      traderId: trader.id,
      requestedAt: 4,
      receivedAt: 5,
      detectedAt: 6,
      statusCode: 200,
      durationMs: 2,
      bodyText: fixture,
      orders: [
        {
          order: {
            ...order,
            executedQuantity: "0.50000000",
            updatedAt: (order.updatedAt ?? 0) + 5,
          },
          confidence: "fallback",
        },
      ],
      alerts: [],
      errorCode: null,
      recordCount: 1,
      latestExchangeTime: (order.updatedAt ?? 0) + 5,
    });
    const updateLine = formatEventLine(now, "Trader A", updated.events[0]!);
    expect(updateLine).toContain("[ORDER_UPDATED]");
    expect(updateLine).not.toContain("price=");
    expect((updated.events[0]?.detectedAt ?? 0) - 5).toBeLessThan(100);
  });
});
