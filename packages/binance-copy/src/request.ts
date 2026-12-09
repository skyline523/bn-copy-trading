import { z } from "zod";

export const ADAPTER_PHASE = "order-history-client";

export const COPY_TRADE_PREFIX = "/bapi/futures/v1/friendly/future/copy-trade";
export const ORDER_HISTORY_PATH = `${COPY_TRADE_PREFIX}/lead-portfolio/order-history`;

export const PUBLIC_WEB_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const requestSchema = z.object({
  baseUrl: z.string().url(),
  portfolioId: z.string().trim().min(1),
  pageNumber: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(50).default(50),
  userAgent: z.string().min(1).default(PUBLIC_WEB_USER_AGENT),
});

export interface OrderHistoryHttpRequest {
  url: string;
  method: "POST";
  headers: Record<string, string>;
  body: {
    portfolioId: string;
    pageNumber: number;
    pageSize: number;
  };
}

export function buildOrderHistoryRequest(
  input: z.input<typeof requestSchema>,
): OrderHistoryHttpRequest {
  const parsed = requestSchema.parse(input);
  const base = parsed.baseUrl.endsWith("/") ? parsed.baseUrl : `${parsed.baseUrl}/`;
  return {
    url: new URL(ORDER_HISTORY_PATH.slice(1), base).toString(),
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      clienttype: "web",
      origin: "https://www.binance.com",
      referer: "https://www.binance.com/",
      "user-agent": parsed.userAgent,
    },
    body: {
      portfolioId: parsed.portfolioId,
      pageNumber: parsed.pageNumber,
      pageSize: parsed.pageSize,
    },
  };
}
