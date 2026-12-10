import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { MonitorEvent, PublicTraderOrder } from "@copypulse/contracts";
import { classifyOrder } from "@copypulse/domain/classify";
import { hashRawPayload } from "@copypulse/domain";
import { comparePositionSnapshots, inferPositions } from "@copypulse/domain/position";
import { evaluateRisk } from "@copypulse/domain/risk";
import { buildParserSchemaChangedEvent } from "@copypulse/binance-copy";

const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export interface TraderRow {
  id: string;
  portfolioId: string;
  nickname: string;
  enabled: boolean;
  pollIntervalMs: number;
  createdAt: number;
  updatedAt: number;
}

export interface CopySettings {
  killSwitch: boolean;
  tradingEnabled: boolean;
  mode: "simulation" | "testnet";
  symbolWhitelist: string[];
  maxPosition: string;
  maxLeverage: number;
  maxOrderQty: string;
  dailyLossLimit: string;
  maxOpenPositions: number;
  enabledTraderIds: string[];
  updatedAt: number;
}

export interface CycleInput {
  traderId: string;
  requestedAt: number;
  receivedAt: number;
  detectedAt: number;
  statusCode: number | null;
  durationMs: number | null;
  bodyText: string | null;
  orders: Array<{ order: PublicTraderOrder; confidence: "stable" | "fallback" }>;
  alerts: Array<{ reason: string; index: number | null; rawText: string }>;
  errorCode: string | null;
  recordCount: number;
  latestExchangeTime: number | null;
  failBeforeCommit?: boolean;
}

export interface CopyAudit {
  id: string;
  signalKey: string;
  traderId: string;
  symbol: string;
  side: string | null;
  quantity: string | null;
  status: string;
  decisionJson: string;
  createdAt: number;
}

const defaultSettings = (): CopySettings => ({
  killSwitch: false,
  tradingEnabled: false,
  mode: "simulation",
  symbolWhitelist: [],
  maxPosition: "1",
  maxLeverage: 1,
  maxOrderQty: "0.01",
  dailyLossLimit: "10",
  maxOpenPositions: 1,
  enabledTraderIds: [],
  updatedAt: 0,
});

