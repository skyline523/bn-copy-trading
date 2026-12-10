import { readPublicOrderHistory } from "./binance-order-history.js";

const cache = new Map();

export async function handleApi(request) {
  const url = new URL(request.url);
  const pathname = resolvePath(url);
  const method = request.method.toUpperCase();

  if (method === "OPTIONS") return text(204, "");
  if (pathname === "/api/traders" && method === "GET") {
    return json(200, { persistence: "browser" });
  }
  if (pathname === "/api/traders" && method === "POST") {
    return json(200, { persistence: "browser", ok: true });
  }
  if (pathname.startsWith("/api/traders/") && (method === "PATCH" || method === "DELETE")) {
    return json(200, { persistence: "browser", ok: true });
  }
  if (pathname === "/api/collector/status" && method === "GET") {
    const traders = traderQuery(url);
    return json(200, {
      running: true,
      mode: "binance-public",
      latestSuccessAt: null,
      latestError: null,
      traders: traders.length,
      enabledTraders: traders.length,
      note: "事件、订单和持仓按请求里的公开 Portfolio ID 向币安读取。交易员清单保存在这台浏览器里。",
    });
  }
  if (pathname === "/api/collector/metrics" && method === "GET") {
    return json(200, {
      successRate: null,
      p50: null,
      p95: null,
      recentEvents: 0,
      mode: "binance-public",
    });
  }
  if (pathname === "/api/binance/order-history" && method === "POST") {
    const body = await request.json().catch(() => ({}));
    const result = await readPublicOrderHistory(body);
    return json(result.ok ? 200 : result.statusCode || 502, result);
  }
  if (pathname === "/api/positions/compare" && method === "POST") return json(200, []);
  if (pathname === "/api/positions/diffs" && method === "GET") return json(200, []);
  if (pathname === "/api/copy/orders" && method === "GET") return json(200, []);

  if (method !== "GET") return json(200, { ok: true, path: pathname, items: [] });

  const snapshot = await cachedSnapshot(url);
  if (pathname === "/api/events") return json(200, snapshot.events);
  if (pathname === "/api/orders") return json(200, snapshot.orders);
  if (pathname === "/api/orders.csv") return json(200, { csv: snapshot.csv });
  if (pathname === "/api/positions") return json(200, snapshot.positions);
  if (pathname === "/api" || pathname === "/api/snapshot") return json(200, snapshot);
  return json(200, { ok: true, path: pathname, items: [] });
}

function resolvePath(url) {
  const routed = url.searchParams.get("path");
  const pathname = routed ? `/api/${routed}` : url.pathname;
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/api" : trimmed;
}

function cachedSnapshot(url) {
  const traders = traderQuery(url);
  const key = [
    traders.map((trader) => `${trader.portfolioId}:${trader.nickname}`).join(","),
    url.searchParams.get("symbol") ?? "",
    url.searchParams.get("traderId") ?? "",
    url.searchParams.get("eventType") ?? "",
    url.searchParams.get("since") ?? "",
    url.searchParams.get("until") ?? "",
  ].join("#");
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 4000) return hit.promise;
  const promise = buildSnapshot(url).catch((error) => {
    cache.delete(key);
    throw error;
  });
  cache.set(key, { at: Date.now(), promise });
  return promise;
}

async function buildSnapshot(url) {
  const traders = traderQuery(url).slice(0, 5);
  const detectedAt = Date.now();
  const notes = [];
  const orders = [];
  if (traders.length === 0) {
    notes.push("先在交易员页添加公开 Portfolio ID。");
  }
  for (const trader of traders) {
    try {
      const result = await readPublicOrderHistory({
        portfolioId: trader.portfolioId,
        pageNumber: 1,
        pageSize: 20,
      });
      if (!result.ok || !result.bodyText) {
        notes.push(`${trader.nickname}：${result.error ?? "没有读到记录"}`);
        continue;
      }
      const mapped = mapOrders(result.bodyText, trader.nickname);
      if (mapped.error) notes.push(`${trader.nickname}：${mapped.error}`);
      else notes.push(`${trader.nickname}：${mapped.orders.length} 条，${result.durationMs} ms`);
      orders.push(...mapped.orders);
    } catch (error) {
      notes.push(`${trader.nickname}：${error instanceof Error ? error.message : "读取失败"}`);
    }
  }

  const symbol = (url.searchParams.get("symbol") ?? "").toUpperCase();
  const traderId = url.searchParams.get("traderId") ?? "";
  const eventType = url.searchParams.get("eventType") ?? "";
  const since = numberParam(url, "since");
  const until = numberParam(url, "until");
  const filteredOrders = orders.filter((order) => {
    if (symbol && !String(order.symbol).toUpperCase().includes(symbol)) return false;
    if (traderId && !String(order.trader_id).includes(traderId)) return false;
    if (since !== null && Number(order.updated_at_exchange) < since) return false;
    if (until !== null && Number(order.updated_at_exchange) > until) return false;
    return true;
  });
  const events = filteredOrders
    .filter((order) => !eventType || eventType === "ORDER_DISCOVERED")
    .map((order) => ({
      eventType: "ORDER_DISCOVERED",
      traderId: order.trader_id,
      detectedAt,
      eventTimeExchange: order.updated_at_exchange,
      orderId: order.source_order_id,
      payload: {
        symbol: order.symbol,
        side: order.side,
        positionSide: order.position_side,
        executedQuantity: order.executed_quantity,
        price: order.price,
        avgPrice: order.avg_price,
        status: order.status,
        confidence: "fallback",
      },
    }));
  return {
    mode: "binance-public",
    note: `币安公开带单。${notes.join("；")}`,
    events,
    orders: filteredOrders,
    positions: inferPositions(filteredOrders),
    copies: [],
    diffs: [],
    csv: toCsv(filteredOrders),
  };
}

