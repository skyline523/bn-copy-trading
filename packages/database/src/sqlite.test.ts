import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { migrate, openDatabase } from "./sqlite";

describe("sqlite migration", () => {
  it("creates the tables and rejects a duplicate order key", () => {
    const database = openDatabase(join(mkdtempSync(join(tmpdir(), "copypulse-db-")), "test.db"));
    migrate(database);
    const tables = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as { name: string }[];
    expect(tables.map((table) => table.name)).toEqual(
      expect.arrayContaining([
        "traders",
        "raw_snapshots",
        "orders",
        "monitor_events",
        "collector_metrics",
      ]),
    );

    database
      .prepare(
        `INSERT INTO orders (
          id, trader_id, source_order_id, symbol, quantity, price, payload_hash, raw_json, first_seen_at, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run("order-1", "trader-1", "source-1", "BTCUSDT", "0.20500000", null, "hash", "{}", 1, 1);

    expect(() =>
      database
        .prepare(
          `INSERT INTO orders (
            id, trader_id, source_order_id, symbol, payload_hash, raw_json, first_seen_at, last_seen_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run("order-2", "trader-1", "source-1", "BTCUSDT", "hash", "{}", 2, 2),
    ).toThrow(/UNIQUE/);
    database.close();
  });
});
