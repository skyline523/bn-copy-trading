import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL("../../", import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: "@copypulse/contracts", replacement: `${root}packages/contracts/src/index.ts` },
      { find: "@copypulse/domain/position", replacement: `${root}packages/domain/src/position.ts` },
      { find: "@copypulse/domain/risk", replacement: `${root}packages/domain/src/risk.ts` },
      { find: "@copypulse/domain/hash", replacement: `${root}packages/domain/src/hash.ts` },
      {
        find: "@copypulse/binance-copy/parse",
        replacement: `${root}packages/binance-copy/src/parse-order-history.ts`,
      },
    ],
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
  },
});
