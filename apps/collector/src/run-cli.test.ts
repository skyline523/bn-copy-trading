import { createServer, type Server } from "node:http";
import { mkdtempSync, readFileSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "@copypulse/database";
import { runCli } from "./run-cli";

const now = () => new Date("2026-12-09T13:10:01.125Z");
const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve, reject) => {
          server.closeAllConnections();
          server.close((error) => (error ? reject(error) : resolve()));
        }),
    ),
  );
});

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

  it("releases the lock after one live poll so the next run can start", async () => {
    const fixture = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        "../../../packages/binance-copy/fixtures/order-history/2026-12-09-public.json",
      ),
      "utf8",
    );
    const calls: string[] = [];
    const server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { portfolioId?: string };
        calls.push(body.portfolioId ?? "");
        response.writeHead(200, {
          "content-type": "application/json",
          date: "Thu, 10 Dec 2026 05:35:32 GMT",
        });
        response.end(fixture);
      });
    });
    servers.push(server);
    const baseUrl = await new Promise<string>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const address = server.address();
        if (address === null || typeof address === "string") throw new Error("Missing port");
        resolve(`http://127.0.0.1:${address.port}`);
      });
    });
    const cwd = await withTraders({
      traders: [
        { portfolioId: "public-a", nickname: "Trader A", enabled: true, pollIntervalMs: 1000 },
        { portfolioId: "public-b", nickname: "Trader B", enabled: false, pollIntervalMs: 5000 },
      ],
    });
    const databasePath = join(mkdtempSync(join(tmpdir(), "copypulse-lock-")), "test.db");
    const env = {
      NODE_ENV: "test",
      DATABASE_URL: `file:${databasePath}`,
      BINANCE_BASE_URL: baseUrl,
    } as NodeJS.ProcessEnv;
    const first = capture();
    expect(await runCli(["once"], { ...first.io, cwd, env, bindSignals: false })).toBe(0);
    expect(calls).toEqual(["public-a"]);
    expect(first.logs.join("\n")).toContain("clockSkewMs=");
    expect(first.logs.join("\n")).toContain("per-trader pollIntervalMs overrides");
    const locked = openDatabase(databasePath);
    expect(locked.prepare("SELECT owner FROM collector_lock").get()).toBeUndefined();
    locked.close();

    const second = capture();
    expect(await runCli(["once"], { ...second.io, cwd, env, bindSignals: false })).toBe(0);
    expect(second.errors.join("\n")).not.toContain("already holds the lock");
  });

  it("prints an upstream rejection instead of a successful poll", async () => {
    const server = createServer((_request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({ code: "11012005", success: false, data: null, message: "busy" }),
      );
    });
    servers.push(server);
    const baseUrl = await new Promise<string>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const address = server.address();
        if (address === null || typeof address === "string") throw new Error("Missing port");
        resolve(`http://127.0.0.1:${address.port}`);
      });
    });
    const cwd = await withTraders({
      traders: [{ portfolioId: "public-a", nickname: "Trader A", enabled: true }],
    });
    const output = capture();
    const code = await runCli(["once"], {
      ...output.io,
      cwd,
      bindSignals: false,
      env: {
        NODE_ENV: "test",
        DATABASE_URL: `file:${join(mkdtempSync(join(tmpdir(), "copypulse-upstream-")), "test.db")}`,
        BINANCE_BASE_URL: baseUrl,
      } as NodeJS.ProcessEnv,
    });
    expect(code).toBe(0);
    expect(output.logs.join("\n")).toContain("poll=upstream-rejected code=11012005");
    expect(output.logs.join("\n")).not.toContain("poll=success");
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
