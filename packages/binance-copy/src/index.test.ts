import { describe, expect, it } from "vitest";
import { buildOrderHistoryRequest } from "./index";

describe("buildOrderHistoryRequest", () => {
  it("builds the public order-history request", () => {
    const request = buildOrderHistoryRequest({
      baseUrl: "https://www.binance.com",
      portfolioId: "portfolio-1",
      pageNumber: 1,
      pageSize: 50,
      userAgent: "TestAgent",
    });

    expect(request.method).toBe("POST");
    expect(request.url).toBe(
      "https://www.binance.com/bapi/futures/v1/friendly/future/copy-trade/lead-portfolio/order-history",
    );
    expect(request.body).toEqual({
      portfolioId: "portfolio-1",
      pageNumber: 1,
      pageSize: 50,
    });
    expect(request.headers["content-type"]).toBe("application/json");
    expect(request.headers.clienttype).toBe("web");
    expect(request.headers["user-agent"]).toBe("TestAgent");
  });

  it("does not attach cookies, tokens, or authorization", () => {
    const request = buildOrderHistoryRequest({
      baseUrl: "https://www.binance.com/",
      portfolioId: "portfolio-1",
    });
    const names = Object.keys(request.headers).map((name) => name.toLowerCase());
    expect(names).not.toContain("cookie");
    expect(names).not.toContain("authorization");
    expect(names).not.toContain("x-csrf-token");
  });

  it("rejects an oversized page", () => {
    expect(() =>
      buildOrderHistoryRequest({
        baseUrl: "https://www.binance.com",
        portfolioId: "portfolio-1",
        pageSize: 51,
      }),
    ).toThrow();
  });
});
