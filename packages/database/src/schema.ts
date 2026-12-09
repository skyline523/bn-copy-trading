import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const traders = sqliteTable("traders", {
  id: text("id").primaryKey(),
  portfolioId: text("portfolio_id").notNull().unique(),
  nickname: text("nickname").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull(),
  pollIntervalMs: integer("poll_interval_ms").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const rawSnapshots = sqliteTable("raw_snapshots", {
  id: text("id").primaryKey(),
  traderId: text("trader_id").notNull(),
  requestedAt: integer("requested_at").notNull(),
  receivedAt: integer("received_at").notNull(),
  statusCode: integer("status_code"),
  durationMs: integer("duration_ms"),
  payloadJson: text("payload_json"),
  payloadHash: text("payload_hash"),
  errorCode: text("error_code"),
});

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    traderId: text("trader_id").notNull(),
    sourceOrderId: text("source_order_id").notNull(),
    symbol: text("symbol").notNull(),
    side: text("side"),
    positionSide: text("position_side"),
    status: text("status"),
    quantity: text("quantity"),
    executedQuantity: text("executed_quantity"),
    price: text("price"),
    avgPrice: text("avg_price"),
    realizedPnl: text("realized_pnl"),
    createdAtExchange: integer("created_at_exchange"),
    updatedAtExchange: integer("updated_at_exchange"),
    payloadHash: text("payload_hash").notNull(),
    rawJson: text("raw_json").notNull(),
    firstSeenAt: integer("first_seen_at").notNull(),
    lastSeenAt: integer("last_seen_at").notNull(),
  },
  (table) => [
    uniqueIndex("orders_trader_source_order_unique").on(table.traderId, table.sourceOrderId),
  ],
);

export const monitorEvents = sqliteTable("monitor_events", {
  id: text("id").primaryKey(),
  traderId: text("trader_id").notNull(),
  orderId: text("order_id"),
  eventType: text("event_type").notNull(),
  eventTimeExchange: integer("event_time_exchange"),
  detectedAt: integer("detected_at").notNull(),
  payloadJson: text("payload_json").notNull(),
  dedupeKey: text("dedupe_key").notNull().unique(),
});

export const collectorMetrics = sqliteTable("collector_metrics", {
  id: text("id").primaryKey(),
  traderId: text("trader_id").notNull(),
  requestStartedAt: integer("request_started_at").notNull(),
  responseReceivedAt: integer("response_received_at"),
  statusCode: integer("status_code"),
  durationMs: integer("duration_ms"),
  recordCount: integer("record_count"),
  latestExchangeTime: integer("latest_exchange_time"),
  errorType: text("error_type"),
  backoffMs: integer("backoff_ms"),
  createdAt: integer("created_at").notNull(),
});
