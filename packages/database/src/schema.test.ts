import { getTableName } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import { monitorEvents, orders, rawSnapshots, traders } from "./schema";

describe("mvp schema", () => {
  it("names the Phase 0 tables from the PRD", () => {
    expect(getTableName(traders)).toBe("traders");
    expect(getTableName(rawSnapshots)).toBe("raw_snapshots");
    expect(getTableName(orders)).toBe("orders");
    expect(getTableName(monitorEvents)).toBe("monitor_events");
  });

  it("uniques an order by trader and source order id", () => {
    const config = getTableConfig(orders);
    const constraintGroups = config.uniqueConstraints.map((constraint) =>
      constraint.columns.map((column) => column.name),
    );
    const indexGroups = config.indexes
      .filter((index) => index.config.unique)
      .map((index) =>
        index.config.columns.flatMap((column) =>
          "name" in column && typeof column.name === "string" ? [column.name] : [],
        ),
      );
    expect([...constraintGroups, ...indexGroups]).toEqual(
      expect.arrayContaining([expect.arrayContaining(["trader_id", "source_order_id"])]),
    );
  });

  it("stores money fields as text", () => {
    const names = getTableConfig(orders).columns.map((column) => column.name);
    expect(names).toEqual(
      expect.arrayContaining(["quantity", "executed_quantity", "price", "avg_price"]),
    );
    const quantity = getTableConfig(orders).columns.find((column) => column.name === "quantity");
    expect(quantity?.columnType).toBe("SQLiteText");
  });
});
