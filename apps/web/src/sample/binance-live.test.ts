import { describe, expect, it } from "vitest";
import { readTraderOrders } from "./binance-live";

describe("readTraderOrders", () => {
  it("rejects a non-numeric portfolio id before calling Binance", async () => {
    const result = await readTraderOrders("not-an-id", async () => {
      throw new Error("should not fetch");
    });
    expect(result.ok).toBe(false);
    expect(result.statusCode).toBe(400);
  });
});