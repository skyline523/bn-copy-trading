CREATE TABLE IF NOT EXISTS copy_settings (
  id TEXT PRIMARY KEY,
  kill_switch INTEGER NOT NULL,
  trading_enabled INTEGER NOT NULL,
  mode TEXT NOT NULL,
  symbol_whitelist TEXT NOT NULL,
  max_position TEXT NOT NULL,
  max_leverage INTEGER NOT NULL,
  max_order_qty TEXT NOT NULL,
  daily_loss_limit TEXT NOT NULL,
  max_open_positions INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS copy_traders (
  trader_id TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS copy_orders (
  id TEXT PRIMARY KEY,
  signal_key TEXT NOT NULL UNIQUE,
  trader_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  side TEXT,
  quantity TEXT,
  status TEXT NOT NULL,
  decision_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS collector_lock (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  acquired_at INTEGER NOT NULL
);
