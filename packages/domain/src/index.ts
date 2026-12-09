import { createHash } from "node:crypto";

export interface OrderVersionSnapshot {
  status: string | null;
  price: string | null;
  quantity: string | null;
  executedQuantity: string | null;
  avgPrice: string | null;
  realizedPnl: string | null;
  updatedAt: number | null;
}

export function buildOrderKey(traderId: string, orderId: string): string {
  return JSON.stringify(["BINANCE_COPY_TRADING", traderId, orderId]);
}

export function hashOrderSnapshot(snapshot: OrderVersionSnapshot): string {
  return sha256(
    JSON.stringify([
      snapshot.status,
      snapshot.price,
      snapshot.quantity,
      snapshot.executedQuantity,
      snapshot.avgPrice,
      snapshot.realizedPnl,
      snapshot.updatedAt,
    ]),
  );
}

export function hashRawPayload(raw: string): string {
  return sha256(raw);
}

export function buildEventDedupeKey(input: {
  traderId: string;
  orderId: string | null;
  updatedAt: number | null;
  eventType: string;
  fallbackFingerprint?: string;
}): { key: string; confidence: "stable" | "fallback" } {
  if (input.orderId) {
    return {
      key: JSON.stringify([input.traderId, input.orderId, input.updatedAt, input.eventType]),
      confidence: "stable",
    };
  }
  return {
    key: JSON.stringify([
      input.traderId,
      "fallback",
      input.fallbackFingerprint ?? "",
      input.updatedAt,
      input.eventType,
    ]),
    confidence: "fallback",
  };
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
