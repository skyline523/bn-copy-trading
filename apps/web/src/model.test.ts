import { describe, expect, it } from "vitest";
import { createTrader, nextTask, tasks, validateTraderDraft } from "./model";

const existing = [{ portfolioId: "already-there" }];

describe("validateTraderDraft", () => {
  it("accepts a public portfolio id and the default interval", () => {
    const result = validateTraderDraft(
      {
        portfolioId: " public-1 ",
        nickname: " 交易员甲 ",
        pollIntervalMs: "1000",
        enabled: true,
      },
      existing,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.portfolioId).toBe("public-1");
      expect(result.value.nickname).toBe("交易员甲");
    }
  });

  it("rejects placeholders, duplicates, and intervals below one second", () => {
    const result = validateTraderDraft(
      {
        portfolioId: "REPLACE_WITH_PUBLIC_PORTFOLIO_ID",
        nickname: "",
        pollIntervalMs: "250",
        enabled: true,
      },
      existing,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join(" ")).toContain("REPLACE_WITH");
      expect(result.errors.join(" ")).toContain("昵称");
      expect(result.errors.join(" ")).toContain("1000ms");
    }

    const duplicate = validateTraderDraft(
      {
        portfolioId: "already-there",
        nickname: "乙",
        pollIntervalMs: "1000",
        enabled: true,
      },
      existing,
    );
    expect(duplicate.ok).toBe(false);
  });

  it("reads a portfolio id from a public lead page url", () => {
    const result = validateTraderDraft(
      {
        portfolioId: "https://www.binance.com/copy-trading/lead-details/5237550357789132545",
        nickname: "甲",
        pollIntervalMs: "1000",
        enabled: true,
      },
      [],
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.portfolioId).toBe("5237550357789132545");
  });
});

describe("task catalog", () => {
  it("points the next engineering task at the live request", () => {
    expect(nextTask(tasks)?.id).toBeUndefined();
    const created = createTrader(
      { portfolioId: "public-1", nickname: "甲", enabled: true, pollIntervalMs: 1000 },
      "id-1",
    );
    expect(created.id).toBe("id-1");
  });
});
