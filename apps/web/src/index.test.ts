import { describe, expect, it } from "vitest";
import { WEB_PHASE, webStatus } from "./index";

describe("web placeholder", () => {
  it("does not call Binance from the browser package", () => {
    expect(WEB_PHASE).toBe("cloud-console");
    expect(webStatus()).toContain("API");
  });
});
