import { describe, expect, it } from "vitest";
import { readTraders, TRADER_STORAGE_KEY, writeTraders, type KeyValueStore } from "./storage";

function memoryStore(initial = ""): KeyValueStore & { value: string } {
  const state = { value: initial };
  return {
    get value() {
      return state.value;
    },
    set value(next: string) {
      state.value = next;
    },
    getItem: () => state.value || null,
    setItem: (_key, value) => {
      state.value = value;
    },
  };
}

describe("trader storage", () => {
  it("round-trips traders and drops corrupt payloads", () => {
    const store = memoryStore();
    writeTraders(store, [
      {
        id: "1",
        portfolioId: "public-1",
        nickname: "甲",
        enabled: true,
        pollIntervalMs: 1000,
      },
    ]);
    expect(readTraders(store)).toHaveLength(1);
    expect(store.getItem(TRADER_STORAGE_KEY)).toContain("public-1");

    const broken = memoryStore("{");
    expect(readTraders(broken)).toEqual([]);
  });
});
