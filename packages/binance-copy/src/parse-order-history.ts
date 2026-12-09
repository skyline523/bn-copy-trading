import { createHash } from "node:crypto";
import {
  positionSideSchema,
  publicTraderOrderSchema,
  orderSideSchema,
  type MonitorEvent,
  type PublicTraderOrder,
} from "@copypulse/contracts";
import { parseJsonPreserveDecimals } from "./json-decimals";

export const OBSERVED_RECORD_KEYS = [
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

export interface MappedPublicOrder {
  order: PublicTraderOrder;
  confidence: "fallback";
  reason: "missing-order-id";
}

export interface SchemaAlert {
  eventType: "PARSER_SCHEMA_CHANGED";
  reason: string;
  rawText: string;
  index: number | null;
}

export interface OrderHistoryParse {
  rawText: string;
  orders: MappedPublicOrder[];
  alerts: SchemaAlert[];
  upstream: { code: string | null; message: string | null; success: boolean | null } | null;
}

export function parseOrderHistory(rawText: string, traderId: string): OrderHistoryParse {
  let body: unknown;
  try {
    body = parseJsonPreserveDecimals(rawText);
  } catch {
    return {
      rawText,
      orders: [],
      alerts: [alert(rawText, "Response is not JSON.", null)],
      upstream: null,
    };
  }

  if (!isRecord(body)) {
    return {
      rawText,
      orders: [],
      alerts: [alert(rawText, "Response is not an object.", null)],
      upstream: null,
    };
  }

  const upstream = {
    code: typeof body.code === "string" ? body.code : null,
    message: typeof body.message === "string" ? body.message : null,
    success: typeof body.success === "boolean" ? body.success : null,
  };
  if (upstream.success === false) {
    return { rawText, orders: [], alerts: [], upstream };
  }

  const data = body.data;
  if (!isRecord(data) || !Array.isArray(data.list)) {
    return {
      rawText,
      orders: [],
      alerts: [alert(rawText, "Response has no data.list array.", null)],
      upstream,
    };
  }

  const orders: MappedPublicOrder[] = [];
  const alerts: SchemaAlert[] = [];
  data.list.forEach((record, index) => {
    const mapped = mapRecord(record, traderId);
    if (mapped.ok) orders.push(mapped.value);
    else alerts.push(alert(rawText, mapped.reason, index));
  });
  return { rawText, orders, alerts, upstream };
}

export function buildParserSchemaChangedEvent(input: {
  traderId: string;
  detectedAt: number;
  alert: SchemaAlert;
}): MonitorEvent {
  return {
    traderId: input.traderId,
    orderId: null,
    eventType: "PARSER_SCHEMA_CHANGED",
    eventTimeExchange: null,
    detectedAt: input.detectedAt,
    payload: {
      reason: input.alert.reason,
      index: input.alert.index,
      rawText: input.alert.rawText,
    },
  };
}

function mapRecord(
  record: unknown,
  traderId: string,
): { ok: true; value: MappedPublicOrder } | { ok: false; reason: string } {
  if (!isRecord(record)) return { ok: false, reason: "Order record is not an object." };
  for (const key of OBSERVED_RECORD_KEYS) {
    if (!(key in record)) return { ok: false, reason: `Order record is missing ${key}.` };
  }
  for (const key of STRING_KEYS) {
    if (typeof record[key] !== "string") return { ok: false, reason: `${key} is not a string.` };
  }
  for (const key of DECIMAL_KEYS) {
    if (typeof record[key] !== "string" || !/^-?\d+(\.\d+)?$/.test(record[key])) {
      return { ok: false, reason: `${key} is not a decimal string.` };
    }
  }
  const orderTime = integerField(record.orderTime);
  const orderUpdateTime = integerField(record.orderUpdateTime);
  if (orderTime === null || orderUpdateTime === null) {
    return { ok: false, reason: "Order time is not an integer." };
  }

  const side = orderSideSchema.safeParse(record.side);
  const positionSide = positionSideSchema.safeParse(record.positionSide);
  if (!side.success) return { ok: false, reason: "side is outside BUY/SELL." };
  if (!positionSide.success) {
    return { ok: false, reason: "positionSide is outside BOTH/LONG/SHORT." };
  }

  const order = publicTraderOrderSchema.parse({
    source: "BINANCE_COPY_TRADING",
    traderId,
    orderId: fallbackOrderId(record),
    symbol: record.symbol,
    side: side.data,
    positionSide: positionSide.data,
    orderType: record.type,
    status: null,
    price: null,
    quantity: null,
    executedQuantity: record.executedQty,
    avgPrice: record.avgPrice,
    realizedPnl: record.totalPnl,
    createdAt: orderTime,
    updatedAt: orderUpdateTime,
    raw: record,
  });
  return { ok: true, value: { order, confidence: "fallback", reason: "missing-order-id" } };
}

function fallbackOrderId(record: Record<string, unknown>): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        record.symbol,
        record.side,
        record.positionSide,
        record.type,
        record.executedQty,
        record.avgPrice,
        record.totalPnl,
        record.orderTime,
        record.orderUpdateTime,
      ]),
    )
    .digest("hex");
}

function integerField(value: unknown): number | null {
  if (typeof value !== "string" || !/^-?\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function alert(rawText: string, reason: string, index: number | null): SchemaAlert {
  return { eventType: "PARSER_SCHEMA_CHANGED", reason, rawText, index };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
