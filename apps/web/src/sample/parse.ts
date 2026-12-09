import { stableHash } from "./hash";
import { parseJsonPreserveDecimals } from "./json-decimals";

const OBSERVED_RECORD_KEYS = [
  "avgPrice",
  "baseAsset",
  "executedQty",
  "orderTime",
  "orderUpdateTime",
  "positionSide",
  "quoteAsset",
  "side",
  "symbol",
  "totalPnl",
  "type",
] as const;

const STRING_KEYS = ["baseAsset", "quoteAsset", "positionSide", "side", "symbol", "type"] as const;
const DECIMAL_KEYS = ["avgPrice", "executedQty", "totalPnl"] as const;

export interface SampleOrder {
  traderId: string;
  orderId: string;
  symbol: string;
  side: "BUY" | "SELL" | null;
  positionSide: "LONG" | "SHORT" | "BOTH" | null;
  orderType: string | null;
  status: null;
  price: null;
  quantity: null;
  executedQuantity: string | null;
  avgPrice: string | null;
  realizedPnl: string | null;
  createdAt: number | null;
  updatedAt: number | null;
}

export interface SampleMappedOrder {
  order: SampleOrder;
  confidence: "fallback";
  reason: "missing-order-id";
}

export function parseOrderHistory(
  rawText: string,
  traderId: string,
): { orders: SampleMappedOrder[] } {
  const body = parseJsonPreserveDecimals(rawText);
  if (!isRecord(body) || !isRecord(body.data) || !Array.isArray(body.data.list)) {
    return { orders: [] };
  }
  const orders: SampleMappedOrder[] = [];
  for (const record of body.data.list) {
    const mapped = mapRecord(record, traderId);
    if (mapped) orders.push(mapped);
  }
  return { orders };
}

function mapRecord(record: unknown, traderId: string): SampleMappedOrder | null {
  if (!isRecord(record)) return null;
  for (const key of OBSERVED_RECORD_KEYS) {
    if (!(key in record)) return null;
  }
  for (const key of STRING_KEYS) {
    if (typeof record[key] !== "string") return null;
  }
  for (const key of DECIMAL_KEYS) {
    if (typeof record[key] !== "string" || !/^-?\d+(\.\d+)?$/.test(record[key])) return null;
  }
  const orderTime = integerField(record.orderTime);
  const orderUpdateTime = integerField(record.orderUpdateTime);
  const side = record.side === "BUY" || record.side === "SELL" ? record.side : null;
  const positionSide =
    record.positionSide === "LONG" || record.positionSide === "SHORT" || record.positionSide === "BOTH"
      ? record.positionSide
      : null;
  const symbol = record.symbol;
  const orderType = record.type;
  const executedQuantity = record.executedQty;
  const avgPrice = record.avgPrice;
  const realizedPnl = record.totalPnl;
  if (
    orderTime === null ||
    orderUpdateTime === null ||
    side === null ||
    positionSide === null ||
    typeof symbol !== "string" ||
    typeof orderType !== "string" ||
    typeof executedQuantity !== "string" ||
    typeof avgPrice !== "string" ||
    typeof realizedPnl !== "string"
  ) {
    return null;
  }
  return {
    confidence: "fallback",
    reason: "missing-order-id",
    order: {
      traderId,
      orderId: stableHash(
        JSON.stringify([
          symbol,
          side,
          positionSide,
          orderType,
          executedQuantity,
          avgPrice,
          realizedPnl,
          record.orderTime,
          record.orderUpdateTime,
        ]),
      ),
      symbol,
      side,
      positionSide,
      orderType,
      status: null,
      price: null,
      quantity: null,
      executedQuantity,
      avgPrice,
      realizedPnl,
      createdAt: orderTime,
      updatedAt: orderUpdateTime,
    },
  };
}

function integerField(value: unknown): number | null {
  if (typeof value !== "string" || !/^-?\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