export function createStore(database: DatabaseSync) {
  database.exec("PRAGMA foreign_keys = ON");

  return {
    listTraders(): TraderRow[] {
      return database
        .prepare(
          "SELECT id, portfolio_id, nickname, enabled, poll_interval_ms, created_at, updated_at FROM traders ORDER BY created_at",
        )
        .all()
        .map(mapTrader);
    },
    upsertTrader(input: {
      portfolioId: string;
      nickname: string;
      enabled: boolean;
      pollIntervalMs: number;
      now: number;
    }): TraderRow {
      const existing = database
        .prepare("SELECT id FROM traders WHERE portfolio_id = ?")
        .get(input.portfolioId) as { id: string } | undefined;
      const id = existing?.id ?? randomUUID();
      if (existing) {
        database
          .prepare(
            "UPDATE traders SET nickname = ?, enabled = ?, poll_interval_ms = ?, updated_at = ? WHERE id = ?",
          )
          .run(input.nickname, input.enabled ? 1 : 0, input.pollIntervalMs, input.now, id);
      } else {
        database
          .prepare(
            "INSERT INTO traders (id, portfolio_id, nickname, enabled, poll_interval_ms, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
          )
          .run(
            id,
            input.portfolioId,
            input.nickname,
            input.enabled ? 1 : 0,
            input.pollIntervalMs,
            input.now,
            input.now,
          );
      }
      return this.getTrader(id)!;
    },
    getTrader(id: string): TraderRow | null {
      const row = database
        .prepare(
          "SELECT id, portfolio_id, nickname, enabled, poll_interval_ms, created_at, updated_at FROM traders WHERE id = ?",
        )
        .get(id);
      return row ? mapTrader(row) : null;
    },
    updateTrader(
      id: string,
      patch: { nickname?: string; enabled?: boolean; pollIntervalMs?: number; now: number },
    ): TraderRow | null {
      const current = this.getTrader(id);
      if (!current) return null;
      database
        .prepare(
          "UPDATE traders SET nickname = ?, enabled = ?, poll_interval_ms = ?, updated_at = ? WHERE id = ?",
        )
        .run(
          patch.nickname ?? current.nickname,
          (patch.enabled ?? current.enabled) ? 1 : 0,
          patch.pollIntervalMs ?? current.pollIntervalMs,
          patch.now,
          id,
        );
      return this.getTrader(id);
    },
    deleteTrader(id: string): boolean {
      const result = database.prepare("DELETE FROM traders WHERE id = ?").run(id);
      return Number(result.changes) > 0;
    },
    applyCycle(input: CycleInput): { events: MonitorEvent[] } {
      database.exec("BEGIN IMMEDIATE");
      try {
        const events = collectEvents(database, input);
        database
          .prepare(
            `INSERT INTO raw_snapshots (
              id, trader_id, requested_at, received_at, status_code, duration_ms, payload_json, payload_hash, error_code
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            randomUUID(),
            input.traderId,
            input.requestedAt,
            input.receivedAt,
            input.statusCode,
            input.durationMs,
            input.bodyText,
            input.bodyText === null ? null : hashRawPayload(input.bodyText),
            input.errorCode,
          );
        database
          .prepare(
            `INSERT INTO collector_metrics (
              id, trader_id, request_started_at, response_received_at, status_code, duration_ms,
              record_count, latest_exchange_time, error_type, backoff_ms, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            randomUUID(),
            input.traderId,
            input.requestedAt,
            input.receivedAt,
            input.statusCode,
            input.durationMs,
            input.recordCount,
            input.latestExchangeTime,
            input.errorCode,
            null,
            input.detectedAt,
          );
        const kept: MonitorEvent[] = [];
        for (const event of events) {
          const dedupeKey = String(event.payload.dedupeKey);
          const inserted = database
            .prepare(
              `INSERT OR IGNORE INTO monitor_events (
                id, trader_id, order_id, event_type, event_time_exchange, detected_at, payload_json, dedupe_key
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
              randomUUID(),
              event.traderId,
              event.orderId,
              event.eventType,
              event.eventTimeExchange,
              event.detectedAt,
              JSON.stringify(event.payload),
              dedupeKey,
            );
          if (Number(inserted.changes) === 0) continue;
          kept.push(event);
          maybeCopy(database, event, input.detectedAt);
        }
        database
          .prepare("DELETE FROM raw_snapshots WHERE requested_at < ?")
          .run(input.detectedAt - RETENTION_MS);
        if (input.failBeforeCommit) throw new Error("forced rollback");
        database.exec("COMMIT");
        return { events: kept };
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
    listEvents(filter: {
      traderId?: string;
      symbol?: string;
      eventType?: string;
      since?: number;
      until?: number;
      limit: number;
      offset: number;
    }): MonitorEvent[] {
      const symbol = likeSymbol(filter.symbol);
      return database
        .prepare(
          `SELECT trader_id, order_id, event_type, event_time_exchange, detected_at, payload_json
           FROM monitor_events
           WHERE (? IS NULL OR trader_id = ?)
             AND (? IS NULL OR event_type = ?)
             AND (? IS NULL OR detected_at >= ?)
             AND (? IS NULL OR detected_at <= ?)
             AND (? IS NULL OR UPPER(json_extract(payload_json, '$.symbol')) LIKE ?)
           ORDER BY detected_at DESC
           LIMIT ? OFFSET ?`,
        )
        .all(
          filter.traderId ?? null,
          filter.traderId ?? null,
          filter.eventType ?? null,
          filter.eventType ?? null,
          filter.since ?? null,
          filter.since ?? null,
          filter.until ?? null,
          filter.until ?? null,
          symbol,
          symbol,
          filter.limit,
          filter.offset,
        )
        .map((row) => {
          const record = row as Record<string, unknown>;
          return {
            traderId: String(record.trader_id),
            orderId: record.order_id === null ? null : String(record.order_id),
            eventType: String(record.event_type) as MonitorEvent["eventType"],
            eventTimeExchange:
              record.event_time_exchange === null ? null : Number(record.event_time_exchange),
            detectedAt: Number(record.detected_at),
            payload: JSON.parse(String(record.payload_json)) as Record<string, unknown>,
          };
        });
    },
    listOrders(filter: {
      traderId?: string;
      symbol?: string;
      since?: number;
      until?: number;
      limit: number;
      offset: number;
    }) {
      const symbol = likeSymbol(filter.symbol);
      return database
        .prepare(
          `SELECT trader_id, source_order_id, symbol, side, position_side, status, quantity,
                  executed_quantity, price, avg_price, updated_at_exchange
           FROM orders
           WHERE (? IS NULL OR updated_at_exchange >= ?)
             AND (? IS NULL OR updated_at_exchange <= ?)
             AND (? IS NULL OR trader_id = ?)
             AND (? IS NULL OR UPPER(symbol) LIKE ?)
           ORDER BY updated_at_exchange DESC
           LIMIT ? OFFSET ?`,
        )
        .all(
          filter.since ?? null,
          filter.since ?? null,
          filter.until ?? null,
          filter.until ?? null,
          filter.traderId ?? null,
          filter.traderId ?? null,
          symbol,
          symbol,
          filter.limit,
          filter.offset,
        );
    },
    listFills() {
      return database
        .prepare(
          `SELECT trader_id, symbol, side, position_side, executed_quantity, updated_at_exchange
           FROM orders ORDER BY updated_at_exchange`,
        )
        .all();
    },
    metrics(since: number) {
      const rows = database
        .prepare(
          `SELECT duration_ms, error_type, record_count, request_started_at
           FROM collector_metrics WHERE request_started_at >= ?`,
        )
        .all(since) as Array<Record<string, unknown>>;
      const durations = rows
        .map((row) => row.duration_ms)
        .filter((value): value is number => typeof value === "number");
      const errors = rows.filter((row) => row.error_type !== null).length;
      return {
        samples: rows.length,
        errors,
        successRate: rows.length === 0 ? null : (rows.length - errors) / rows.length,
        errorRate: rows.length === 0 ? null : errors / rows.length,
        durations,
        recentEvents: Number(
          (
            database
              .prepare("SELECT COUNT(*) AS count FROM monitor_events WHERE detected_at >= ?")
              .get(since) as { count: number }
          ).count,
        ),
      };
    },
    latestSuccess(): number | null {
      const row = database
        .prepare(
          "SELECT MAX(response_received_at) AS value FROM collector_metrics WHERE error_type IS NULL",
        )
        .get() as { value: number | null };
      return row.value;
    },
    latestError(): { code: string; at: number } | null {
      const row = database
        .prepare(
          `SELECT error_type, created_at FROM collector_metrics
           WHERE error_type IS NOT NULL ORDER BY created_at DESC LIMIT 1`,
        )
        .get() as { error_type: string; created_at: number } | undefined;
      return row ? { code: String(row.error_type), at: Number(row.created_at) } : null;
    },
    activityByTrader(): Record<
      string,
      { lastSuccessAt: number | null; lastError: string | null; lastEventAt: number | null }
    > {
      const success = database
        .prepare(
          `SELECT trader_id, MAX(response_received_at) AS value
           FROM collector_metrics WHERE error_type IS NULL GROUP BY trader_id`,
        )
        .all() as Array<{ trader_id: string; value: number | null }>;
      const errors = database
        .prepare(
          `SELECT trader_id, error_type FROM collector_metrics
           WHERE error_type IS NOT NULL ORDER BY created_at DESC`,
        )
        .all() as Array<{ trader_id: string; error_type: string }>;
      const events = database
        .prepare(
          `SELECT trader_id, MAX(detected_at) AS value FROM monitor_events GROUP BY trader_id`,
        )
        .all() as Array<{ trader_id: string; value: number }>;
      const activity: Record<
        string,
        { lastSuccessAt: number | null; lastError: string | null; lastEventAt: number | null }
      > = {};
      const ensure = (id: string) => {
        activity[id] ??= { lastSuccessAt: null, lastError: null, lastEventAt: null };
        return activity[id]!;
      };
      for (const row of success) ensure(String(row.trader_id)).lastSuccessAt = row.value;
      for (const row of errors) {
        const slot = ensure(String(row.trader_id));
        if (slot.lastError === null) slot.lastError = String(row.error_type);
      }
      for (const row of events) ensure(String(row.trader_id)).lastEventAt = Number(row.value);
      return activity;
    },
    inferredPositions() {
      return inferPositions(
        (this.listFills() as Array<Record<string, unknown>>).map((record) => ({
          traderId: String(record.trader_id),
          symbol: String(record.symbol),
          side: record.side === "BUY" || record.side === "SELL" ? record.side : null,
          positionSide:
            record.position_side === "LONG" ||
            record.position_side === "SHORT" ||
            record.position_side === "BOTH"
              ? record.position_side
              : null,
          executedQuantity:
            record.executed_quantity === null ? null : String(record.executed_quantity),
          updatedAt:
            record.updated_at_exchange === null ? null : Number(record.updated_at_exchange),
        })),
      );
    },
    recordPositionDiffs(
      reported: Array<{ traderId: string; symbol: string; positionSide: string; quantity: string }>,
      now: number,
    ) {
      const differences = comparePositionSnapshots(this.inferredPositions(), reported);
      const insert = database.prepare(
        `INSERT INTO position_diffs (id, diff_key, inferred, reported, created_at) VALUES (?, ?, ?, ?, ?)`,
      );
      for (const diff of differences) {
        insert.run(randomUUID(), diff.key, diff.inferred, diff.reported, now);
      }
      return differences;
    },
    listPositionDiffs() {
      return (
        database
          .prepare(
            `SELECT diff_key, inferred, reported, created_at FROM position_diffs ORDER BY created_at DESC`,
          )
          .all() as Array<Record<string, unknown>>
      ).map((row) => ({
        key: String(row.diff_key),
        inferred: String(row.inferred),
        reported: String(row.reported),
        createdAt: Number(row.created_at),
      }));
    },
    getCopySettings(): CopySettings {
      const row = database.prepare("SELECT * FROM copy_settings WHERE id = 'default'").get() as
        Record<string, unknown> | undefined;
      const enabled = database
        .prepare("SELECT trader_id FROM copy_traders WHERE enabled = 1")
        .all() as Array<{ trader_id: string }>;
      if (!row)
        return { ...defaultSettings(), enabledTraderIds: enabled.map((item) => item.trader_id) };
      return {
        killSwitch: Number(row.kill_switch) === 1,
        tradingEnabled: Number(row.trading_enabled) === 1,
        mode: row.mode === "testnet" ? "testnet" : "simulation",
        symbolWhitelist: JSON.parse(String(row.symbol_whitelist)) as string[],
        maxPosition: String(row.max_position),
        maxLeverage: Number(row.max_leverage),
        maxOrderQty: String(row.max_order_qty),
        dailyLossLimit: String(row.daily_loss_limit),
        maxOpenPositions: Number(row.max_open_positions),
        enabledTraderIds: enabled.map((item) => item.trader_id),
        updatedAt: Number(row.updated_at),
      };
    },
    saveCopySettings(settings: CopySettings): CopySettings {
      database
        .prepare(
          `INSERT INTO copy_settings (
            id, kill_switch, trading_enabled, mode, symbol_whitelist, max_position, max_leverage,
            max_order_qty, daily_loss_limit, max_open_positions, updated_at
          ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            kill_switch = excluded.kill_switch,
            trading_enabled = excluded.trading_enabled,
            mode = excluded.mode,
            symbol_whitelist = excluded.symbol_whitelist,
            max_position = excluded.max_position,
            max_leverage = excluded.max_leverage,
            max_order_qty = excluded.max_order_qty,
            daily_loss_limit = excluded.daily_loss_limit,
            max_open_positions = excluded.max_open_positions,
            updated_at = excluded.updated_at`,
        )
        .run(
          settings.killSwitch ? 1 : 0,
          settings.tradingEnabled ? 1 : 0,
          settings.mode,
          JSON.stringify(settings.symbolWhitelist),
          settings.maxPosition,
          settings.maxLeverage,
          settings.maxOrderQty,
          settings.dailyLossLimit,
          settings.maxOpenPositions,
          settings.updatedAt,
        );
      database.prepare("DELETE FROM copy_traders").run();
      const insert = database.prepare(
        "INSERT INTO copy_traders (trader_id, enabled) VALUES (?, 1)",
      );
      for (const traderId of settings.enabledTraderIds) insert.run(traderId);
      return this.getCopySettings();
    },
    listCopyOrders(): CopyAudit[] {
      return (
        database
          .prepare(
            "SELECT id, signal_key, trader_id, symbol, side, quantity, status, decision_json, created_at FROM copy_orders ORDER BY created_at DESC",
          )
          .all() as Array<Record<string, unknown>>
      ).map((row) => ({
        id: String(row.id),
        signalKey: String(row.signal_key),
        traderId: String(row.trader_id),
        symbol: String(row.symbol),
        side: row.side === null ? null : String(row.side),
        quantity: row.quantity === null ? null : String(row.quantity),
        status: String(row.status),
        decisionJson: String(row.decision_json),
        createdAt: Number(row.created_at),
      }));
    },
    acquireLock(owner: string, now: number): boolean {
      const existing = database
        .prepare("SELECT owner FROM collector_lock WHERE id = 'singleton'")
        .get() as { owner: string } | undefined;
      if (existing && existing.owner !== owner) return false;
      database
        .prepare(
          `INSERT INTO collector_lock (id, owner, acquired_at) VALUES ('singleton', ?, ?)
           ON CONFLICT(id) DO UPDATE SET owner = excluded.owner, acquired_at = excluded.acquired_at`,
        )
        .run(owner, now);
      return true;
    },
    releaseLock(owner: string): void {
      database
        .prepare("DELETE FROM collector_lock WHERE id = 'singleton' AND owner = ?")
        .run(owner);
    },
  };
}

function collectEvents(database: DatabaseSync, input: CycleInput): MonitorEvent[] {
  const events: MonitorEvent[] = [];
  for (const item of input.orders) {
    const previous = database
      .prepare("SELECT payload_hash FROM orders WHERE trader_id = ? AND source_order_id = ?")
      .get(input.traderId, item.order.orderId) as { payload_hash: string } | undefined;
    const classified = classifyOrder({
      previous: previous ? { payloadHash: previous.payload_hash } : null,
      order: item.order,
      detectedAt: input.detectedAt,
      confidence: item.confidence,
    });
    const payloadHash = String(classified[0]?.payload.payloadHash ?? previous?.payload_hash ?? "");
    if (previous) {
      database
        .prepare(
          `UPDATE orders SET symbol = ?, side = ?, position_side = ?, status = ?, quantity = ?,
            executed_quantity = ?, price = ?, avg_price = ?, realized_pnl = ?, updated_at_exchange = ?,
            payload_hash = ?, raw_json = ?, last_seen_at = ? WHERE trader_id = ? AND source_order_id = ?`,
        )
        .run(
          item.order.symbol,
          item.order.side,
          item.order.positionSide,
          item.order.status,
          item.order.quantity,
          item.order.executedQuantity,
          item.order.price,
          item.order.avgPrice,
          item.order.realizedPnl,
          item.order.updatedAt,
          payloadHash,
          JSON.stringify(item.order.raw),
          input.detectedAt,
          input.traderId,
          item.order.orderId,
        );
    } else {
      database
        .prepare(
          `INSERT INTO orders (
            id, trader_id, source_order_id, symbol, side, position_side, status, quantity,
            executed_quantity, price, avg_price, realized_pnl, created_at_exchange, updated_at_exchange,
            payload_hash, raw_json, first_seen_at, last_seen_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          randomUUID(),
          input.traderId,
          item.order.orderId,
          item.order.symbol,
          item.order.side,
          item.order.positionSide,
          item.order.status,
          item.order.quantity,
          item.order.executedQuantity,
          item.order.price,
          item.order.avgPrice,
          item.order.realizedPnl,
          item.order.createdAt,
          item.order.updatedAt,
          payloadHash,
          JSON.stringify(item.order.raw),
          input.detectedAt,
          input.detectedAt,
        );
    }
    events.push(...classified);
  }
  for (const alert of input.alerts) {
    const event = buildParserSchemaChangedEvent({
      traderId: input.traderId,
      detectedAt: input.detectedAt,
      alert: { eventType: "PARSER_SCHEMA_CHANGED", ...alert },
    });
    event.payload.dedupeKey = hashRawPayload(
      `${input.traderId}|${alert.reason}|${alert.index ?? ""}|${alert.rawText}`,
    );
    events.push(event);
  }
  return events;
}

function maybeCopy(database: DatabaseSync, event: MonitorEvent, now: number): void {
  if (event.eventType !== "ORDER_DISCOVERED" && event.eventType !== "ORDER_UPDATED") return;
  const settingsRow = database.prepare("SELECT * FROM copy_settings WHERE id = 'default'").get() as
    Record<string, unknown> | undefined;
  const traderEnabled = database
    .prepare("SELECT enabled FROM copy_traders WHERE trader_id = ?")
    .get(event.traderId) as { enabled: number } | undefined;
  const symbol = String(event.payload.symbol ?? "");
  const quantityValue = event.payload.executedQuantity;
  const quantity = typeof quantityValue === "string" ? quantityValue : null;
  const whitelist = settingsRow
    ? (JSON.parse(String(settingsRow.symbol_whitelist)) as string[])
    : [];
  const openRow = database
    .prepare("SELECT COUNT(*) AS count FROM copy_orders WHERE status = 'SIMULATED'")
    .get() as { count: number };
  const decision = evaluateRisk({
    killSwitch: settingsRow ? Number(settingsRow.kill_switch) === 1 : false,
    tradingEnabled: settingsRow ? Number(settingsRow.trading_enabled) === 1 : false,
    traderEnabled: traderEnabled?.enabled === 1,
    symbol,
    whitelist,
    quantity,
    maxOrderQty: settingsRow ? String(settingsRow.max_order_qty) : "0.01",
    openPositions: Number(openRow.count),
    maxOpenPositions: settingsRow ? Number(settingsRow.max_open_positions) : 1,
    dailyLoss: "0",
    dailyLossLimit: settingsRow ? String(settingsRow.daily_loss_limit) : "10",
    leverage: typeof event.payload.leverage === "number" ? event.payload.leverage : null,
    maxLeverage: settingsRow ? Number(settingsRow.max_leverage) : 1,
    positionQty: quantity,
    maxPosition: settingsRow ? String(settingsRow.max_position) : "1",
    traderPositionQty: quantity,
    maxTraderPosition: settingsRow ? String(settingsRow.max_position) : "1",
  });
  if (!settingsRow || Number(settingsRow.trading_enabled) !== 1) return;
  const signalKey = String(event.payload.dedupeKey);
  const mode = settingsRow.mode === "testnet" ? "testnet" : "simulation";
  const status = !decision.allow
    ? "REJECTED"
    : mode === "testnet"
      ? "SKIPPED_NO_CREDENTIALS"
      : "SIMULATED";
  database
    .prepare(
      `INSERT OR IGNORE INTO copy_orders (
        id, signal_key, trader_id, symbol, side, quantity, status, decision_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      randomUUID(),
      signalKey,
      event.traderId,
      symbol,
      typeof event.payload.side === "string" ? event.payload.side : null,
      quantity,
      status,
      JSON.stringify({
        allow: decision.allow,
        reasons: decision.reasons,
        mode,
        exchange: mode === "testnet" ? "not-sent" : "simulation",
      }),
      now,
    );
}

function likeSymbol(symbol: string | undefined): string | null {
  const trimmed = symbol?.trim();
  return trimmed ? `%${trimmed.toUpperCase()}%` : null;
}

function mapTrader(row: unknown): TraderRow {
  const record = row as Record<string, unknown>;
  return {
    id: String(record.id),
    portfolioId: String(record.portfolio_id),
    nickname: String(record.nickname),
    enabled: Number(record.enabled) === 1,
    pollIntervalMs: Number(record.poll_interval_ms),
    createdAt: Number(record.created_at),
    updatedAt: Number(record.updated_at),
  };
}
