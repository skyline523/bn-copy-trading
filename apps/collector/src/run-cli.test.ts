import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runCli } from "./run-cli";

const now = () => new Date("2026-12-09T13:10:01.125Z");

async function withTraders(body: unknown): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "copypulse-"));
  await writeFile(join(dir, "traders.json"), JSON.stringify(body), "utf8");
  return dir;
}

function capture() {
  const logs: string[] = [];
  const errors: string[] = [];
  return {
    logs,
    errors,
    io: {
      log: (line: string) => logs.push(line),
      error: (line: string) => errors.push(line),
      env: { NODE_ENV: "test" } as NodeJS.ProcessEnv,
      loadEnvFile: false,
      now,
    },
  };
}

describe("runCli", () => {
  it("checks a valid trader file without calling the network", async () => {
    const cwd = await withTraders({
      traders: [
        { portfolioId: "public-a", nickname: "Trader A", enabled: true },
        { portfolioId: "public-b", nickname: "Trader B", enabled: false },
      ],
    });
    const output = capture();
    const code = await runCli(["check"], { ...output.io, cwd });
    expect(code).toBe(0);
    expect(output.logs.join("\n")).toContain("command=check traders=2 enabled=1");
    expect(output.logs.join("\n")).toContain("network=not-called");
    expect(output.logs.join("\n")).not.toContain("not implemented");
  });

  it("polls enabled traders once and prints only fields that exist", async () => {
    const cwd = await withTraders({
      traders: [
        { portfolioId: "public-a", nickname: "Trader A", enabled: true },
        { portfolioId: "public-b", nickname: "Trader B", enabled: false },
      ],
    });
    const output = capture();
    const calls: string[] = [];
    const code = await runCli(["once", "--json"], {
      ...output.io,
      cwd,
      bindSignals: false,
      pollTrader: async (trader) => {
        calls.push(trader.portfolioId);
        return {
          ok: true,
          retryAfterMs: null,
          durationMs: 4,
          processingMs: 1,
          records: 1,
          newEvents: 1,
          statusCode: 200,
          latestExchangeTime: 10,
          lines: ["[13:10:01.125Z] [NEW_ORDER] trader=Trader A symbol=BTCUSDT qty=0.20500000"],
        };
      },
    });
    expect(code).toBe(0);
    expect(calls).toEqual(["public-a"]);
    expect(output.logs.join("\n")).toContain("NEW_ORDER");
    expect(output.logs.join("\n")).not.toContain("price=");
    const summary = JSON.parse(output.logs.at(-1) ?? "{}") as { network: string; polls: number };
    expect(summary.network).toBe("mocked");
    expect(summary.polls).toBe(1);
  });

  it("rejects placeholder portfolio ids and a missing file", async () => {
    const placeholderDir = await withTraders({
      traders: [
        {
          portfolioId: "REPLACE_WITH_PUBLIC_PORTFOLIO_ID",
          nickname: "Trader A",
          enabled: true,
        },
      ],
    });
    const placeholder = capture();
    expect(await runCli(["check"], { ...placeholder.io, cwd: placeholderDir })).toBe(1);
    expect(placeholder.errors.join("\n")).toContain("REPLACE_WITH");

    const emptyDir = await mkdtemp(join(tmpdir(), "copypulse-empty-"));
    const missing = capture();
    expect(await runCli(["check"], { ...missing.io, cwd: emptyDir })).toBe(1);
    expect(missing.errors.join("\n")).toContain("Cannot read trader config");
  });

  it("warns when the poll interval is more aggressive than the default", async () => {
    const cwd = await withTraders({
      traders: [{ portfolioId: "public-a", nickname: "Trader A", enabled: true }],
    });
    const output = capture();
    const code = await runCli(["check", "--poll-interval", "250"], { ...output.io, cwd });
    expect(code).toBe(0);
    expect(output.logs.join("\n")).toContain("[WARN]");
    expect(output.logs.join("\n")).toContain("below 1000ms");
  });
});
