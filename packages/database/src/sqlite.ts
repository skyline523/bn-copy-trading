import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const migrationSql = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "migrations", "001_init.sql"),
  "utf8",
);

export function openDatabase(path: string): DatabaseSync {
  return new DatabaseSync(path);
}

export function migrate(database: DatabaseSync): void {
  database.exec(migrationSql);
}
