import { readPublicOrderHistory } from "./server/binance-order-history.js";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

function binanceReadApi(): Plugin {
  return {
    name: "binance-read-api",
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const url = request.url ?? "";
        if (!url.startsWith("/api/binance/order-history")) {
          next();
          return;
        }
        if (request.method !== "POST") {
          response.statusCode = 405;
          response.setHeader("content-type", "application/json");
          response.end(JSON.stringify({ ok: false, error: "只接受 POST。" }));
          return;
        }
        const raw = await readRequestBody(request);
        let payload: unknown = {};
        try {
          payload = raw ? JSON.parse(raw) : {};
        } catch {
          response.statusCode = 400;
          response.setHeader("content-type", "application/json");
          response.end(JSON.stringify({ ok: false, error: "请求体不是 JSON。" }));
          return;
        }
        try {
          const result = await readPublicOrderHistory(
            typeof payload === "object" && payload !== null
              ? (payload as { portfolioId?: string; pageNumber?: number; pageSize?: number })
              : {},
          );
          response.statusCode = result.ok ? 200 : result.statusCode || 502;
          response.setHeader("content-type", "application/json");
          response.end(JSON.stringify(result));
        } catch (error) {
          response.statusCode = 502;
          response.setHeader("content-type", "application/json");
          response.end(
            JSON.stringify({
              ok: false,
              error: error instanceof Error ? error.message : "无法连接币安公开接口。",
            }),
          );
        }
      });
    },
  };
}

function readRequestBody(request: NodeJS.ReadableStream): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

export default defineConfig({
  plugins: [react(), binanceReadApi()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api/events": { target: "http://127.0.0.1:8787", ws: true },
      "/api/orders": { target: "http://127.0.0.1:8787", ws: true },
      "/api/positions": { target: "http://127.0.0.1:8787", ws: true },
      "/api/traders": { target: "http://127.0.0.1:8787", ws: true },
      "/api/collector": { target: "http://127.0.0.1:8787", ws: true },
      "/api/copy": { target: "http://127.0.0.1:8787", ws: true },
      "/socket.io": { target: "http://127.0.0.1:8787", ws: true },
    },
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
  },
});
