import type { MonitorEvent, PublicTraderOrder } from "@copypulse/contracts";
import { buildEventDedupeKey, hashOrderSnapshot, type OrderVersionSnapshot } from "./index";

export interface StoredOrderVersion {
  payloadHash: string;
}

export function snapshotOf(order: PublicTraderOrder): OrderVersionSnapshot {
  return {
    status: order.status,
    price: order.price,
    quantity: order.quantity,
    executedQuantity: order.executedQuantity,
    avgPrice: order.avgPrice,
    realizedPnl: order.realizedPnl,
    updatedAt: order.updatedAt,
  };
}

export function classifyOrder(input: {
  previous: StoredOrderVersion | null;
  order: PublicTraderOrder;
  detectedAt: number;
  confidence: "stable" | "fallback";
}): MonitorEvent[] {
  const payloadHash = hashOrderSnapshot(snapshotOf(input.order));
  if (input.previous?.payloadHash === payloadHash) return [];
  const eventType = input.previous ? "ORDER_UPDATED" : "ORDER_DISCOVERED";
  const dedupe = buildEventDedupeKey({
    traderId: input.order.traderId,
    orderId: input.confidence === "fallback" ? null : input.order.orderId,
    updatedAt: input.order.updatedAt,
    eventType,
    fallbackFingerprint: input.order.orderId,
  });
  return [
    {
      traderId: input.order.traderId,
      orderId: input.order.orderId,
      eventType,
      eventTimeExchange: input.order.updatedAt,
      detectedAt: input.detectedAt,
      payload: {
        dedupeKey: dedupe.key,
        dedupeConfidence: dedupe.confidence,
        orderConfidence: input.confidence,
        payloadHash,
        symbol: input.order.symbol,
        side: input.order.side,
        positionSide: input.order.positionSide,
        quantity: input.order.quantity,
        executedQuantity: input.order.executedQuantity,
        price: input.order.price,
        avgPrice: input.order.avgPrice,
        status: input.order.status,
      },
    },
  ];
}
