import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const migrationDir = join(dirname(fileURLToPath(import.meta.url)), "migrations");

export function openDatabase(path: string): DatabaseSync {
  return new DatabaseSync(path);
}

export function migrate(database: DatabaseSync): void {
  for (const file of readdirSync(migrationDir).filter((name) => name.endsWith(".sql")).sort()) {
    database.exec(readFileSync(join(migrationDir, file), "utf8"));
  }
}
