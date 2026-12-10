import { describe, expect, it } from "vitest";
import { buildEventDedupeKey, buildOrderKey, hashOrderSnapshot, hashRawPayload } from "./index";

const snapshot = {
  status: "NEW",
  price: "100",
  quantity: "1",
  executedQuantity: "0",
  avgPrice: null,
  realizedPnl: null,
  updatedAt: 10,
};

describe("order identity", () => {
  it("keeps the same key for the same trader and order", () => {
    expect(buildOrderKey("t1", "o1")).toBe(buildOrderKey("t1", "o1"));
    expect(buildOrderKey("t1", "o1")).not.toBe(buildOrderKey("t2", "o1"));
  });

  it("changes the version hash only when a material field changes", () => {
    const filled = hashOrderSnapshot({ ...snapshot, status: "FILLED", executedQuantity: "1" });
    expect(hashOrderSnapshot(snapshot)).toBe(hashOrderSnapshot({ ...snapshot }));
    expect(hashOrderSnapshot(snapshot)).not.toBe(filled);
  });

  it("hashes raw payload bytes without reordering them", () => {
    expect(hashRawPayload('{"b":1,"a":2}')).not.toBe(hashRawPayload('{"a":2,"b":1}'));
    expect(hashRawPayload("same")).toBe(hashRawPayload("same"));
  });
});

describe("buildEventDedupeKey", () => {
  it("uses a stable key when the order id exists", () => {
    const first = buildEventDedupeKey({
      traderId: "t1",
      orderId: "o1",
      updatedAt: 10,
      eventType: "ORDER_UPDATED",
    });
    const second = buildEventDedupeKey({
      traderId: "t1",
      orderId: "o1",
      updatedAt: 10,
      eventType: "ORDER_UPDATED",
    });
    expect(first).toEqual(second);
    expect(first.confidence).toBe("stable");
  });

  it("marks a missing order id as a low-confidence fallback", () => {
    const key = buildEventDedupeKey({
      traderId: "t1",
      orderId: null,
      updatedAt: 10,
      eventType: "ORDER_DISCOVERED",
      fallbackFingerprint: "btc-buy",
    });
    expect(key.confidence).toBe("fallback");
    expect(key.key).toContain("fallback");
  });
});
