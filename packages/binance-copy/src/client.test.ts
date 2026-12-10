import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { requestOrderHistory } from "./client";

const invalidBody = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    "../fixtures/order-history/invalid-portfolio-400.json",
  ),
  "utf8",
);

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

describe("requestOrderHistory", () => {
  it("classifies timeout, rate limit, server error, invalid JSON, and empty bodies", async () => {
    const hanging = await listen(() => undefined);
    const timedOut = await requestOrderHistory({
      baseUrl: hanging,
      portfolioId: "public-1",
      timeoutMs: 30,
    });
    expect(timedOut.ok).toBe(false);
    if (!timedOut.ok) expect(timedOut.code).toBe("TIMEOUT");

    const limited = await requestOrderHistory({
      baseUrl: await listen((_request, response) => {
        response.writeHead(429, { "retry-after": "3" });
        response.end('{"code":"429"}');
      }),
      portfolioId: "public-1",
      timeoutMs: 1000,
    });
    expect(limited.ok).toBe(false);
    if (!limited.ok) {
      expect(limited.code).toBe("RATE_LIMITED");
      expect(limited.retryAfterMs).toBe(3000);
    }

    const serverError = await requestOrderHistory({
      baseUrl: await listen((_request, response) => {
        response.writeHead(500);
        response.end("unavailable");
      }),
      portfolioId: "public-1",
      timeoutMs: 1000,
    });
    expect(serverError.ok).toBe(false);
    if (!serverError.ok) expect(serverError.code).toBe("SERVER_ERROR");

    const invalidJson = await requestOrderHistory({
      baseUrl: await listen((_request, response) => {
        response.writeHead(200, { "content-type": "application/json" });
        response.end("not-json");
      }),
      portfolioId: "public-1",
      timeoutMs: 1000,
    });
    expect(invalidJson.ok).toBe(false);
    if (!invalidJson.ok) expect(invalidJson.code).toBe("INVALID_JSON");

    const empty = await requestOrderHistory({
      baseUrl: await listen((_request, response) => {
        response.writeHead(200);
        response.end("  ");
      }),
      portfolioId: "public-1",
      timeoutMs: 1000,
    });
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.code).toBe("EMPTY_RESPONSE");
  });

  it("turns an HTTP-date Retry-After into milliseconds", async () => {
    const receivedAt = Date.parse("Thu, 10 Dec 2026 06:00:00 GMT");
    const limited = await requestOrderHistory({
      baseUrl: await listen((_request, response) => {
        response.writeHead(429, { "retry-after": "Thu, 10 Dec 2026 06:00:05 GMT" });
        response.end("{}");
      }),
      portfolioId: "public-1",
      timeoutMs: 1000,
      now: () => receivedAt,
    });
    expect(limited.ok).toBe(false);
    if (!limited.ok) expect(limited.retryAfterMs).toBe(5000);
  });

  it("keeps an invalid portfolio response without calling Binance", async () => {
    let sawCookie = false;
    const baseUrl = await listen((request, response) => {
      sawCookie =
        request.headers.cookie !== undefined || request.headers.authorization !== undefined;
      response.writeHead(400, { "content-type": "application/json" });
      response.end(invalidBody);
    });
    const result = await requestOrderHistory({
      baseUrl,
      portfolioId: "not-a-real-portfolio",
      timeoutMs: 1000,
    });
    expect(sawCookie).toBe(false);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("HTTP_STATUS");
      expect(result.statusCode).toBe(400);
      expect(result.bodyText).toContain("illegal parameter");
    }
  });

  it("reports a closed port as a network failure", async () => {
    const result = await requestOrderHistory({
      baseUrl: "http://127.0.0.1:9",
      portfolioId: "public-1",
      timeoutMs: 1000,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("NETWORK");
  });
});

function listen(
  handle: (
    request: import("node:http").IncomingMessage,
    response: import("node:http").ServerResponse,
  ) => void,
): Promise<string> {
  const server = createServer(handle);
  servers.push(server);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") throw new Error("Missing port");
      resolve(`http://127.0.0.1:${address.port}`);
    });
  });
}
