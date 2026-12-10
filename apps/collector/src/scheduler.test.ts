import { describe, expect, it } from "vitest";
import { runScheduler, type PollOutcome, type ScheduledTrader } from "./scheduler";

const empty = (patch: Partial<PollOutcome> = {}): PollOutcome => ({
  ok: true,
  retryAfterMs: null,
  durationMs: 5,
  processingMs: 1,
  records: 0,
  newEvents: 0,
  statusCode: 200,
  lines: [],
  latestExchangeTime: null,
  ...patch,
});

function traders(count: number): ScheduledTrader[] {
  return Array.from({ length: count }, (_value, index) => ({
    id: `t${index}`,
    portfolioId: `p${index}`,
    nickname: `T${index}`,
    enabled: true,
    pollIntervalMs: 1000,
  }));
}

describe("runScheduler", () => {
  it("does not poll more traders than the concurrency limit", async () => {
    let active = 0;
    let maxActive = 0;
    const calls: string[] = [];
    await runScheduler({
      traders: [
        ...traders(4),
        { id: "off", portfolioId: "off", nickname: "Off", enabled: false, pollIntervalMs: 1000 },
      ],
      maxConcurrency: 3,
      once: true,
      now: () => 0,
      sleep: async () => undefined,
      random: () => 0,
      shouldStop: () => false,
      pollTrader: async (trader) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 20));
        active -= 1;
        calls.push(trader.id);
        return empty();
      },
    });
    expect(maxActive).toBeLessThanOrEqual(3);
    expect(calls.sort()).toEqual(["t0", "t1", "t2", "t3"]);
  });

  it("keeps polling the healthy traders when one keeps failing", async () => {
    let now = 0;
    const calls = new Map<string, number>();
    await runScheduler({
      traders: traders(3),
      maxConcurrency: 3,
      once: false,
      now: () => now,
      sleep: async (ms) => {
        now += ms;
      },
      random: () => 0,
      shouldStop: () => now >= 60 * 60 * 1000,
      pollTrader: async (trader) => {
        calls.set(trader.id, (calls.get(trader.id) ?? 0) + 1);
        if (trader.id === "t0") {
          return empty({ ok: false, statusCode: 500, retryAfterMs: null });
        }
        return empty({ newEvents: 1 });
      },
    });
    expect(calls.get("t1") ?? 0).toBeGreaterThan(1000);
    expect(calls.get("t2") ?? 0).toBeGreaterThan(1000);
    expect(calls.get("t0") ?? 0).toBeLessThan(calls.get("t1") ?? 0);
  });

  it("polls a faster trader more often than a slower one", async () => {
    let now = 0;
    const calls = new Map<string, number>();
    await runScheduler({
      traders: [
        { id: "fast", portfolioId: "fast", nickname: "Fast", enabled: true, pollIntervalMs: 1000 },
        { id: "slow", portfolioId: "slow", nickname: "Slow", enabled: true, pollIntervalMs: 5000 },
      ],
      maxConcurrency: 2,
      once: false,
      now: () => now,
      sleep: async (ms) => {
        now += ms;
      },
      random: () => 0,
      shouldStop: () => now >= 10_000,
      pollTrader: async (trader) => {
        calls.set(trader.id, (calls.get(trader.id) ?? 0) + 1);
        return empty({ newEvents: 1 });
      },
    });
    expect(calls.get("fast") ?? 0).toBeGreaterThan(calls.get("slow") ?? 0);
    expect(calls.get("slow") ?? 0).toBeGreaterThan(0);
  });

  it("rereads page 1 and only opens page 2 on every tenth poll", async () => {
    const pages: number[] = [];
    let now = 0;
    await runScheduler({
      traders: traders(1),
      maxConcurrency: 1,
      once: false,
      now: () => now,
      sleep: async (ms) => {
        now += ms;
      },
      random: () => 0,
      shouldStop: () => pages.length >= 10,
      pollTrader: async (_trader, pageNumber) => {
        pages.push(pageNumber);
        return empty({ newEvents: 1 });
      },
    });
    expect(pages).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 2]);
  });

  it("stops without starting another poll", async () => {
    let stop = false;
    let polls = 0;
    await runScheduler({
      traders: traders(1),
      maxConcurrency: 1,
      once: false,
      now: () => 0,
      sleep: async () => {
        stop = true;
      },
      random: () => 0,
      shouldStop: () => stop,
      pollTrader: async () => {
        polls += 1;
        return empty();
      },
    });
    expect(polls).toBe(1);
  });
});
