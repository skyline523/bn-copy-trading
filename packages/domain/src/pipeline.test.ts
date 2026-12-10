import { describe, expect, it } from "vitest";
import { classifyOrder } from "./classify";
import { compareDecimal } from "./decimal";
import { percentile, observedLagMs } from "./metrics";
import { comparePositionSnapshots, inferPositions } from "./position";
import { evaluateRisk } from "./risk";
import { failureDelay, planPolls, successDelay, type PollState } from "./schedule";
import type { PublicTraderOrder } from "@copypulse/contracts";

const order = (patch: Partial<PublicTraderOrder> = {}): PublicTraderOrder => ({
  source: "BINANCE_COPY_TRADING",
  traderId: "t1",
  orderId: "o1",
  symbol: "BTCUSDT",
  side: "SELL",
  positionSide: "SHORT",
  orderType: "MARKET",
  status: null,
  price: null,
  quantity: null,
  executedQuantity: "0.20500000",
  avgPrice: "48746.40000000",
  realizedPnl: "0.00000000",
  createdAt: 10,
  updatedAt: 10,
  raw: {},
  ...patch,
});

describe("classifyOrder", () => {
  it("emits one discovery and ignores the same snapshot", () => {
    const first = classifyOrder({
      previous: null,
      order: order(),
      detectedAt: 20,
      confidence: "fallback",
    });
    expect(first.map((event) => event.eventType)).toEqual(["ORDER_DISCOVERED"]);
    expect(first[0]?.payload.price).toBeNull();
    expect(first[0]?.payload.status).toBeNull();
    expect(first.some((event) => event.eventType === "ORDER_FILLED")).toBe(false);
    expect(first.some((event) => event.eventType === "ORDER_PARTIALLY_FILLED")).toBe(false);
    const hash = String(first[0]?.payload.payloadHash);
    expect(
      classifyOrder({
        previous: { payloadHash: hash },
        order: order(),
        detectedAt: 30,
        confidence: "fallback",
      }),
    ).toEqual([]);
  });

  it("emits an update when executed quantity changes", () => {
    const discovered = classifyOrder({
      previous: null,
      order: order(),
      detectedAt: 20,
      confidence: "fallback",
    });
    const updated = classifyOrder({
      previous: { payloadHash: String(discovered[0]?.payload.payloadHash) },
      order: order({ executedQuantity: "0.41000000", updatedAt: 30 }),
      detectedAt: 40,
      confidence: "fallback",
    });
    expect(updated.map((event) => event.eventType)).toEqual(["ORDER_UPDATED"]);
  });
});

describe("schedule and metrics", () => {
  it("keeps a fourth trader waiting for a free slot", () => {
    const states: PollState[] = ["a", "b", "c", "d"].map((id, index) => ({
      id,
      enabled: id !== "off",
      inFlight: index === 0,
      nextPollAt: 0,
      intervalMs: 1000,
      unchangedStreak: 0,
    }));
    expect(planPolls(states, 0, 3)).toEqual(["b", "c"]);
    expect(
      planPolls(
        states.map((state) => ({ ...state, inFlight: false })),
        0,
        3,
      ),
    ).toEqual(["a", "b", "c"]);
    expect(successDelay(1000, 0, 2)).toBe(2000);
    expect(successDelay(1000, 1, 4)).toBe(1000);
    expect(
      failureDelay({ intervalMs: 1000, retryCount: 1, retryAfterMs: 5000, random: () => 0 }),
    ).toBe(5000);
    expect(
      failureDelay({ intervalMs: 1000, retryCount: 1, retryAfterMs: null, random: () => 0 }),
    ).toBe(2_000);
    expect(
      failureDelay({ intervalMs: 1000, retryCount: 2, retryAfterMs: null, random: () => 0 }),
    ).toBe(4_000);
    expect(
      failureDelay({ intervalMs: 1000, retryCount: 3, retryAfterMs: null, random: () => 0 }),
    ).toBe(8_000);
    expect(
      failureDelay({ intervalMs: 1000, retryCount: 8, retryAfterMs: null, random: () => 0 }),
    ).toBe(60_000);
    expect(
      failureDelay({ intervalMs: 1000, retryCount: 30, retryAfterMs: null, random: () => 0 }),
    ).toBe(60_000);
    const jittered = failureDelay({
      intervalMs: 1000,
      retryCount: 1,
      retryAfterMs: null,
      random: () => 1,
    });
    expect(jittered - 2_000).toBeLessThanOrEqual(Math.floor(2_000 * 0.2));
    expect(jittered).toBe(2_400);
    expect(percentile([10, 20, 30, 40], 50)).toBe(20);
    expect(percentile([10, 20, 30, 40], 95)).toBe(40);
    expect(percentile([10, 20, 30, 40], 99)).toBe(40);
    expect(observedLagMs(100, null)).toBeNull();
  });
});

