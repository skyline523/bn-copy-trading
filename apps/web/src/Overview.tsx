import { useEffect, useState } from "react";
import type { TaskStatus } from "./model";

const questions = [
  "能否稳定拿到指定交易员的公开操作记录？",
  "从接口出现新记录，到本地发现它，延迟是多少？",
  "能否分清新订单、更新、部分成交、完全成交，以及开平仓？",
];

export function Overview({
  counts,
  nextTitle,
  traderCount,
  enabledCount,
}: {
  counts: Record<TaskStatus, number>;
  nextTitle: string;
  traderCount: number;
  enabledCount: number;
}) {
  const [live, setLive] = useState<{
    running: boolean;
    latestSuccessAt: number | null;
    latestError: { code: string; at: number } | null;
    traders: number;
    enabledTraders: number;
    successRate: number | null;
    p50: number | null;
    p95: number | null;
    recentEvents: number;
    mode?: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [statusResponse, metricsResponse] = await Promise.all([
          fetch("/api/collector/status"),
          fetch("/api/collector/metrics"),
        ]);
        if (!statusResponse.ok || !metricsResponse.ok) return;
        const status = (await statusResponse.json()) as {
          running: boolean;
          mode?: string;
          note?: string;
          latestSuccessAt: number | null;
          latestError: { code: string; at: number } | null;
          traders: number;
          enabledTraders: number;
        };
        const metrics = (await metricsResponse.json()) as {
          successRate: number | null;
          p50: number | null;
          p95: number | null;
          recentEvents: number;
        };
        if (!cancelled) setLive({ ...status, ...metrics });
      } catch {
        if (!cancelled) setLive(null);
      }
    }
    void load();
    const timer = setInterval(() => void load(), 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  return (
    <div className="stack">
      <section className="panel">
        <h2>现在可以做什么</h2>
        <p className="lede">
          {live?.mode === "binance-public"
            ? "接口已接通。事件、订单和持仓会按这台浏览器里保存的公开 Portfolio ID，向币安读取带单记录。"
            : live
              ? `采集器${live.running ? "运行中" : "已停止"}。启用交易员 ${live.enabledTraders}。最近成功 ${live.latestSuccessAt ?? "还没有"}。最近错误 ${live.latestError?.code ?? "无"}。近一分钟成功率 ${live.successRate === null ? "还没有" : `${Math.round(live.successRate * 100)}%`}，请求耗时 P50 ${live.p50 ?? "空"} ms，P95 ${live.p95 ?? "空"} ms，最近事件 ${live.recentEvents}。`
              : "本地 API 未连接时，这里只显示任务数量。连上 API 后会显示采集状态、成功率和请求耗时。"}
        </p>
      </section>
      <section className="stats" aria-label="当前数量">
        <article className="card stat">
          <strong>{live ? live.traders : traderCount}</strong>
          <span>{live ? "API 交易员" : "浏览器里的交易员"}</span>
        </article>
        <article className="card stat">
          <strong>{live ? live.enabledTraders : enabledCount}</strong>
          <span>{live ? "API 启用交易员" : "浏览器里标记为启用"}</span>
        </article>
        <article className="card stat">
          <strong>{counts.done}</strong>
          <span>已完成任务</span>
        </article>
        <article className="card stat">
          <strong>{counts.todo}</strong>
          <span>未开始任务</span>
        </article>
      </section>
      <section className="grid">
        {questions.map((question, index) => (
          <article className="card" key={question}>
            <p className="meta">Phase 0 问题 {index + 1}</p>
            <h2>{question}</h2>
            <p className="muted">60 分钟记录在仓库报告里。orderUpdateTime 的含义还没有被证明。</p>
          </article>
        ))}
      </section>
      <section className="panel">
        <p className="meta">下一件工程任务</p>
        <h2>{nextTitle}</h2>
        <p className="muted">
          任务索引和采集结果是两套数据。连上 API 后，总览里的交易员数来自数据库。
        </p>
      </section>
    </div>
  );
}
