import { describe, expect, it } from "vitest";
import { captureLogger, normalizeLogLevel } from "./index";

describe("createLogger", () => {
  it("falls back to info for an unknown level", () => {
    expect(normalizeLogLevel("verbose")).toBe("info");
    expect(normalizeLogLevel("debug")).toBe("debug");
  });

  it("does not write secrets or cookie headers", () => {
    const { logger, read } = captureLogger("info");
    logger.info(
      {
        apiSecret: "super-secret",
        headers: { cookie: "session=abc", authorization: "Bearer token" },
      },
      "collector request",
    );
    const output = read();
    expect(output).not.toContain("super-secret");
    expect(output).not.toContain("session=abc");
    expect(output).not.toContain("Bearer token");
    expect(output).toContain("[Redacted]");
  });
});