describe("positions and risk", () => {
  it("infers a short increase without treating it as an official position", () => {
    const positions = inferPositions([
      {
        traderId: "t1",
        symbol: "BTCUSDT",
        side: "SELL",
        positionSide: "SHORT",
        executedQuantity: "0.20500000",
        updatedAt: 1,
      },
    ]);
    expect(positions[0]?.quantity).toBe("0.205");
    expect(positions[0]?.lastAction).toBe("OPENED");
    expect(positions[0]?.confidence).toBe("UNVERIFIED");
    expect(positions[0]?.label).toBe("本地推算");
  });

  it("keeps hedge and one-way books apart when the start is incomplete", () => {
    const incomplete = inferPositions([
      {
        traderId: "t1",
        symbol: "BTCUSDT",
        side: "SELL",
        positionSide: "LONG",
        executedQuantity: "1",
        updatedAt: 1,
      },
    ]);
    expect(incomplete[0]?.lastAction).toBe("UNKNOWN");
    expect(incomplete[0]?.quantity).toBe("0");
    expect(incomplete[0]?.confidence).toBe("UNVERIFIED");
    expect(incomplete[0]?.label).toBe("本地推算");

    const reduced = inferPositions([
      {
        traderId: "t1",
        symbol: "BTCUSDT",
        side: "BUY",
        positionSide: "LONG",
        executedQuantity: "2",
        updatedAt: 1,
      },
      {
        traderId: "t1",
        symbol: "BTCUSDT",
        side: "SELL",
        positionSide: "LONG",
        executedQuantity: "1",
        updatedAt: 2,
      },
    ]);
    expect(reduced[0]?.lastAction).toBe("REDUCED");
    expect(reduced[0]?.quantity).toBe("1");
    expect(reduced[0]?.roundId).toBe("t1:BTCUSDT:LONG");

    const overClosed = inferPositions([
      {
        traderId: "t1",
        symbol: "BTCUSDT",
        side: "BUY",
        positionSide: "LONG",
        executedQuantity: "1",
        updatedAt: 1,
      },
      {
        traderId: "t1",
        symbol: "BTCUSDT",
        side: "SELL",
        positionSide: "LONG",
        executedQuantity: "2",
        updatedAt: 2,
      },
    ]);
    expect(overClosed[0]?.lastAction).toBe("UNKNOWN");
    expect(overClosed[0]?.quantity).toBe("1");

    const reversed = inferPositions([
      {
        traderId: "t1",
        symbol: "ETHUSDT",
        side: "BUY",
        positionSide: "BOTH",
        executedQuantity: "1",
        updatedAt: 1,
      },
      {
        traderId: "t1",
        symbol: "ETHUSDT",
        side: "SELL",
        positionSide: "BOTH",
        executedQuantity: "1.5",
        updatedAt: 2,
      },
    ]);
    expect(reversed[0]?.lastAction).toBe("REVERSED");
    expect(reversed[0]?.quantity).toBe("0.5");
    expect(reversed[0]?.positionSide).toBe("BOTH");
  });

  it("leaves an unknown side unclassified", () => {
    const positions = inferPositions([
      {
        traderId: "t1",
        symbol: "BTCUSDT",
        side: null,
        positionSide: "BOTH",
        executedQuantity: "1",
        updatedAt: 1,
      },
    ]);
    expect(positions).toEqual([]);
  });

  it("shows a difference against a reported history row", () => {
    const inferred = inferPositions([
      {
        traderId: "t1",
        symbol: "ETHUSDT",
        side: "BUY",
        positionSide: "LONG",
        executedQuantity: "1",
        updatedAt: 1,
      },
    ]);
    expect(
      comparePositionSnapshots(inferred, [
        { traderId: "t1", symbol: "ETHUSDT", positionSide: "LONG", quantity: "2" },
      ]),
    ).toEqual([{ key: "t1|ETHUSDT|LONG", inferred: "1", reported: "2" }]);
  });

  it("rejects a repeated signal when the kill switch or a limit is hit", () => {
    expect(
      evaluateRisk({
        killSwitch: true,
        tradingEnabled: true,
        traderEnabled: true,
        symbol: "BTCUSDT",
        whitelist: ["BTCUSDT"],
        quantity: "0.01",
        maxOrderQty: "1",
        openPositions: 0,
        maxOpenPositions: 2,
        dailyLoss: "0",
        dailyLossLimit: "10",
      }).reasons,
    ).toContain("kill-switch");
    expect(compareDecimal("0.2", "0.10") > 0).toBe(true);
    expect(
      evaluateRisk({
        killSwitch: false,
        tradingEnabled: false,
        traderEnabled: false,
        symbol: "ETHUSDT",
        whitelist: ["BTCUSDT"],
        quantity: null,
        maxOrderQty: "0.01",
        openPositions: 3,
        maxOpenPositions: 1,
        dailyLoss: "11",
        dailyLossLimit: "10",
      }).allow,
    ).toBe(false);
    const breached = evaluateRisk({
      killSwitch: false,
      tradingEnabled: true,
      traderEnabled: true,
      symbol: "BTCUSDT",
      whitelist: ["BTCUSDT"],
      quantity: "0.015",
      maxOrderQty: "1",
      minOrderQty: "0.02",
      quantityStep: "0.01",
      balance: "1",
      requiredBalance: "5",
      leverage: 20,
      maxLeverage: 5,
      positionQty: "3",
      maxPosition: "1",
      traderPositionQty: "2",
      maxTraderPosition: "1",
      positionMode: "HEDGE",
      accountPositionMode: "ONE_WAY",
      openPositions: 0,
      maxOpenPositions: 2,
      dailyLoss: "0",
      dailyLossLimit: "10",
    });
    expect(breached.allow).toBe(false);
    expect(breached.reasons).toEqual(
      expect.arrayContaining([
        "quantity-below-min",
        "quantity-precision",
        "insufficient-balance",
        "leverage-above-max",
        "position-above-max",
        "trader-position-above-max",
        "position-mode",
      ]),
    );
  });
});
