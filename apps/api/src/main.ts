import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseEnv } from "@copypulse/config";
import { createStore, migrate, openDatabase } from "@copypulse/database";
import { createApi } from "./server";

const env = parseEnv(process.env);
const databasePath = resolve(process.cwd(), env.DATABASE_URL.replace(/^file:/, ""));
mkdirSync(dirname(databasePath), { recursive: true });
const database = openDatabase(databasePath);
migrate(database);
const port = Number(process.env.PORT ?? 8787);
const api = createApi({ store: createStore(database) });
await api.listen(port);
console.log(`CopyPulse API listening on http://127.0.0.1:${port}`);
