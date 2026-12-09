import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: "@copypulse/domain/hash", replacement: `${root}packages/domain/src/hash.ts` },
      { find: "@copypulse/domain/classify", replacement: `${root}packages/domain/src/classify.ts` },
      { find: "@copypulse/domain/decimal", replacement: `${root}packages/domain/src/decimal.ts` },
      { find: "@copypulse/domain/metrics", replacement: `${root}packages/domain/src/metrics.ts` },
      { find: "@copypulse/domain/position", replacement: `${root}packages/domain/src/position.ts` },
      { find: "@copypulse/domain/risk", replacement: `${root}packages/domain/src/risk.ts` },
      { find: "@copypulse/domain/schedule", replacement: `${root}packages/domain/src/schedule.ts` },
      { find: /^@copypulse\/binance-copy$/, replacement: `${root}packages/binance-copy/src/index.ts` },
      { find: /^@copypulse\/config$/, replacement: `${root}packages/config/src/index.ts` },
      { find: /^@copypulse\/contracts$/, replacement: `${root}packages/contracts/src/index.ts` },
      { find: /^@copypulse\/database$/, replacement: `${root}packages/database/src/index.ts` },
      { find: /^@copypulse\/domain$/, replacement: `${root}packages/domain/src/index.ts` },
      { find: /^@copypulse\/logger$/, replacement: `${root}packages/logger/src/index.ts` },
    ],
  },
  test: {
    environment: "node",
    include: ["apps/**/*.test.ts", "packages/**/*.test.ts"],
  },
});
