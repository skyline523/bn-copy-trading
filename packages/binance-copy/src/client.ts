import { buildOrderHistoryRequest, type OrderHistoryHttpRequest } from "./request";
import { parseJsonPreserveDecimals } from "./json-decimals";

export type OrderHistoryErrorCode =
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "SERVER_ERROR"
  | "HTTP_STATUS"
  | "NETWORK"
  | "INVALID_JSON"
  | "EMPTY_RESPONSE";

export interface OrderHistorySuccess {
  ok: true;
  statusCode: number;
  requestStartedAt: number;
  responseReceivedAt: number;
  durationMs: number;
  bodyText: string;
  body: unknown;
  retryAfterMs: null;
  dateHeader: string | null;
}

export interface OrderHistoryFailure {
  ok: false;
  code: OrderHistoryErrorCode;
  statusCode: number | null;
  requestStartedAt: number;
  responseReceivedAt: number | null;
  durationMs: number | null;
  retryAfterMs: number | null;
  bodyText: string | null;
  message: string;
}

export type OrderHistoryResult = OrderHistorySuccess | OrderHistoryFailure;

export async function requestOrderHistory(input: {
  baseUrl: string;
  portfolioId: string;
  pageNumber?: number;
  pageSize?: number;
  timeoutMs: number;
  userAgent?: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
}): Promise<OrderHistoryResult> {
  const now = input.now ?? Date.now;
  const request = buildOrderHistoryRequest({
    baseUrl: input.baseUrl,
    portfolioId: input.portfolioId,
    ...(input.pageNumber === undefined ? {} : { pageNumber: input.pageNumber }),
    ...(input.pageSize === undefined ? {} : { pageSize: input.pageSize }),
    ...(input.userAgent === undefined ? {} : { userAgent: input.userAgent }),
  });
  return executeOrderHistory(request, {
    timeoutMs: input.timeoutMs,
    fetchImpl: input.fetchImpl ?? fetch,
    now,
  });
}

export async function executeOrderHistory(
  request: OrderHistoryHttpRequest,
  options: { timeoutMs: number; fetchImpl: typeof fetch; now: () => number },
): Promise<OrderHistoryResult> {
  const requestStartedAt = options.now();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const response = await new Promise<Response>((resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        const error = new Error("The order-history request timed out.");
        error.name = "AbortError";
        reject(error);
      }, options.timeoutMs);
      options
        .fetchImpl(request.url, {
          method: request.method,
          headers: request.headers,
          body: JSON.stringify(request.body),
          signal: controller.signal,
        })
        .then((value) => {
          clearTimeout(timer);
          resolve(value);
        })
        .catch((error: unknown) => {
          clearTimeout(timer);
          reject(error);
        });
    });
    const responseReceivedAt = options.now();
    const durationMs = responseReceivedAt - requestStartedAt;
    const bodyText = await response.text();
    const retryAfterMs = retryAfterToMs(response.headers.get("retry-after"), responseReceivedAt);

    if (response.status === 429) {
      return failure({
        code: "RATE_LIMITED",
        statusCode: response.status,
        requestStartedAt,
        responseReceivedAt,
        durationMs,
        retryAfterMs,
        bodyText,
        message: "Binance returned 429.",
      });
    }
    if (response.status >= 500) {
      return failure({
        code: "SERVER_ERROR",
        statusCode: response.status,
        requestStartedAt,
        responseReceivedAt,
        durationMs,
        retryAfterMs,
        bodyText,
        message: `Binance returned ${response.status}.`,
      });
    }
    if (response.status < 200 || response.status >= 300) {
      return failure({
        code: "HTTP_STATUS",
        statusCode: response.status,
        requestStartedAt,
        responseReceivedAt,
        durationMs,
        retryAfterMs,
        bodyText,
        message: `Binance returned ${response.status}.`,
      });
    }
    if (bodyText.trim() === "") {
      return failure({
        code: "EMPTY_RESPONSE",
        statusCode: response.status,
        requestStartedAt,
        responseReceivedAt,
        durationMs,
        retryAfterMs: null,
        bodyText,
        message: "Binance returned an empty body.",
      });
    }

    try {
      const body = parseJsonPreserveDecimals(bodyText);
      return {
        ok: true,
        statusCode: response.status,
        requestStartedAt,
        responseReceivedAt,
        durationMs,
        bodyText,
        body,
        retryAfterMs: null,
        dateHeader: response.headers.get("date"),
      };
    } catch {
      return failure({
        code: "INVALID_JSON",
        statusCode: response.status,
        requestStartedAt,
        responseReceivedAt,
        durationMs,
        retryAfterMs: null,
        bodyText,
        message: "Binance returned a body that is not JSON.",
      });
    }
  } catch (error) {
    const responseReceivedAt = options.now();
    if (isAbort(error)) {
      return failure({
        code: "TIMEOUT",
        statusCode: null,
        requestStartedAt,
        responseReceivedAt,
        durationMs: responseReceivedAt - requestStartedAt,
        retryAfterMs: null,
        bodyText: null,
        message: "The order-history request timed out.",
      });
    }
    return failure({
      code: "NETWORK",
      statusCode: null,
      requestStartedAt,
      responseReceivedAt,
      durationMs: responseReceivedAt - requestStartedAt,
      retryAfterMs: null,
      bodyText: null,
      message: error instanceof Error ? error.message : "Network request failed.",
    });
  } finally {
    clearTimeout(timer);
  }
}

function failure(input: Omit<OrderHistoryFailure, "ok">): OrderHistoryFailure {
  return { ok: false, ...input };
}

function retryAfterToMs(header: string | null, receivedAt: number): number | null {
  if (header === null) return null;
  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) return null;
  return Math.max(0, date - receivedAt);
}

function isAbort(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}
