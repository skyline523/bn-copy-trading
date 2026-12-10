import { useEffect, useMemo, useState } from "react";
import { filterTasks, nextTask, taskCounts, tasks, type TaskPhase } from "./model";
import { MonitorPanels } from "./MonitorPanels";
import { Overview } from "./Overview";
import { TaskList } from "./TaskList";
import { TraderBoard } from "./TraderBoard";
import { readTraders, writeTraders, type KeyValueStore } from "./storage";

type Page = "overview" | "tasks" | "traders" | "events" | "orders" | "positions" | "copy";

const pages: { id: Page; label: string }[] = [
  { id: "overview", label: "总览" },
  { id: "tasks", label: "任务" },
  { id: "traders", label: "交易员" },
  { id: "events", label: "事件" },
  { id: "orders", label: "订单" },
  { id: "positions", label: "持仓" },
  { id: "copy", label: "跟单" },
];

export function App() {
  const [page, setPage] = useState<Page>("overview");
  const [phase, setPhase] = useState<TaskPhase | "all">("all");
  const [traders, setTraders] = useState(() => readTraders(browserStore()));
  const counts = useMemo(() => taskCounts(tasks), []);
  const upcoming = nextTask(tasks);
  const [collectorLabel, setCollectorLabel] = useState("币安公开读取");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/collector/status");
        if (!response.ok) throw new Error("offline");
        const body = (await response.json()) as { running: boolean; mode?: string };
        if (!cancelled) {
          setCollectorLabel(
            body.mode === "binance-public" ? "币安公开读取" : body.running ? "采集运行中" : "币安公开读取",
          );
        }
      } catch {
        if (!cancelled) setCollectorLabel("币安公开读取");
      }
    }
    void load();
    const timer = setInterval(() => void load(), 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  function updateTraders(next: typeof traders) {
    setTraders(next);
    writeTraders(browserStore(), next);
  }

  return (
    <main className="app">
      <header className="topbar">
        <div className="brand">
          <h1>CopyPulse</h1>
          <p>Binance 公域带单监控 · 云端操作台</p>
        </div>
        <div className="pills">
          <span className="pill quiet">Phase 1</span>
          <span className="pill">{collectorLabel}</span>
        </div>
      </header>
      <nav className="nav" aria-label="页面">
        {pages.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={page === item.id ? "page" : undefined}
            onClick={() => setPage(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      {page === "overview" ? (
        <Overview counts={counts} nextTitle={upcoming ? `${upcoming.id} ${upcoming.title}` : "无"} traderCount={traders.length} enabledCount={traders.filter((trader) => trader.enabled).length} />
      ) : null}
      {page === "tasks" ? (
        <TaskList phase={phase} onPhase={setPhase} items={filterTasks(tasks, phase)} />
      ) : null}
      {page === "traders" ? <TraderBoard traders={traders} onChange={updateTraders} /> : null}
      {page === "events" || page === "orders" || page === "positions" || page === "copy" ? (
        <MonitorPanels page={page} />
      ) : null}
    </main>
  );
}

function browserStore(): KeyValueStore {
  return window.localStorage;
}