function traderQuery(url) {
  const ids = url.searchParams.getAll("portfolioId").filter((id) => /^\d{8,32}$/.test(id));
  const names = url.searchParams.getAll("nickname");
  return ids.map((portfolioId, index) => ({
    portfolioId,
    nickname: names[index]?.trim() || portfolioId,
  }));
}

function numberParam(url, key) {
  const raw = url.searchParams.get(key);
  if (raw === null || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function mapOrders(bodyText, traderId) {
  let body;
  try {
    body = JSON.parse(quoteDecimalTokens(bodyText));
  } catch {
    return { error: "币安响应不是 JSON", orders: [] };
  }
  if (body?.code && body.code !== "000000") {
    return { error: body.message || `币安业务码 ${body.code}`, orders: [] };
  }
  const list = body?.data?.list;
  if (!Array.isArray(list)) return { error: "响应里没有订单列表", orders: [] };
  const orders = [];
  for (const record of list) {
    const order = mapRecord(record, traderId);
    if (order) orders.push(order);
  }
  return { error: null, orders };
}

function mapRecord(record, traderId) {
  if (!record || typeof record !== "object") return null;
  const side = record.side === "BUY" || record.side === "SELL" ? record.side : null;
  const positionSide =
    record.positionSide === "LONG" || record.positionSide === "SHORT" || record.positionSide === "BOTH"
      ? record.positionSide
      : null;
  if (!side || !positionSide || typeof record.symbol !== "string") return null;
  const executed = decimalField(record.executedQty);
  const avgPrice = decimalField(record.avgPrice);
  const updatedAt = integerField(record.orderUpdateTime);
  const createdAt = integerField(record.orderTime);
  if (!executed || !avgPrice || updatedAt === null) return null;
  return {
    trader_id: traderId,
    source_order_id: stableId(
      JSON.stringify([record.symbol, side, positionSide, record.type, record.orderTime]),
    ),
    symbol: record.symbol,
    side,
    position_side: positionSide,
    quantity: null,
    executed_quantity: executed,
    price: null,
    avg_price: avgPrice,
    status: null,
    updated_at_exchange: updatedAt,
    created_at_exchange: createdAt,
  };
}

function inferPositions(orders) {
  const groups = new Map();
  for (const order of orders) {
    const key = `${order.trader_id}|${order.symbol}|${order.position_side}`;
    const current = groups.get(key) ?? {
      traderId: order.trader_id,
      symbol: order.symbol,
      positionSide: order.position_side,
      quantity: "0",
      confidence: "UNVERIFIED",
      lastAction: "UNKNOWN",
      label: "本地推算",
      roundId: null,
      signed: "0",
    };
    const next = applyFill(current.signed, order.position_side, order.side, order.executed_quantity);
    if (!next) {
      current.lastAction = "UNKNOWN";
    } else {
      current.signed = next.signed;
      current.quantity = next.quantity;
      current.lastAction = next.action;
      current.roundId =
        compareDecimal(next.signed, "0") === 0
          ? null
          : `${order.trader_id}:${order.symbol}:${order.position_side}`;
    }
    groups.set(key, current);
  }
  return [...groups.values()].map(({ signed: _signed, ...position }) => position);
}

function applyFill(signed, positionSide, side, quantity) {
  const increasing =
    (positionSide === "LONG" && side === "BUY") ||
    (positionSide === "SHORT" && side === "SELL") ||
    (positionSide === "BOTH" && side === "BUY");
  const decreasing =
    (positionSide === "LONG" && side === "SELL") ||
    (positionSide === "SHORT" && side === "BUY") ||
    (positionSide === "BOTH" && side === "SELL");
  if (!increasing && !decreasing) return null;
  const hedge = positionSide === "LONG" || positionSide === "SHORT";
  if (hedge && decreasing && compareDecimal(signed, "0") <= 0) {
    return { signed, quantity: absoluteDecimal(signed), action: "UNKNOWN" };
  }
  const after = increasing ? addDecimal(signed, quantity) : subtractDecimal(signed, quantity);
  if (hedge && compareDecimal(after, "0") < 0) {
    return { signed, quantity: absoluteDecimal(signed), action: "UNKNOWN" };
  }
  return {
    signed: after,
    quantity: absoluteDecimal(after),
    action: actionFor(signed, after),
  };
}

function actionFor(before, after) {
  const beforeZero = compareDecimal(before, "0") === 0;
  const afterZero = compareDecimal(after, "0") === 0;
  const beforeSign = Math.sign(compareDecimal(before, "0"));
  const afterSign = Math.sign(compareDecimal(after, "0"));
  if (beforeZero && !afterZero) return "OPENED";
  if (!beforeZero && afterZero) return "CLOSED";
  if (beforeSign !== 0 && afterSign !== 0 && beforeSign !== afterSign) return "REVERSED";
  if (compareDecimal(absoluteDecimal(after), absoluteDecimal(before)) > 0) return "INCREASED";
  if (compareDecimal(absoluteDecimal(after), absoluteDecimal(before)) < 0) return "REDUCED";
  return "UNKNOWN";
}

function toCsv(orders) {
  const header = ["trader_id", "symbol", "side", "position_side", "executed_quantity", "avg_price", "updated_at_exchange"];
  const lines = [header.join(",")];
  for (const order of orders) {
    lines.push(header.map((key) => JSON.stringify(order[key] ?? "")).join(","));
  }
  return lines.join("\n");
}

function quoteDecimalTokens(text) {
  let out = "";
  let index = 0;
  let inString = false;
  while (index < text.length) {
    const character = text[index] ?? "";
    if (inString) {
      out += character;
      if (character === "\\") {
        out += text[index + 1] ?? "";
        index += 2;
        continue;
      }
      if (character === '"') inString = false;
      index += 1;
      continue;
    }
    if (character === '"') {
      inString = true;
      out += character;
      index += 1;
      continue;
    }
    if (character === "-" || isDigit(character)) {
      const start = index;
      if (text[index] === "-") index += 1;
      while (isDigit(text[index] ?? "")) index += 1;
      if (text[index] === ".") {
        index += 1;
        while (isDigit(text[index] ?? "")) index += 1;
      }
      const exponent = text[index] ?? "";
      if (exponent === "e" || exponent === "E") {
        index += 1;
        if (text[index] === "+" || text[index] === "-") index += 1;
        while (isDigit(text[index] ?? "")) index += 1;
      }
      const token = text.slice(start, index);
      if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(token)) {
        out += JSON.stringify(token);
        continue;
      }
      out += token;
      continue;
    }
    out += character;
    index += 1;
  }
  return out;
}

function decimalField(value) {
  return typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value) ? value : null;
}

