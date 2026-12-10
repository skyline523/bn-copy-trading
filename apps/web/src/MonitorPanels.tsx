import { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import { evaluateRisk } from "./sample/risk";
import { inferPositions } from "./sample/position";
import { parseOrderHistory } from "./sample/parse";
import fixtureText from "./sample/order-history.json?raw";

type Page = "events" | "orders" | "positions" | "copy";

interface LiveEvent {
  eventType: string;
  traderId: string;
  detectedAt: number;
  eventTimeExchange: number | null;
  payload: Record<string, unknown>;
}

export function MonitorPanels({ page }: { page: Page }) {
  const [live, setLive] = useState<string>("checking");
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [positions, setPositions] = useState<Array<Record<string, unknown>>>([]);
  const [copies, setCopies] = useState<Array<Record<string, unknown>>>([]);
  const [sampleNote, setSampleNote] = useState("");
  const [symbolFilter, setSymbolFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selected, setSelected] = useState<LiveEvent | null>(null);
  const [orderPage, setOrderPage] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [eventResponse, orderResponse, positionResponse, copyResponse] = await Promise.all([
          fetch("/api/events"),
          fetch("/api/orders"),
          fetch("/api/positions"),
          fetch("/api/copy/orders"),
        ]);
        if (!eventResponse.ok) throw new Error("api");
        if (cancelled) return;
        setEvents((await eventResponse.json()) as LiveEvent[]);
        setOrders((await orderResponse.json()) as Array<Record<string, unknown>>);
        setPositions((await positionResponse.json()) as Array<Record<string, unknown>>);
        setCopies((await copyResponse.json()) as Array<Record<string, unknown>>);
        setLive("connected");
      } catch {
        if (!cancelled) setLive("offline");
      }
    }
    void load();
    const socket = io({ path: "/socket.io", autoConnect: true });
    socket.on("monitor_event", (event: LiveEvent) => {
      if (!cancelled) setEvents((current) => [event, ...current].slice(0, 100));
    });
    return () => {
      cancelled = true;
      socket.close();
    };
  }, [page]);

  const filteredEvents = useMemo(
    () =>
      events.filter((event) => {
        const symbol = String(event.payload.symbol ?? "");
        const typeOk = typeFilter === "all" || event.eventType === typeFilter;
        const symbolOk = symbolFilter.trim() === "" || symbol.includes(symbolFilter.trim().toUpperCase());
        return typeOk && symbolOk;
      }),
    [events, symbolFilter, typeFilter],
  );

  function runSample() {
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
    setEvents(sampleEvents);
    setOrders(
      parsed.orders.map((item) => ({
        symbol: item.order.symbol,
        side: item.order.side,
        position_side: item.order.positionSide,
        quantity: item.order.quantity,
        executed_quantity: item.order.executedQuantity,
        price: item.order.price,
        status: item.order.status,
        source_order_id: item.order.orderId,
      })),
    );
    setPositions(
      inferPositions(
        parsed.orders.map((item) => ({
          traderId: "sample-trader",
          symbol: item.order.symbol,
          side: item.order.side,
          positionSide: item.order.positionSide,
          executedQuantity: item.order.executedQuantity,
          updatedAt: item.order.updatedAt,
        })),
      ) as unknown as Array<Record<string, unknown>>,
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
    setSampleNote("这是 2026-12-09 的公开样本，不是当前采集。");
    setLive("sample");
  }

  return (
    <div className="stack">
      <section className="panel">
        <p className="meta">
          {live === "connected"
            ? "已连接本地 API"
            : live === "sample"
              ? "正在查看样本"
              : "本地 API 未连接"}
        </p>
        <button type="button" onClick={runSample}>
          用公开样本演练
        </button>
        {sampleNote ? <p className="muted">{sampleNote}</p> : null}
      </section>
      {page === "events" ? (
        <EventList
          events={filteredEvents}
          symbolFilter={symbolFilter}
          typeFilter={typeFilter}
          onSymbol={setSymbolFilter}
          onType={setTypeFilter}
          selected={selected}
          onSelect={setSelected}
        />
      ) : null}
      {page === "orders" ? (
        <OrderList orders={orders} page={orderPage} onPage={setOrderPage} />
      ) : null}
      {page === "positions" ? <PositionList positions={positions} /> : null}
      {page === "copy" ? <CopyList copies={copies} /> : null}
    </div>
  );
}

