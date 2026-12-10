import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseOrderHistory } from "@copypulse/binance-copy";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { migrate, openDatabase } from "./sqlite";
import { createStore } from "./store";

const fixture = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    "../../binance-copy/fixtures/order-history/2026-12-09-public.json",
  ),
  "utf8",
);

function tempStore() {
  const database = openDatabase(join(mkdtempSync(join(tmpdir(), "copypulse-store-")), "test.db"));
  migrate(database);
  return createStore(database);
}

describe("store", () => {
  it("writes a cycle once and rolls back a failed commit", () => {
    const store = tempStore();
    const trader = store.upsertTrader({
      portfolioId: "5237550357789132545",
      nickname: "样本",
      enabled: true,
      pollIntervalMs: 1000,
      now: 1,
    });
    const parsed = parseOrderHistory(fixture, trader.id);
    const cycle = {
      traderId: trader.id,
      requestedAt: 1,
      receivedAt: 2,
      detectedAt: 3,
      statusCode: 200,
      durationMs: 1,
      bodyText: fixture,
      orders: parsed.orders.map((item) => ({ order: item.order, confidence: item.confidence })),
      alerts: parsed.alerts,
      errorCode: null,
      recordCount: parsed.orders.length,
      latestExchangeTime: 1796812804369,
    };
    expect(store.applyCycle(cycle).events).toHaveLength(5);
    expect(store.applyCycle({ ...cycle, detectedAt: 4 }).events).toHaveLength(0);
    expect(store.listEvents({ limit: 20, offset: 0 })).toHaveLength(5);
    expect(() => store.applyCycle({ ...cycle, detectedAt: 5, failBeforeCommit: true })).toThrow(
      /rollback/,
    );
    expect(store.listEvents({ limit: 20, offset: 0 })).toHaveLength(5);

    const locked = store.acquireLock("collector-a", 10);
    expect(locked).toBe(true);
    expect(store.acquireLock("collector-b", 11)).toBe(false);
    store.releaseLock("collector-a");
    expect(store.acquireLock("collector-b", 12)).toBe(true);
  });

  it("simulates one copy order and ignores the replay", () => {
    const store = tempStore();
    const trader = store.upsertTrader({
      portfolioId: "p1",
      nickname: "甲",
      enabled: true,
      pollIntervalMs: 1000,
      now: 1,
    });
    store.saveCopySettings({
      killSwitch: false,
      tradingEnabled: true,
      mode: "simulation",
      symbolWhitelist: ["BTCUSDT"],
      maxPosition: "1",
      maxLeverage: 2,
      maxOrderQty: "1",
      dailyLossLimit: "10",
      maxOpenPositions: 5,
      enabledTraderIds: [trader.id],
      updatedAt: 1,
    });
    const parsed = parseOrderHistory(fixture, trader.id);
    const cycle = {
      traderId: trader.id,
      requestedAt: 1,
      receivedAt: 2,
      detectedAt: 3,
      statusCode: 200,
      durationMs: 1,
      bodyText: fixture,
      orders: parsed.orders.map((item) => ({ order: item.order, confidence: item.confidence })),
      alerts: [],
      errorCode: null,
      recordCount: parsed.orders.length,
      latestExchangeTime: null,
    };
    store.applyCycle(cycle);
    store.applyCycle({ ...cycle, detectedAt: 4 });
    const copies = store.listCopyOrders();
    expect(copies.length).toBeGreaterThan(0);
    expect(new Set(copies.map((copy) => copy.signalKey)).size).toBe(copies.length);
    expect(copies.every((copy) => copy.status === "SIMULATED")).toBe(true);
    expect(JSON.stringify(store.getCopySettings())).not.toContain("secret");
  });

  it("keeps a boundary update visible on the next page-1 pull and records it once", () => {
    const store = tempStore();
    const trader = store.upsertTrader({
      portfolioId: "boundary",
      nickname: "边界",
      enabled: true,
      pollIntervalMs: 1000,
      now: 1,
    });
    const parsed = parseOrderHistory(fixture, trader.id);
    const boundary = parsed.orders[0];
    if (!boundary) throw new Error("fixture has no order");
    const first = store.applyCycle({
      traderId: trader.id,
      requestedAt: 1,
      receivedAt: 2,
      detectedAt: 3,
      statusCode: 200,
      durationMs: 1,
      bodyText: fixture,
      orders: [boundary].map((item) => ({ order: item.order, confidence: item.confidence })),
      alerts: [],
      errorCode: null,
      recordCount: 1,
      latestExchangeTime: boundary.order.updatedAt,
    });
    expect(first.events.map((event) => event.eventType)).toEqual(["ORDER_DISCOVERED"]);
    const updated = {
      ...boundary.order,
      executedQuantity: "0.50000000",
      updatedAt: (boundary.order.updatedAt ?? 0) + 1000,
    };
    const second = store.applyCycle({
      traderId: trader.id,
      requestedAt: 4,
      receivedAt: 5,
      detectedAt: 6,
      statusCode: 200,
      durationMs: 1,
      bodyText: fixture,
      orders: [{ order: updated, confidence: "fallback" }],
      alerts: [],
      errorCode: null,
      recordCount: 1,
      latestExchangeTime: updated.updatedAt,
    });
    expect(second.events.map((event) => event.eventType)).toEqual(["ORDER_UPDATED"]);
    const third = store.applyCycle({
      traderId: trader.id,
      requestedAt: 7,
      receivedAt: 8,
      detectedAt: 9,
      statusCode: 200,
      durationMs: 1,
      bodyText: fixture,
      orders: [{ order: updated, confidence: "fallback" }],
      alerts: [],
      errorCode: null,
      recordCount: 1,
      latestExchangeTime: updated.updatedAt,
    });
    expect(third.events).toEqual([]);
  });

  it("drops raw snapshots after seven days and keeps the order after reopening the file", () => {
    const path = join(mkdtempSync(join(tmpdir(), "copypulse-restart-")), "test.db");
    const database = openDatabase(path);
    migrate(database);
    const store = createStore(database);
    const trader = store.upsertTrader({
      portfolioId: "restart",
      nickname: "重启",
      enabled: true,
      pollIntervalMs: 1000,
      now: 1,
    });
    const parsed = parseOrderHistory(fixture, trader.id);
    const cycle = {
      traderId: trader.id,
      requestedAt: 1,
      receivedAt: 2,
      detectedAt: 3,
      statusCode: 200,
      durationMs: 1,
      bodyText: fixture,
      orders: parsed.orders.map((item) => ({ order: item.order, confidence: item.confidence })),
      alerts: [],
      errorCode: null,
      recordCount: parsed.orders.length,
      latestExchangeTime: parsed.orders[0]?.order.updatedAt ?? null,
    };
    expect(store.applyCycle(cycle).events.length).toBeGreaterThan(0);
    const later = 3 + 8 * 24 * 60 * 60 * 1000;
    expect(
      store.applyCycle({ ...cycle, requestedAt: later, receivedAt: later, detectedAt: later })
        .events,
    ).toEqual([]);
    const remaining = database.prepare("SELECT COUNT(*) AS count FROM raw_snapshots").get() as {
      count: number;
    };
    expect(remaining.count).toBe(1);
    database.close();

    const reopened = openDatabase(path);
    const restored = createStore(reopened);
    expect(
      restored.applyCycle({
        ...cycle,
        requestedAt: later + 1,
        receivedAt: later + 1,
        detectedAt: later + 2,
      }).events,
    ).toEqual([]);
    expect(restored.listOrders({ limit: 20, offset: 0 }).length).toBeGreaterThan(0);
    reopened.close();
  });

  it("filters events by symbol and keeps a position difference", () => {
    const store = tempStore();
    const trader = store.upsertTrader({
      portfolioId: "p-filter",
      nickname: "筛选",
      enabled: true,
      pollIntervalMs: 1000,
      now: 1,
    });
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
    expect(store.listEvents({ symbol: "BTC", limit: 20, offset: 0 }).length).toBeGreaterThan(0);
    expect(store.listEvents({ symbol: "ETHUSDT", limit: 20, offset: 0 })).toEqual([]);
    const btcOrders = store.listOrders({ symbol: "BTCUSDT", limit: 20, offset: 0 });
    expect(btcOrders.length).toBeGreaterThan(0);
    expect(btcOrders.every((row) => String((row as { symbol: string }).symbol) === "BTCUSDT")).toBe(
      true,
    );
    const diffs = store.recordPositionDiffs(
      [{ traderId: trader.id, symbol: "BTCUSDT", positionSide: "SHORT", quantity: "9" }],
      10,
    );
    expect(diffs[0]?.reported).toBe("9");
    expect(diffs[0]?.inferred).not.toBe("9");
    expect(store.listPositionDiffs()).toHaveLength(diffs.length);
    const activity = store.activityByTrader()[trader.id];
    expect(activity?.lastSuccessAt).toBe(2);
    expect(activity?.lastEventAt).toBe(3);
    expect(activity?.lastError).toBeNull();
    expect(store.metrics(0).errorRate).toBe(0);
  });

  it("rejects a copy when the kill switch or position limit is hit and ignores the replay", () => {
    const store = tempStore();
    const trader = store.upsertTrader({
      portfolioId: "p-risk",
      nickname: "风控",
      enabled: true,
      pollIntervalMs: 1000,
      now: 1,
    });
    store.saveCopySettings({
      killSwitch: true,
      tradingEnabled: true,
      mode: "simulation",
      symbolWhitelist: ["BTCUSDT"],
      maxPosition: "1",
      maxLeverage: 2,
      maxOrderQty: "10",
      dailyLossLimit: "10",
      maxOpenPositions: 5,
      enabledTraderIds: [trader.id],
      updatedAt: 1,
    });
    const parsed = parseOrderHistory(fixture, trader.id);
    const firstOrder = parsed.orders[0];
    if (!firstOrder) throw new Error("fixture has no order");
    const cycle = {
      traderId: trader.id,
      requestedAt: 1,
      receivedAt: 2,
      detectedAt: 3,
      statusCode: 200,
      durationMs: 1,
      bodyText: fixture,
      orders: [{ order: firstOrder.order, confidence: firstOrder.confidence }],
      alerts: [],
      errorCode: null,
      recordCount: 1,
      latestExchangeTime: firstOrder.order.updatedAt,
    };
    store.applyCycle(cycle);
    const stopped = store.listCopyOrders();
    expect(stopped).toHaveLength(1);
    expect(stopped[0]?.status).toBe("REJECTED");
    expect(stopped[0]?.decisionJson).toContain("kill-switch");
    store.applyCycle({ ...cycle, detectedAt: 4 });
    expect(store.listCopyOrders()).toHaveLength(1);

    store.saveCopySettings({
      killSwitch: false,
      tradingEnabled: true,
      mode: "simulation",
      symbolWhitelist: ["BTCUSDT"],
      maxPosition: "1",
      maxLeverage: 2,
      maxOrderQty: "10",
      dailyLossLimit: "10",
      maxOpenPositions: 5,
      enabledTraderIds: [trader.id],
      updatedAt: 5,
    });
    store.applyCycle({
      ...cycle,
      detectedAt: 6,
      orders: [
        {
          order: {
            ...firstOrder.order,
            executedQuantity: "5",
            updatedAt: (firstOrder.order.updatedAt ?? 0) + 1,
          },
          confidence: "fallback",
        },
      ],
    });
    const limited = store.listCopyOrders().find((copy) => copy.quantity === "5");
    expect(limited?.status).toBe("REJECTED");
    expect(limited?.decisionJson).toContain("position-above-max");
  });
});
