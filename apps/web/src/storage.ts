import { type StoredTrader } from "./model";

export const TRADER_STORAGE_KEY = "copypulse.traders.v1";

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function readTraders(store: KeyValueStore): StoredTrader[] {
  const raw = store.getItem(TRADER_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isStoredTrader);
  } catch {
    return [];
  }
}

export function writeTraders(store: KeyValueStore, traders: StoredTrader[]): void {
  store.setItem(TRADER_STORAGE_KEY, JSON.stringify(traders));
}

function isStoredTrader(value: unknown): value is StoredTrader {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.portfolioId === "string" &&
    typeof record.nickname === "string" &&
    typeof record.enabled === "boolean" &&
    typeof record.pollIntervalMs === "number"
  );
}
