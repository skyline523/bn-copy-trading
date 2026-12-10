import { afterEach, describe, expect, it } from "vitest";
import { handleApi } from "../../server/api-router.js";

const fixture = JSON.stringify({
  code: "000000",
  data: {
    list: [
      {
        symbol: "BTCUSDT",
        baseAsset: "BTC",
        quoteAsset: "USDT",
        side: "BUY",
        type: "MARKET",
        positionSide: "SHORT",
        executedQty: 1.5,
        avgPrice: 100.25,
        totalPnl: 0,
        orderUpdateTime: 1_700_000_000_000,
        orderTime: 1_700_000_000_000,
      },
    ],
  },
});

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("handleApi", () => {
  it("reads a public Binance order into /api/events", async () => {
    globalThis.fetch = async (input) => {
      if (String(input).includes("binance.com")) return new Response(fixture, { status: 200 });
      throw new Error(String(input));
    };
    const response = await handleApi(
      new Request(
        "http://local/api/events?portfolioId=5237550357789132545&nickname=500u",
      ),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as Array<{ payload: { symbol: string; executedQuantity: string } }>;
    expect(body[0]?.payload.symbol).toBe("BTCUSDT");
    expect(body[0]?.payload.executedQuantity).toBe("1.5");
  });

  it("answers the collector and trader routes with JSON", async () => {
    const status = await handleApi(new Request("http://local/api/collector/status"));
    const traders = await handleApi(new Request("http://local/api/traders"));
    const orders = await handleApi(new Request("http://local/api/copy/orders"));
    expect(status.status).toBe(200);
    expect((await status.json()) as { mode: string }).toMatchObject({ mode: "binance-public" });
    expect(traders.status).toBe(200);
    expect(await traders.json()).toMatchObject({ persistence: "browser" });
    expect(orders.status).toBe(200);
    expect(await orders.json()).toEqual([]);
  });
});
