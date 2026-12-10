const ORDER_HISTORY_URL =
  "https://www.binance.com/bapi/futures/v1/friendly/future/copy-trade/lead-portfolio/order-history";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export async function readPublicOrderHistory(input) {
  const portfolioId = String(input?.portfolioId ?? "").trim();
  const pageNumber = clampInteger(input?.pageNumber, 1, 20, 1);
  const pageSize = clampInteger(input?.pageSize, 1, 20, 20);
  if (!/^\d{8,32}$/.test(portfolioId)) {
    return {
      ok: false,
      statusCode: 400,
      durationMs: 0,
      error: "Portfolio ID 需要是币安公开主页上的数字 ID。",
      bodyText: null,
    };
  }

  const started = Date.now();
  const response = await fetch(ORDER_HISTORY_URL, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      clienttype: "web",
      origin: "https://www.binance.com",
      referer: "https://www.binance.com/",
      "user-agent": USER_AGENT,
    },
    body: JSON.stringify({ portfolioId, pageNumber, pageSize }),
  });
  const bodyText = await response.text();
  return {
    ok: response.ok,
    statusCode: response.status,
    durationMs: Date.now() - started,
    error: response.ok ? null : `币安返回 ${response.status}`,
    bodyText,
    portfolioId,
    pageNumber,
    pageSize,
  };
}

export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.status(405).json({ ok: false, error: "只接受 POST。" });
    return;
  }
  try {
    const result = await readPublicOrderHistory(request.body ?? {});
    response.status(result.ok ? 200 : result.statusCode || 502).json(result);
  } catch (error) {
    response.status(502).json({
      ok: false,
      statusCode: 502,
      error: error instanceof Error ? error.message : "无法连接币安公开接口。",
      bodyText: null,
    });
  }
}

function clampInteger(value, min, max, fallback) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}
