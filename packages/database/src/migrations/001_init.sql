CREATE TABLE IF NOT EXISTS traders (
  id TEXT PRIMARY KEY,
  portfolio_id TEXT NOT NULL UNIQUE,
  nickname TEXT NOT NULL,
  enabled INTEGER NOT NULL,
  poll_interval_ms INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS raw_snapshots (
  id TEXT PRIMARY KEY,
  trader_id TEXT NOT NULL,
  requested_at INTEGER NOT NULL,
  received_at INTEGER NOT NULL,
  status_code INTEGER,
  duration_ms INTEGER,
  payload_json TEXT,
  payload_hash TEXT,
  error_code TEXT
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  trader_id TEXT NOT NULL,
  source_order_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  side TEXT,
  position_side TEXT,
  status TEXT,
  quantity TEXT,
  executed_quantity TEXT,
  price TEXT,
  avg_price TEXT,
  realized_pnl TEXT,
  created_at_exchange INTEGER,
  updated_at_exchange INTEGER,
  payload_hash TEXT NOT NULL,
  raw_json TEXT NOT NULL,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS orders_trader_source_order_unique
  ON orders (trader_id, source_order_id);

CREATE TABLE IF NOT EXISTS monitor_events (
  id TEXT PRIMARY KEY,
  trader_id TEXT NOT NULL,
  order_id TEXT,
  event_type TEXT NOT NULL,
  event_time_exchange INTEGER,
  detected_at INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS collector_metrics (
  id TEXT PRIMARY KEY,
  trader_id TEXT NOT NULL,
  request_started_at INTEGER NOT NULL,
  response_received_at INTEGER,
  status_code INTEGER,
  duration_ms INTEGER,
  record_count INTEGER,
  latest_exchange_time INTEGER,
  error_type TEXT,
  backoff_ms INTEGER,
  created_at INTEGER NOT NULL
);
