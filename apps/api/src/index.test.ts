import { describe, expect, it } from "vitest";
import { API_PHASE, apiStatus } from "./index";

describe("api placeholder", () => {
  it("stays behind the Phase 0 collector gate", () => {
    expect(API_PHASE).toBe("phase-1");
    expect(apiStatus()).toContain("Phase 1");
  });
});