function integerField(value) {
  if (typeof value !== "string" || !/^-?\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function isDigit(character) {
  return character >= "0" && character <= "9";
}

function stableId(text) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function compareDecimal(left, right) {
  const a = normalizeDecimal(left);
  const b = normalizeDecimal(right);
  if (a.sign !== b.sign) return a.sign < b.sign ? -1 : 1;
  const scale = Math.max(a.scale, b.scale);
  const aDigits = a.digits * 10n ** BigInt(scale - a.scale);
  const bDigits = b.digits * 10n ** BigInt(scale - b.scale);
  if (aDigits === bDigits) return 0;
  const magnitude = aDigits > bDigits ? 1 : -1;
  return a.sign < 0 ? -magnitude : magnitude;
}

function addDecimal(left, right) {
  return combineDecimal(left, right, 1n);
}

function subtractDecimal(left, right) {
  return combineDecimal(left, right, -1n);
}

function combineDecimal(left, right, rightSign) {
  const a = normalizeDecimal(left);
  const b = normalizeDecimal(right);
  const scale = Math.max(a.scale, b.scale);
  const aDigits = a.sign * a.digits * 10n ** BigInt(scale - a.scale);
  const bDigits = rightSign * b.sign * b.digits * 10n ** BigInt(scale - b.scale);
  return fromScaled(aDigits + bDigits, scale);
}

function normalizeDecimal(value) {
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = value.replace("-", "").split(".");
  return {
    sign: negative ? -1n : 1n,
    digits: BigInt(`${whole}${fraction}` || "0"),
    scale: fraction.length,
  };
}

function fromScaled(digits, scale) {
  const negative = digits < 0n;
  const absolute = negative ? -digits : digits;
  const text = absolute.toString().padStart(scale + 1, "0");
  const whole = text.slice(0, text.length - scale);
  const fraction = scale === 0 ? "" : text.slice(text.length - scale).replace(/0+$/, "");
  const body = fraction.length > 0 ? `${whole}.${fraction}` : whole;
  return negative && absolute !== 0n ? `-${body}` : body;
}

function absoluteDecimal(value) {
  return value.startsWith("-") ? value.slice(1) : value;
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function text(status, body) {
  return new Response(body, { status });
}
