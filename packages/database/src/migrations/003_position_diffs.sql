CREATE TABLE IF NOT EXISTS position_diffs (
  id TEXT PRIMARY KEY,
  diff_key TEXT NOT NULL,
  inferred TEXT NOT NULL,
  reported TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
