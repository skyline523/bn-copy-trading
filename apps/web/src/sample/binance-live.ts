import { parseOrderHistory, type SampleMappedOrder } from "./parse";
import { readTraders, type KeyValueStore } from "../storage";

export interface BinanceReadResult {
  ok: boolean;
  statusCode: number;
  durationMs: number;
  error: string | null;
  bodyText: string | null;
  portfolioId?: string;
}

export async function readTraderOrders(
  portfolioId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<BinanceReadResult> {
  if (!/^\d{8,32}$/.test(portfolioId.trim())) {
    return {
      ok: false,
      statusCode: 400,
      durationMs: 0,
      error: "Portfolio ID 需要是币安公开主页上的数字 ID。",
      bodyText: null,
      portfolioId,
    };
  }
  const response = await fetchImpl("/api/binance/order-history", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ portfolioId, pageNumber: 1, pageSize: 20 }),
  });
  const payload = (await response.json()) as BinanceReadResult;
  return {
    ok: response.ok && payload.ok === true,
    statusCode: payload.statusCode ?? response.status,
    durationMs: payload.durationMs ?? 0,
    error: payload.error,
    bodyText: payload.bodyText,
    portfolioId,
  };
}

export function enabledTraders(store: KeyValueStore) {
  return readTraders(store).filter((trader) => trader.enabled);
}

export function messagesFromBody(bodyText: string, traderName: string): SampleMappedOrder[] {
  return parseOrderHistory(bodyText, traderName).orders;
}
