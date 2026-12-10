import { handleApi } from "./server/api-router.js";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

function binanceReadApi(): Plugin {
  return {
    name: "binance-read-api",
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const url = request.url ?? "";
        if (!url.startsWith("/api")) {
          next();
          return;
        }
        try {
          const body =
            request.method === "GET" || request.method === "HEAD"
              ? undefined
              : await readRequestBody(request);
          const host = request.headers.host ?? "127.0.0.1";
          const incoming = new Request(`http://${host}${url}`, {
            method: request.method,
            headers: { "content-type": String(request.headers["content-type"] ?? "application/json") },
            body,
          });
          const result = await handleApi(incoming);
          response.statusCode = result.status;
          result.headers.forEach((value, key) => response.setHeader(key, value));
          response.end(Buffer.from(await result.arrayBuffer()));
        } catch (error) {
          response.statusCode = 502;
          response.setHeader("content-type", "application/json");
          response.end(
            JSON.stringify({
              ok: false,
              error: error instanceof Error ? error.message : "接口处理失败。",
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
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
  },
});
