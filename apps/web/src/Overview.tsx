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
  return (
    <div className="stack">
      <section className="panel">
        <h2>现在可以做什么</h2>
        <p className="lede">
          在这个页面查看工程任务，并把公开 Portfolio ID 记在当前浏览器里。采集循环还没有向
          Binance 发送请求，所以这里没有实盘延迟、订单或持仓。
        </p>
      </section>
      <section className="stats" aria-label="当前数量">
        <article className="card stat">
          <strong>{traderCount}</strong>
          <span>已保存交易员</span>
        </article>
        <article className="card stat">
          <strong>{enabledCount}</strong>
          <span>标记为启用</span>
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
            <p className="muted">尚未测量</p>
          </article>
        ))}
      </section>
      <section className="panel">
        <p className="meta">下一件工程任务</p>
        <h2>{nextTitle}</h2>
        <p className="muted">
          先用真实公开响应保存 Fixture，再写字段映射。页面上的交易员清单不会触发这次请求。
        </p>
      </section>
    </div>
  );
}
