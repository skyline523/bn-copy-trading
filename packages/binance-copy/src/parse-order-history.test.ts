import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildParserSchemaChangedEvent, parseOrderHistory } from "./parse-order-history";

const fixturePath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../fixtures/order-history/2026-12-09-public.json",
);
const fixture = readFileSync(fixturePath, "utf8");
const traderId = "5237550357789132545";

describe("parseOrderHistory", () => {
  it("maps the captured public response and keeps decimal strings", () => {
    const parsed = parseOrderHistory(fixture, traderId);
    expect(parsed.alerts).toEqual([]);
    expect(parsed.orders).toHaveLength(5);
    const first = parsed.orders[0];
    expect(first?.confidence).toBe("fallback");
    expect(first?.reason).toBe("missing-order-id");
    expect(first?.order.symbol).toBe("BTCUSDT");
    expect(first?.order.side).toBe("SELL");
    expect(first?.order.positionSide).toBe("SHORT");
    expect(first?.order.orderType).toBe("MARKET");
    expect(first?.order.status).toBeNull();
    expect(first?.order.price).toBeNull();
    expect(first?.order.quantity).toBeNull();
    expect(first?.order.executedQuantity).toBe("0.20500000");
    expect(first?.order.avgPrice).toBe("48746.40000000");
    expect(first?.order.realizedPnl).toBe("0.00000000");
    expect(first?.order.updatedAt).toBe(1796812804369);
    expect(first?.order.orderId).toBe(parseOrderHistory(fixture, traderId).orders[0]?.order.orderId);
    const changed = fixture.replace('"executedQty":0.20500000', '"executedQty":0.50000000');
    expect(parseOrderHistory(changed, traderId).orders[0]?.order.orderId).toBe(first?.order.orderId);
  });

  it("keeps the other records when one observed field is renamed", () => {
    const renamed = fixture.replace('"symbol":', '"instrument":');
    const parsed = parseOrderHistory(renamed, traderId);
    expect(parsed.orders).toHaveLength(4);
    expect(parsed.alerts).toHaveLength(1);
    expect(parsed.alerts[0]?.eventType).toBe("PARSER_SCHEMA_CHANGED");
    expect(parsed.alerts[0]?.rawText).toBe(renamed);
    const event = buildParserSchemaChangedEvent({
      traderId,
      detectedAt: 10,
      alert: parsed.alerts[0]!,
    });
    expect(event.eventType).toBe("PARSER_SCHEMA_CHANGED");
    expect(event.payload.rawText).toBe(renamed);
  });

  it("does not treat an upstream rejection as a schema change", () => {
    const rejected = readFileSync(
      join(dirname(fixturePath), "invalid-portfolio-400.json"),
      "utf8",
    );
    const parsed = parseOrderHistory(rejected, traderId);
    expect(parsed.orders).toEqual([]);
    expect(parsed.alerts).toEqual([]);
    expect(parsed.upstream?.success).toBe(false);
    expect(parsed.upstream?.message).toBe("illegal parameter");
  });

  it("alerts when the record list disappears", () => {
    const raw = '{"code":"000000","success":true,"data":{}}';
    const parsed = parseOrderHistory(raw, traderId);
    expect(parsed.orders).toEqual([]);
    expect(parsed.alerts[0]?.rawText).toBe(raw);
    expect(parsed.alerts[0]?.reason).toContain("data.list");
  });
});