function EventList({
  events,
  symbolFilter,
  typeFilter,
  onSymbol,
  onType,
  selected,
  onSelect,
}: {
  events: LiveEvent[];
  symbolFilter: string;
  typeFilter: string;
  onSymbol: (value: string) => void;
  onType: (value: string) => void;
  selected: LiveEvent | null;
  onSelect: (event: LiveEvent | null) => void;
}) {
  return (
    <div className="stack">
      <section className="panel">
        <label>
          交易对
          <input value={symbolFilter} onChange={(event) => onSymbol(event.target.value)} />
        </label>
        <label>
          事件类型
          <input value={typeFilter} onChange={(event) => onType(event.target.value)} placeholder="all 或 ORDER_DISCOVERED" />
        </label>
      </section>
      {events.length === 0 ? <section className="panel empty">还没有事件。</section> : null}
      {events.map((event, index) => {
        const lag =
          event.eventTimeExchange === null ? "观测延迟缺失" : `观测延迟 ${event.detectedAt - event.eventTimeExchange} ms`;
        return (
          <article className="task" key={`${event.detectedAt}-${event.eventType}-${index}`}>
            <strong>{event.eventType}</strong>
            <div>
              <h3>{String(event.payload.symbol ?? "未知交易对")}</h3>
              <p className="muted">
                上游 {event.eventTimeExchange ?? "缺失"} · 本地 {event.detectedAt} · {lag} ·{" "}
                {event.payload.side ? String(event.payload.side) : "方向缺失"}
              </p>
              <button type="button" onClick={() => onSelect(selected === event ? null : event)}>
                {selected === event ? "收起原始字段" : "查看原始字段"}
              </button>
              {selected === event ? <pre className="muted">{JSON.stringify(event.payload, null, 2)}</pre> : null}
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
}: {
  orders: Array<Record<string, unknown>>;
  page: number;
  onPage: (page: number) => void;
}) {
  const pageSize = 10;
  const slice = orders.slice(page * pageSize, page * pageSize + pageSize);
  if (orders.length === 0) return <section className="panel empty">还没有订单。</section>;
  return (
    <div className="stack">
      {slice.map((order, index) => (
        <article className="panel" key={`${String(order.source_order_id)}-${index}`}>
          <h2>
            {String(order.symbol)} · {String(order.side ?? "方向空")} · {String(order.position_side ?? "持仓方向空")}
          </h2>
          <p className="muted">
            订单 {String(order.source_order_id ?? "空")} · 委托数量 {String(order.quantity ?? "空")} · 已成交{" "}
            {String(order.executed_quantity ?? "空")} · 价格 {String(order.price ?? "空")} · 状态{" "}
            {String(order.status ?? "空")} · 上游更新 {String(order.updated_at_exchange ?? "空")}
          </p>
        </article>
      ))}
      <div className="actions">
        <button type="button" onClick={() => onPage(Math.max(0, page - 1))} disabled={page === 0}>
          上一页
        </button>
        <button type="button" onClick={() => onPage(page + 1)} disabled={(page + 1) * pageSize >= orders.length}>
          下一页
        </button>
      </div>
    </div>
  );
}

function PositionList({ positions }: { positions: Array<Record<string, unknown>> }) {
  if (positions.length === 0) return <section className="panel empty">还没有可推算的持仓。</section>;
  return (
    <div className="stack">
      {positions.map((position, index) => (
        <article className="panel" key={index}>
          <p className="meta">本地推算 · {String(position.confidence ?? "UNVERIFIED")}</p>
          <h2>
            {String(position.symbol)} {String(position.positionSide)}
          </h2>
          <p className="muted">
            数量 {String(position.quantity)} · {String(position.lastAction)}
          </p>
          <svg viewBox="0 0 120 36" width="120" height="36" aria-hidden="true">
            <polyline
              fill="none"
              stroke="#0d6b50"
              strokeWidth="2"
              points={`0,30 40,22 80,16 120,${Math.max(4, 30 - Number(position.quantity ?? 0) * 20)}`}
            />
          </svg>
        </article>
      ))}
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
