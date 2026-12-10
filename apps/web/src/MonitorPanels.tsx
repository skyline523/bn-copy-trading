import { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { SampleChart } from "./SampleChart";
import { evaluateRisk } from "./sample/risk";
import { comparePositionSnapshots, inferPositions } from "./sample/position";
import { messagesFromBody, readTraderOrders } from "./sample/binance-live";
import { parseOrderHistory } from "./sample/parse";
import { readTraders } from "./storage";
import fixtureText from "./sample/order-history.json?raw";

type Page = "events" | "orders" | "positions" | "copy";
type LiveState = "checking" | "connected" | "offline" | "sample" | "binance";

interface LiveEvent {
  eventType: string;
  traderId: string;
  detectedAt: number;
  eventTimeExchange: number | null;
  orderId?: string | null;
  payload: Record<string, unknown>;
}

interface DiffRow {
  key: string;
  inferred: string;
  reported: string;
}

export function MonitorPanels({ page }: { page: Page }) {
  const sampleMode = useRef(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [live, setLive] = useState<LiveState>("checking");
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [positions, setPositions] = useState<Array<Record<string, unknown>>>([]);
  const [copies, setCopies] = useState<Array<Record<string, unknown>>>([]);
  const [diffs, setDiffs] = useState<DiffRow[]>([]);
  const [sampleNote, setSampleNote] = useState("");
  const [symbolFilter, setSymbolFilter] = useState("");
  const [traderFilter, setTraderFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [since, setSince] = useState("");
  const [until, setUntil] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [orderPage, setOrderPage] = useState(0);
  const [freshKeys, setFreshKeys] = useState<string[]>([]);

  const samplePrices = useMemo(() => {
    const parsed = parseOrderHistory(fixtureText, "sample-trader");
    return parsed.orders
      .flatMap((item) =>
        item.order.avgPrice && item.order.updatedAt
          ? [{ time: item.order.updatedAt, price: item.order.avgPrice }]
          : [],
      )
      .sort((left, right) => left.time - right.time);
  }, []);

  useEffect(() => {
    if (sampleMode.current) return;
    let cancelled = false;
    const eventParams = filterParams(traderFilter, symbolFilter, typeFilter, since, until, true);
    const orderParams = filterParams(traderFilter, symbolFilter, "all", since, until, false);
    async function load() {
      try {
        const eventQuery = eventParams.toString();
        const orderQuery = orderParams.toString();
        const [eventResponse, orderResponse, positionResponse, copyResponse, diffResponse] =
          await Promise.all([
            fetch(`/api/events${eventQuery ? `?${eventQuery}` : ""}`),
            fetch(`/api/orders${orderQuery ? `?${orderQuery}` : ""}`),
            fetch("/api/positions"),
            fetch("/api/copy/orders"),
            fetch("/api/positions/diffs"),
          ]);
        if (!eventResponse.ok) throw new Error("api");
        if (cancelled) return;
        setEvents((await eventResponse.json()) as LiveEvent[]);
        setOrders((await orderResponse.json()) as Array<Record<string, unknown>>);
        setPositions((await positionResponse.json()) as Array<Record<string, unknown>>);
        setCopies((await copyResponse.json()) as Array<Record<string, unknown>>);
        setDiffs((await diffResponse.json()) as DiffRow[]);
        setLive("connected");
        setSampleNote("");
      } catch {
        if (!cancelled) await loadFromBinance();
      }
    }
    async function loadFromBinance() {
      const traders = readTraders(window.localStorage).filter((trader) => trader.enabled);
      if (traders.length === 0) {
        setLive("offline");
        setSampleNote("先在「交易员」页添加公开 Portfolio ID。添加后这里会向币安读取带单记录。");
        return;
      }
      const nextEvents: LiveEvent[] = [];
      const nextOrders: Array<Record<string, unknown>> = [];
      const notes: string[] = [];
      const detectedAt = Date.now();
      for (const trader of traders) {
        const result = await readTraderOrders(trader.portfolioId);
        if (cancelled) return;
        if (!result.ok || !result.bodyText) {
          notes.push(`${trader.nickname}：${result.error ?? `HTTP ${result.statusCode}`}`);
          continue;
        }
        const mapped = messagesFromBody(result.bodyText, trader.nickname);
        notes.push(`${trader.nickname}：${mapped.length} 条，${result.durationMs} ms`);
        for (const item of mapped) {
          nextEvents.push({
            eventType: "ORDER_DISCOVERED",
            traderId: trader.nickname,
            detectedAt,
            eventTimeExchange: item.order.updatedAt,
            orderId: item.order.orderId,
            payload: {
              symbol: item.order.symbol,
              side: item.order.side,
              positionSide: item.order.positionSide,
              executedQuantity: item.order.executedQuantity,
              price: item.order.price,
              avgPrice: item.order.avgPrice,
              status: item.order.status,
              confidence: item.confidence,
            },
          });
          nextOrders.push({
            trader_id: trader.nickname,
            source_order_id: item.order.orderId,
            symbol: item.order.symbol,
            side: item.order.side,
            position_side: item.order.positionSide,
            quantity: item.order.quantity,
            executed_quantity: item.order.executedQuantity,
            price: item.order.price,
            avg_price: item.order.avgPrice,
            status: item.order.status,
            updated_at_exchange: item.order.updatedAt,
          });
        }
      }
      if (cancelled) return;
      setEvents(nextEvents);
      setOrders(nextOrders);
      setPositions(
        inferPositions(
          nextOrders.map((order) => ({
            traderId: String(order.trader_id),
            symbol: String(order.symbol),
            side: order.side === "BUY" || order.side === "SELL" ? order.side : null,
            positionSide:
              order.position_side === "LONG" ||
              order.position_side === "SHORT" ||
              order.position_side === "BOTH"
                ? order.position_side
                : null,
            executedQuantity:
              typeof order.executed_quantity === "string" ? order.executed_quantity : null,
            updatedAt: typeof order.updated_at_exchange === "number" ? order.updated_at_exchange : null,
          })),
        ) as unknown as Array<Record<string, unknown>>,
      );
      setLive(nextEvents.length > 0 || notes.some((note) => note.includes("条")) ? "binance" : "offline");
      setSampleNote(`币安公开接口。${notes.join("；")}`);
    }
    void load();
    const refresh = window.setInterval(() => {
      if (!cancelled && !sampleMode.current) void load();
    }, 5000);
    const socket = io({ path: "/socket.io", autoConnect: true });
    socket.on("monitor_event", (event: LiveEvent) => {
      if (cancelled) return;
      const key = eventKey(event);
      setFreshKeys((current) => [key, ...current].slice(0, 20));
      setEvents((current) => [event, ...current].slice(0, 100));
    });
    return () => {
      cancelled = true;
      window.clearInterval(refresh);
      socket.close();
    };
  }, [page, reloadToken, traderFilter, symbolFilter, typeFilter, since, until]);

  const filteredEvents = useMemo(
    () =>
      events.filter((event) =>
        matchesEvent(event, traderFilter, symbolFilter, typeFilter, since, until),
      ),
    [events, traderFilter, symbolFilter, typeFilter, since, until],
  );
  const filteredOrders = useMemo(
    () => orders.filter((order) => matchesOrder(order, traderFilter, symbolFilter, since, until)),
    [orders, traderFilter, symbolFilter, since, until],
  );

  function runSample() {
    sampleMode.current = true;
    const parsed = parseOrderHistory(fixtureText, "sample-trader");
    const sampleEvents: LiveEvent[] = parsed.orders.map((item, index) => ({
      eventType: "ORDER_DISCOVERED",
      traderId: "sample-trader",
      detectedAt: 1_700_000_000_000 + index,
      eventTimeExchange: item.order.updatedAt,
      payload: {
        symbol: item.order.symbol,
        side: item.order.side,
        executedQuantity: item.order.executedQuantity,
        price: item.order.price,
        avgPrice: item.order.avgPrice,
        status: item.order.status,
        confidence: item.confidence,
      },
    }));
    const inferred = inferPositions(
      parsed.orders.map((item) => ({
        traderId: "sample-trader",
        symbol: item.order.symbol,
        side: item.order.side,
        positionSide: item.order.positionSide,
        executedQuantity: item.order.executedQuantity,
        updatedAt: item.order.updatedAt,
      })),
    );
    setEvents(sampleEvents);
    setOrders(
      parsed.orders.map((item) => ({
        trader_id: "sample-trader",
        symbol: item.order.symbol,
        side: item.order.side,
        position_side: item.order.positionSide,
        quantity: item.order.quantity,
        executed_quantity: item.order.executedQuantity,
        price: item.order.price,
        status: item.order.status,
        source_order_id: item.order.orderId,
        updated_at_exchange: item.order.updatedAt,
      })),
    );
    setPositions(inferred as unknown as Array<Record<string, unknown>>);
    const first = inferred[0];
    setDiffs(
      first
        ? comparePositionSnapshots(inferred, [
            {
              traderId: first.traderId,
              symbol: first.symbol,
              positionSide: first.positionSide,
              quantity: "999",
            },
          ])
        : [],
    );
    const decision = evaluateRisk({
      killSwitch: false,
      tradingEnabled: true,
      traderEnabled: true,
      symbol: "BTCUSDT",
      whitelist: ["BTCUSDT"],
      quantity: "0.20500000",
      maxOrderQty: "1",
      openPositions: 0,
      maxOpenPositions: 3,
      dailyLoss: "0",
      dailyLossLimit: "10",
    });
    setCopies([
      {
        symbol: "BTCUSDT",
        status: decision.allow ? "SIMULATED" : "REJECTED",
        quantity: "0.20500000",
        decisionJson: JSON.stringify(decision),
      },
    ]);
    setSampleNote("这是 2026-12-09 的公开样本，不是当前采集。对照差异没有请求 position-history。");
    setLive("sample");
  }

  function reconnect() {
    sampleMode.current = false;
    setLive("checking");
    setReloadToken((value) => value + 1);
  }

  async function downloadCsv() {
    const params = filterParams(traderFilter, symbolFilter, "all", since, until, false);
    const query = params.toString();
    const text =
      live === "connected"
        ? (
            (await (await fetch(`/api/orders.csv${query ? `?${query}` : ""}`)).json()) as {
              csv: string;
            }
          ).csv
        : csvFromOrders(filteredOrders);
    const blob = new Blob([text], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "orders.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function saveComparison() {
    const reported = positions.slice(0, 20).map((position) => ({
      traderId: String(position.traderId ?? ""),
      symbol: String(position.symbol ?? ""),
      positionSide: String(position.positionSide ?? ""),
      quantity: "999",
    }));
    const response = await fetch("/api/positions/compare", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reported }),
    });
    if (response.ok) setDiffs((await response.json()) as DiffRow[]);
  }

  return (
    <div className="stack">
      <section className="panel">
        <p className="meta">
          {live === "connected"
            ? "已连接本地采集服务。筛选按数据库里的行返回。"
            : live === "binance"
              ? "正在从币安公开接口读取带单记录，每 5 秒刷新。这不是模拟数据。"
              : live === "sample"
                ? "正在查看 2026-12-09 的样本，不是当前币安读取。"
                : "还没有读到币安记录。"}
        </p>
        <div className="actions">
          <button type="button" onClick={runSample}>
            用公开样本演练
          </button>
          <button type="button" onClick={reconnect}>
            重新连接 API
          </button>
        </div>
        {sampleNote ? <p className="muted">{sampleNote}</p> : null}
      </section>
      {page === "events" ? (
        <EventList
          events={filteredEvents}
          symbolFilter={symbolFilter}
          traderFilter={traderFilter}
          typeFilter={typeFilter}
          onSymbol={setSymbolFilter}
          onTrader={setTraderFilter}
          onType={setTypeFilter}
          selectedKey={selectedKey}
          freshKeys={freshKeys}
          onSelect={setSelectedKey}
        />
      ) : null}
      {page === "orders" ? (
        <OrderList
          orders={filteredOrders}
          page={orderPage}
          onPage={setOrderPage}
          since={since}
          until={until}
          symbolFilter={symbolFilter}
          traderFilter={traderFilter}
          onSince={setSince}
          onUntil={setUntil}
          onSymbol={setSymbolFilter}
          onTrader={setTraderFilter}
          onDownload={() => void downloadCsv()}
        />
      ) : null}
      {page === "positions" ? (
        <PositionList
          positions={positions}
          diffs={diffs}
          points={samplePrices}
          canSave={live === "connected"}
          onSave={() => void saveComparison()}
        />
      ) : null}
      {page === "copy" ? <CopyList copies={copies} /> : null}
    </div>
  );
}

function EventList({
  events,
  symbolFilter,
  traderFilter,
  typeFilter,
  onSymbol,
  onTrader,
  onType,
  selectedKey,
  freshKeys,
  onSelect,
}: {
  events: LiveEvent[];
  symbolFilter: string;
  traderFilter: string;
  typeFilter: string;
  onSymbol: (value: string) => void;
  onTrader: (value: string) => void;
  onType: (value: string) => void;
  selectedKey: string | null;
  freshKeys: string[];
  onSelect: (key: string | null) => void;
}) {
  return (
    <div className="stack">
      <section className="panel form">
        <label>
          交易员
          <input value={traderFilter} onChange={(event) => onTrader(event.target.value)} />
        </label>
        <label>
          交易对
          <input value={symbolFilter} onChange={(event) => onSymbol(event.target.value)} />
        </label>
        <label>
          事件类型
          <input
            value={typeFilter}
            onChange={(event) => onType(event.target.value)}
            placeholder="all 或 ORDER_DISCOVERED"
          />
        </label>
      </section>
      {events.length === 0 ? <section className="panel empty">还没有事件。</section> : null}
      {events.map((event) => {
        const key = eventKey(event);
        const fresh = freshKeys.includes(key);
        const lag =
          event.eventTimeExchange === null
            ? "观测延迟缺失"
            : `观测延迟 ${event.detectedAt - event.eventTimeExchange} ms`;
        return (
          <article className={fresh ? "task fresh" : "task"} key={key}>
            <strong>{event.eventType}</strong>
            <div>
              <h3>{String(event.payload.symbol ?? "未知交易对")}</h3>
              <p className="muted">
                交易员 {event.traderId} · 上游 {event.eventTimeExchange ?? "缺失"} · 本地{" "}
                {event.detectedAt} · {lag} ·{" "}
                {event.payload.side ? String(event.payload.side) : "方向缺失"}
              </p>
              {fresh ? <span className="badge done">新事件</span> : null}
              <button type="button" onClick={() => onSelect(selectedKey === key ? null : key)}>
                {selectedKey === key ? "收起原始字段" : "查看原始字段"}
              </button>
              {selectedKey === key ? (
                <pre className="muted">{JSON.stringify(event.payload, null, 2)}</pre>
              ) : null}
            </div>
            <span className="badge">{String(event.payload.executedQuantity ?? "数量缺失")}</span>
          </article>
        );
      })}
    </div>
  );
}

function OrderList({
  orders,
  page,
  onPage,
  since,
  until,
  symbolFilter,
  traderFilter,
  onSince,
  onUntil,
  onSymbol,
  onTrader,
  onDownload,
}: {
  orders: Array<Record<string, unknown>>;
  page: number;
  onPage: (page: number) => void;
  since: string;
  until: string;
  symbolFilter: string;
  traderFilter: string;
  onSince: (value: string) => void;
  onUntil: (value: string) => void;
  onSymbol: (value: string) => void;
  onTrader: (value: string) => void;
  onDownload: () => void;
}) {
  const pageSize = 10;
  const slice = orders.slice(page * pageSize, page * pageSize + pageSize);
  return (
    <div className="stack">
      <section className="panel form">
        <label>
          交易员
          <input value={traderFilter} onChange={(event) => onTrader(event.target.value)} />
        </label>
        <label>
          交易对
          <input value={symbolFilter} onChange={(event) => onSymbol(event.target.value)} />
        </label>
        <label>
          开始
          <input
            type="datetime-local"
            value={since}
            onChange={(event) => onSince(event.target.value)}
          />
        </label>
        <label>
          结束
          <input
            type="datetime-local"
            value={until}
            onChange={(event) => onUntil(event.target.value)}
          />
        </label>
        <button type="button" onClick={onDownload}>
          导出 CSV
        </button>
      </section>
      {orders.length === 0 ? <section className="panel empty">还没有订单。</section> : null}
      {slice.map((order, index) => (
        <article className="panel" key={`${String(order.source_order_id)}-${index}`}>
          <h2>
            {String(order.symbol)} · {String(order.side ?? "方向空")} ·{" "}
            {String(order.position_side ?? "持仓方向空")}
          </h2>
          <p className="muted">
            订单 {String(order.source_order_id ?? "空")} · 交易员 {String(order.trader_id ?? "空")}{" "}
            · 委托数量 {String(order.quantity ?? "空")} · 已成交{" "}
            {String(order.executed_quantity ?? "空")} · 价格 {String(order.price ?? "空")} · 状态{" "}
            {String(order.status ?? "空")} · 上游更新 {String(order.updated_at_exchange ?? "空")}
          </p>
        </article>
      ))}
      <div className="actions">
        <button type="button" onClick={() => onPage(Math.max(0, page - 1))} disabled={page === 0}>
          上一页
        </button>
        <button
          type="button"
          onClick={() => onPage(page + 1)}
          disabled={(page + 1) * pageSize >= orders.length}
        >
          下一页
        </button>
      </div>
    </div>
  );
}

function PositionList({
  positions,
  diffs,
  points,
  canSave,
  onSave,
}: {
  positions: Array<Record<string, unknown>>;
  diffs: DiffRow[];
  points: Array<{ time: number; price: string }>;
  canSave: boolean;
  onSave: () => void;
}) {
  return (
    <div className="stack">
      <section className="panel">
        <SampleChart points={points} />
        <p className="muted">图上的价格来自已保存的公开样本，浏览器不请求 Binance 行情。</p>
      </section>
      {positions.length === 0 ? (
        <section className="panel empty">还没有可推算的持仓。</section>
      ) : null}
      {positions.map((position, index) => (
        <article className="panel" key={`${String(position.symbol)}-${index}`}>
          <p className="meta">本地推算 · {String(position.confidence ?? "UNVERIFIED")}</p>
          <h2>
            {String(position.symbol)} {String(position.positionSide)}
          </h2>
          <p className="muted">
            数量 {String(position.quantity)} · {String(position.lastAction)} · 轮次{" "}
            {String(position.roundId ?? "未形成")}
          </p>
        </article>
      ))}
      <section className="panel">
        <h2>校验差异</h2>
        <p className="muted">
          这些数字是本地推算和一份对照快照的差，不是官方实时持仓。没有调用 position-history。
        </p>
        {canSave ? (
          <button type="button" onClick={onSave}>
            用数量 999 记下对照
          </button>
        ) : null}
        {diffs.length === 0 ? <p className="muted">还没有差异记录。</p> : null}
        {diffs.map((diff) => (
          <p key={diff.key}>
            {diff.key} · 推算 {diff.inferred} · 对照 {diff.reported}
          </p>
        ))}
      </section>
    </div>
  );
}

function CopyList({ copies }: { copies: Array<Record<string, unknown>> }) {
  return (
    <section className="panel">
      <h2>模拟跟单</h2>
      <p className="lede">默认只模拟。页面不接收、也不显示 API Secret。真实主网下单没有打开。</p>
      {copies.length === 0 ? <p className="muted">还没有跟单决定。</p> : null}
      {copies.map((copy, index) => (
        <p key={index}>
          {String(copy.symbol)} · {String(copy.status)} · 数量 {String(copy.quantity)}
        </p>
      ))}
    </section>
  );
}

function filterParams(
  traderFilter: string,
  symbolFilter: string,
  typeFilter: string,
  since: string,
  until: string,
  includeType: boolean,
): URLSearchParams {
  const params = new URLSearchParams();
  if (traderFilter.trim()) params.set("traderId", traderFilter.trim());
  if (symbolFilter.trim()) params.set("symbol", symbolFilter.trim());
  if (includeType && typeFilter !== "all" && typeFilter.trim())
    params.set("eventType", typeFilter.trim());
  const sinceMs = since ? Date.parse(since) : Number.NaN;
  const untilMs = until ? Date.parse(until) : Number.NaN;
  if (Number.isFinite(sinceMs)) params.set("since", String(sinceMs));
  if (Number.isFinite(untilMs)) params.set("until", String(untilMs));
  return params;
}

function matchesEvent(
  event: LiveEvent,
  traderFilter: string,
  symbolFilter: string,
  typeFilter: string,
  since: string,
  until: string,
): boolean {
  const symbol = String(event.payload.symbol ?? "");
  const typeOk =
    typeFilter === "all" || typeFilter.trim() === "" || event.eventType === typeFilter.trim();
  const symbolOk =
    symbolFilter.trim() === "" || symbol.toUpperCase().includes(symbolFilter.trim().toUpperCase());
  const traderOk = traderFilter.trim() === "" || event.traderId.includes(traderFilter.trim());
  return typeOk && symbolOk && traderOk && within(event.detectedAt, since, until);
}

function matchesOrder(
  order: Record<string, unknown>,
  traderFilter: string,
  symbolFilter: string,
  since: string,
  until: string,
): boolean {
  const symbol = String(order.symbol ?? "");
  const trader = String(order.trader_id ?? "");
  const symbolOk =
    symbolFilter.trim() === "" || symbol.toUpperCase().includes(symbolFilter.trim().toUpperCase());
  const traderOk = traderFilter.trim() === "" || trader.includes(traderFilter.trim());
  const updated = Number(order.updated_at_exchange ?? Number.NaN);
  return symbolOk && traderOk && within(updated, since, until);
}

function within(value: number, since: string, until: string): boolean {
  const sinceMs = since ? Date.parse(since) : Number.NaN;
  const untilMs = until ? Date.parse(until) : Number.NaN;
  if (Number.isFinite(sinceMs) && !(value >= sinceMs)) return false;
  if (Number.isFinite(untilMs) && !(value <= untilMs)) return false;
  return true;
}

function eventKey(event: LiveEvent): string {
  return `${event.eventType}:${event.traderId}:${String(event.payload.dedupeKey ?? event.orderId ?? event.payload.symbol ?? "")}:${event.detectedAt}`;
}

function csvFromOrders(rows: Array<Record<string, unknown>>): string {
  const header = "traderId,symbol,side,positionSide,quantity,executedQuantity,price,status";
  const lines = rows.map((row) =>
    [
      row.trader_id,
      row.symbol,
      row.side,
      row.position_side,
      row.quantity,
      row.executed_quantity,
      row.price,
      row.status,
    ]
      .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
      .join(","),
  );
  return [header, ...lines].join("\n");
}
