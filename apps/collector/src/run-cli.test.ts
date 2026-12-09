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

  it("prints JSON for dev and reports that polling is not implemented", async () => {
    const cwd = await withTraders({
      traders: [{ portfolioId: "public-a", nickname: "Trader A", enabled: true }],
    });
    const output = capture();
    const code = await runCli(["dev", "--json"], { ...output.io, cwd });
    expect(code).toBe(0);
    const summary = JSON.parse(output.logs[0] ?? "{}") as { network: string; polling: string };
    expect(summary.network).toBe("not-called");
    expect(summary.polling).toBe("not-implemented");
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
