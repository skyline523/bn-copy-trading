import { Writable } from "node:stream";
import pino, { type DestinationStream, type Level, type Logger } from "pino";

const levels = ["fatal", "error", "warn", "info", "debug", "trace"] as const;

export function normalizeLogLevel(level: string | undefined): Level {
  if (level && levels.includes(level as Level)) return level as Level;
  return "info";
}

export function createLogger(level?: string, destination?: DestinationStream): Logger {
  return pino(
    {
      level: normalizeLogLevel(level),
      base: undefined,
      redact: {
        paths: [
          "apiKey",
          "apiSecret",
          "secret",
          "secretKey",
          "password",
          "token",
          "cookie",
          "authorization",
          "headers.cookie",
          "headers.authorization",
          "headers.x-csrf-token",
          "headers['x-csrf-token']",
        ],
        censor: "[Redacted]",
      },
    },
    destination,
  );
}

export function captureLogger(level?: string): { logger: Logger; read: () => string } {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(chunk.toString());
      callback();
    },
  });
  return {
    logger: createLogger(level, stream),
    read: () => chunks.join(""),
  };
}
