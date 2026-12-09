import type { TaskItem, TaskPhase, TaskStatus } from "./model";

const phases: { id: TaskPhase | "all"; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "P0", label: "Phase 0" },
  { id: "P1", label: "Phase 1" },
  { id: "P2", label: "Phase 2" },
  { id: "P3", label: "Phase 3" },
];

const statusLabel: Record<TaskStatus, string> = {
  done: "已完成",
  partial: "部分完成",
  todo: "未开始",
  blocked: "阻塞",
};

export function TaskList({
  phase,
  onPhase,
  items,
}: {
  phase: TaskPhase | "all";
  onPhase: (phase: TaskPhase | "all") => void;
  items: TaskItem[];
}) {
  return (
    <section>
      <div className="filters" role="tablist" aria-label="阶段">
        {phases.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={phase === item.id}
            onClick={() => onPhase(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="stack">
        {items.map((item) => (
          <article className="task" key={item.id}>
            <code>{item.id}</code>
            <div>
              <h3>{item.title}</h3>
              <p className="muted">{item.acceptance}</p>
            </div>
            <span className={`badge ${item.status}`}>{statusLabel[item.status]}</span>
          </article>
        ))}
      </div>
    </section>
  );
}
