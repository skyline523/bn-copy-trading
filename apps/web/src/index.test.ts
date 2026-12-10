import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { WEB_PHASE, webStatus } from "./index";

describe("web placeholder", () => {
  it("does not call Binance from the browser package", () => {
    expect(WEB_PHASE).toBe("cloud-console");
    expect(webStatus()).toContain("API");
    const root = fileURLToPath(new URL(".", import.meta.url));
    const source = walk(root)
      .filter(
        (path) =>
          !path.endsWith(".test.ts") &&
          (path.endsWith(".ts") || path.endsWith(".tsx") || path.endsWith(".css")),
      )
      .map((path) => readFileSync(path, "utf8"))
      .join("\n");
    expect(source).not.toContain("@copypulse/");
    expect(source).not.toContain("../../packages");
    expect(source).not.toContain("www.binance.com/bapi");
    expect(source).not.toMatch(/apiSecret\s*[:=]\s*["'][^"']+["']/);
    expect(source).not.toMatch(/apiKey\s*[:=]\s*["'][^"']+["']/);
  });
});

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
