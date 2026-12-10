import { z } from "zod";

export const orderSideSchema = z.enum(["BUY", "SELL"]);
export const positionSideSchema = z.enum(["BOTH", "LONG", "SHORT"]);

export const monitorEventTypeSchema = z.enum([
  "ORDER_DISCOVERED",
  "ORDER_UPDATED",
  "ORDER_PARTIALLY_FILLED",
  "ORDER_FILLED",
  "POSITION_OPENED_INFERRED",
  "POSITION_INCREASED_INFERRED",
  "POSITION_REDUCED_INFERRED",
  "POSITION_CLOSED_INFERRED",
  "POSITION_REVERSED_INFERRED",
  "COLLECTOR_ERROR",
  "PARSER_SCHEMA_CHANGED",
]);

export const decimalStringSchema = z
  .string()
  .regex(/^-?\d+(\.\d+)?$/, "expected a decimal string, not a JavaScript number");

const nullableDecimal = decimalStringSchema.nullable();

export const publicTraderOrderSchema = z.object({
  source: z.literal("BINANCE_COPY_TRADING"),
  traderId: z.string().trim().min(1),
  orderId: z.string().trim().min(1),
  symbol: z.string().trim().min(1),
  side: orderSideSchema.nullable(),
  positionSide: positionSideSchema.nullable(),
  orderType: z.string().nullable(),
  status: z.string().nullable(),
  price: nullableDecimal,
  quantity: nullableDecimal,
  executedQuantity: nullableDecimal,
  avgPrice: nullableDecimal,
  realizedPnl: nullableDecimal,
  createdAt: z.number().int().nullable(),
  updatedAt: z.number().int().nullable(),
  raw: z.record(z.string(), z.unknown()),
});

export const traderConfigSchema = z.object({
  portfolioId: z.string().trim().min(1),
  nickname: z.string().trim().min(1),
  enabled: z.boolean(),
  pollIntervalMs: z.number().int().positive().optional(),
});

export const tradersFileSchema = z.object({
  traders: z.array(traderConfigSchema).min(1),
});

export const monitorEventSchema = z.object({
  traderId: z.string().trim().min(1),
  orderId: z.string().trim().min(1).nullable(),
  eventType: monitorEventTypeSchema,
  eventTimeExchange: z.number().int().nullable(),
  detectedAt: z.number().int(),
  payload: z.record(z.string(), z.unknown()),
});

export type OrderSide = z.infer<typeof orderSideSchema>;
export type PositionSide = z.infer<typeof positionSideSchema>;
export type MonitorEventType = z.infer<typeof monitorEventTypeSchema>;
export type PublicTraderOrder = z.infer<typeof publicTraderOrderSchema>;
export type TraderConfig = z.infer<typeof traderConfigSchema>;
export type TradersFile = z.infer<typeof tradersFileSchema>;
export type MonitorEvent = z.infer<typeof monitorEventSchema>;
