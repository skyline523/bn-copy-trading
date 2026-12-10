import { describe, expect, it } from "vitest";
import { parseDotEnv, parseEnv } from "./index";

describe("parseEnv", () => {
  it("applies the Phase 0 defaults", () => {
    const env = parseEnv({});
    expect(env.BINANCE_BASE_URL).toBe("https://www.binance.com");
    expect(env.COLLECTOR_POLL_INTERVAL_MS).toBe(1000);
    expect(env.COLLECTOR_MAX_CONCURRENCY).toBe(3);
    expect(env.COLLECTOR_REQUEST_TIMEOUT_MS).toBe(5000);
    expect(env.DATABASE_URL).toBe("file:./data/copypulse.db");
  });

  it("rejects a poll interval of zero and concurrency above the measured range", () => {
    expect(() => parseEnv({ COLLECTOR_POLL_INTERVAL_MS: "0" })).toThrow();
    expect(() => parseEnv({ COLLECTOR_MAX_CONCURRENCY: "11" })).toThrow();
    expect(() => parseEnv({ BINANCE_BASE_URL: "not-a-url" })).toThrow();
  });
});

describe("parseDotEnv", () => {
  it("ignores comments and blank lines and strips quotes", () => {
    const parsed = parseDotEnv(`
# comment
LOG_LEVEL="debug"
BINANCE_BASE_URL=https://www.binance.com

COLLECTOR_POLL_INTERVAL_MS=1000
`);
    expect(parsed.LOG_LEVEL).toBe("debug");
    expect(parsed.BINANCE_BASE_URL).toBe("https://www.binance.com");
    expect(parsed.COLLECTOR_POLL_INTERVAL_MS).toBe("1000");
  });
});
