import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@copypulse/binance-copy": `${root}packages/binance-copy/src/index.ts`,
      "@copypulse/config": `${root}packages/config/src/index.ts`,
      "@copypulse/contracts": `${root}packages/contracts/src/index.ts`,
      "@copypulse/database": `${root}packages/database/src/index.ts`,
      "@copypulse/domain": `${root}packages/domain/src/index.ts`,
      "@copypulse/logger": `${root}packages/logger/src/index.ts`,
    },
  },
  test: {
    environment: "node",
    include: ["apps/**/*.test.ts", "packages/**/*.test.ts"],
  },
});
