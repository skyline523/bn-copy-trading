import { useMemo, useState } from "react";
import { filterTasks, nextTask, taskCounts, tasks, type TaskPhase } from "./model";
import { Overview } from "./Overview";
import { TaskList } from "./TaskList";
import { TraderBoard } from "./TraderBoard";
import { readTraders, writeTraders, type KeyValueStore } from "./storage";

type Page = "overview" | "tasks" | "traders";

const pages: { id: Page; label: string }[] = [
  { id: "overview", label: "总览" },
  { id: "tasks", label: "任务" },
  { id: "traders", label: "交易员" },
];

export function App() {
  const [page, setPage] = useState<Page>("overview");
  const [phase, setPhase] = useState<TaskPhase | "all">("all");
  const [traders, setTraders] = useState(() => readTraders(browserStore()));
  const counts = useMemo(() => taskCounts(tasks), []);
  const upcoming = nextTask(tasks);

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
          <span className="pill quiet">Phase 0</span>
          <span className="pill">采集未启动</span>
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
    </main>
  );
}

function browserStore(): KeyValueStore {
  return window.localStorage;
}
