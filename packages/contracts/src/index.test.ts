import { describe, expect, it } from "vitest";
import { publicTraderOrderSchema, tradersFileSchema } from "./index";

const validOrder = {
  source: "BINANCE_COPY_TRADING",
  traderId: "trader-1",
  orderId: "1001",
  symbol: "BTCUSDT",
  side: "BUY",
  positionSide: "LONG",
  orderType: "LIMIT",
  status: "FILLED",
  price: "96500",
  quantity: "0.015",
  executedQuantity: "0.015",
  avgPrice: "96480.1",
  realizedPnl: null,
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_500,
  raw: { orderId: "1001" },
};

describe("publicTraderOrderSchema", () => {
  it("accepts a complete order and keeps null money fields", () => {
    const parsed = publicTraderOrderSchema.parse({ ...validOrder, price: null });
    expect(parsed.price).toBeNull();
    expect(parsed.quantity).toBe("0.015");
  });

  it("rejects JavaScript numbers for price and quantity", () => {
    const result = publicTraderOrderSchema.safeParse({ ...validOrder, price: 96500 });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown position side", () => {
    const result = publicTraderOrderSchema.safeParse({
      ...validOrder,
      positionSide: "HEDGE",
    });
    expect(result.success).toBe(false);
  });
});

describe("tradersFileSchema", () => {
  it("requires at least one trader", () => {
    expect(tradersFileSchema.safeParse({ traders: [] }).success).toBe(false);
  });

  it("trims portfolio ids", () => {
    const parsed = tradersFileSchema.parse({
      traders: [{ portfolioId: "  abc  ", nickname: " A ", enabled: true }],
    });
    expect(parsed.traders[0]?.portfolioId).toBe("abc");
    expect(parsed.traders[0]?.nickname).toBe("A");
  });
});
