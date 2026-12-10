export type TaskStatus = "done" | "partial" | "todo" | "blocked";
export type TaskPhase = "P0" | "P1" | "P2" | "P3";

export interface TaskItem {
  id: string;
  phase: TaskPhase;
  title: string;
  status: TaskStatus;
  acceptance: string;
}

export interface TraderDraft {
  portfolioId: string;
  nickname: string;
  pollIntervalMs: string;
  enabled: boolean;
}

export interface StoredTrader {
  id: string;
  portfolioId: string;
  nickname: string;
  enabled: boolean;
  pollIntervalMs: number;
  lastSuccessAt?: number | null;
  lastError?: string | null;
  lastEventAt?: number | null;
}

export interface ValidTrader {
  portfolioId: string;
  nickname: string;
  enabled: boolean;
  pollIntervalMs: number;
}

export type ValidationResult = { ok: true; value: ValidTrader } | { ok: false; errors: string[] };

export const tasks: TaskItem[] = [
  {
    id: "P0-1.1",
    phase: "P0",
    title: "Monorepo 骨架",
    status: "done",
    acceptance: "pnpm workspace 和 Turborepo 配置存在。",
  },
  {
    id: "P0-1.2",
    phase: "P0",
    title: "TypeScript、ESLint、Prettier、Vitest",
    status: "done",
    acceptance: "pnpm lint、pnpm test、pnpm typecheck 可以通过。",
  },
  {
    id: "P0-1.3",
    phase: "P0",
    title: "环境变量示例和运行说明",
    status: "done",
    acceptance: ".env.example 与 traders.example.json 可复制后校验。",
  },
  {
    id: "P0-1.4",
    phase: "P0",
    title: "标准订单、事件和交易员模型",
    status: "done",
    acceptance: "金额字段只接受十进制字符串。",
  },
  {
    id: "P0-1.5",
    phase: "P0",
    title: "环境变量解析",
    status: "done",
    acceptance: "默认轮询间隔 1000ms，并发数限制在 1 到 10。",
  },
  {
    id: "P0-1.6",
    phase: "P0",
    title: "日志脱敏",
    status: "done",
    acceptance: "密钥、Cookie 和 Authorization 不会进入日志。",
  },
  {
    id: "P0-1.7",
    phase: "P0",
    title: "SQLite 表和迁移",
    status: "done",
    acceptance: "迁移能建表，重复的订单键会被唯一索引拒绝。",
  },
  {
    id: "P0-1.8",
    phase: "P0",
    title: "Collector 配置校验",
    status: "done",
    acceptance: "check 只校验配置。dev 和 once 才会轮询公开订单。",
  },
  {
    id: "P0-2.1",
    phase: "P0",
    title: "构造公开 order-history 请求",
    status: "done",
    acceptance: "请求头不含 Cookie、Token 或 Authorization。",
  },
  {
    id: "P0-2.2",
    phase: "P0",
    title: "发送请求并分类错误",
    status: "done",
    acceptance: "超时、429、5xx、非法 JSON 和空响应都有明确错误码。",
  },
  {
    id: "P0-2.3",
    phase: "P0",
    title: "保存真实 Fixture 并映射字段",
    status: "done",
    acceptance: "映射只依据已捕获响应。没有订单 ID 时标记为低可信度。",
  },
  {
    id: "P0-2.4",
    phase: "P0",
    title: "字段变化告警",
    status: "done",
    acceptance: "字段名变化会留下 PARSER_SCHEMA_CHANGED，并保留原始响应。",
  },
  {
    id: "P0-3.1",
    phase: "P0",
    title: "读取多个交易员",
    status: "done",
    acceptance: "关闭的交易员不发请求。每个交易员使用自己的间隔，否则用环境变量。",
  },
  {
    id: "P0-3.2",
    phase: "P0",
    title: "有界并发队列",
    status: "done",
    acceptance: "并发数受配置限制，默认 3。",
  },
  {
    id: "P0-3.3",
    phase: "P0",
    title: "独立轮询状态",
    status: "done",
    acceptance: "一个交易员失败不影响其他交易员。",
  },
  {
    id: "P0-3.4",
    phase: "P0",
    title: "退避、抖动和 Retry-After",
    status: "done",
    acceptance: "429 遵守 Retry-After，其他失败指数退避。",
  },
  {
    id: "P0-3.5",
    phase: "P0",
    title: "重叠窗口",
    status: "done",
    acceptance: "最新分页的边界更新不会被跳过。",
  },
  {
    id: "P0-3.6",
    phase: "P0",
    title: "优雅退出",
    status: "done",
    acceptance: "收到停止信号后不再领取新请求，并等待在途请求。",
  },
  {
    id: "P0-3.7",
    phase: "P0",
    title: "60 分钟多交易员运行",
    status: "done",
    acceptance: "至少 3 个交易员连续运行 60 分钟且进程不崩溃。",
  },
  {
    id: "P0-4.1",
    phase: "P0",
    title: "订单键、版本摘要和去重键",
    status: "done",
    acceptance: "采集循环用订单键和版本摘要去重。",
  },
  {
    id: "P0-4.2",
    phase: "P0",
    title: "识别新订单和订单更新",
    status: "done",
    acceptance: "重复响应不产生新事件，字段变化才输出更新。",
  },
  {
    id: "P0-4.3",
    phase: "P0",
    title: "事务写入原始响应、订单和事件",
    status: "done",
    acceptance: "唯一约束能挡住重复订单和重复事件。",
  },
  {
    id: "P0-4.4",
    phase: "P0",
    title: "分页边界测试",
    status: "done",
    acceptance: "Fixture 能证明重叠窗口没有漏掉边界更新。",
  },
  {
    id: "P0-5.1",
    phase: "P0",
    title: "终端事件行",
    status: "done",
    acceptance: "只打印来源里真实存在的字段。",
  },
  {
    id: "P0-5.2",
    phase: "P0",
    title: "耗时分位数和 observedLag",
    status: "done",
    acceptance: "轮询间隔、请求耗时、检测耗时和观测延迟分开报告。",
  },
  {
    id: "P0-5.3",
    phase: "P0",
    title: "60 分钟实测报告",
    status: "done",
    acceptance: "报告写明限流、重复、可疑漏单和测不到的上游延迟。",
  },
  {
    id: "P1-1",
    phase: "P1",
    title: "交易员 API",
    status: "done",
    acceptance: "本地 API 可以增改启停和删除交易员。",
  },
  {
    id: "P1-2",
    phase: "P1",
    title: "事件、订单和采集状态 API",
    status: "done",
    acceptance: "可以分页筛选事件、订单和延迟指标。",
  },
  {
    id: "P1-3",
    phase: "P1",
    title: "事件推送和采集锁",
    status: "done",
    acceptance: "新事件从 Collector 经数据库到达页面。",
  },
  {
    id: "P1-4",
    phase: "P1",
    title: "监控页面",
    status: "done",
    acceptance: "总览、事件和订单展示采集结果，事件类型有文字标签。",
  },
  {
    id: "P2-1",
    phase: "P2",
    title: "按成交数量推算持仓",
    status: "done",
    acceptance: "推算结果标明本地推算，数据断层标记为未核验。",
  },
  {
    id: "P2-2",
    phase: "P2",
    title: "复盘、筛选和 CSV",
    status: "done",
    acceptance: "导出保持十进制字符串，并能按交易员、交易对和时间筛选。",
  },
  {
    id: "P3-1",
    phase: "P3",
    title: "模拟跟单，默认不发真实单",
    status: "done",
    acceptance: "密钥只留在后端，先使用测试网或模拟模式。",
  },
  {
    id: "P3-2",
    phase: "P3",
    title: "风控、幂等和紧急停止",
    status: "done",
    acceptance: "重复信号不会重复下单，并有全局停止开关。",
  },
];

const placeholderId = /replace_with/i;

export function portfolioIdFromText(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes("/")) {
    return trimmed.match(/(\d{6,})/)?.[1] ?? trimmed;
  }
  return trimmed;
}

export function validateTraderDraft(
  draft: TraderDraft,
  existing: Pick<StoredTrader, "portfolioId">[],
): ValidationResult {
  const errors: string[] = [];
  const portfolioId = portfolioIdFromText(draft.portfolioId);
  const nickname = draft.nickname.trim();
  const intervalText = draft.pollIntervalMs.trim();

  if (portfolioId.length === 0) errors.push("填写公开 Portfolio ID。");
  if (placeholderId.test(portfolioId)) {
    errors.push("把 REPLACE_WITH_PUBLIC_PORTFOLIO_ID 换成真实的公开 Portfolio ID。");
  }
  if (nickname.length === 0) errors.push("填写昵称。");
  if (existing.some((trader) => trader.portfolioId === portfolioId)) {
    errors.push("这个 Portfolio ID 已经在清单里。");
  }

  if (!/^\d+$/.test(intervalText)) {
    errors.push("轮询间隔使用整数毫秒。");
    return { ok: false, errors };
  }

  const pollIntervalMs = Number(intervalText);
  if (pollIntervalMs < 1000) {
    errors.push("接口限额确认前，轮询间隔保持 1000ms 或更长。");
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { portfolioId, nickname, enabled: draft.enabled, pollIntervalMs },
  };
}

export function createTrader(value: ValidTrader, id: string): StoredTrader {
  return { id, ...value };
}

export function taskCounts(items: TaskItem[]): Record<TaskStatus, number> {
  return items.reduce(
    (counts, item) => {
      counts[item.status] += 1;
      return counts;
    },
    { done: 0, partial: 0, todo: 0, blocked: 0 },
  );
}

export function nextTask(items: TaskItem[]): TaskItem | undefined {
  return items.find((item) => item.status === "todo");
}

export function filterTasks(items: TaskItem[], phase: TaskPhase | "all"): TaskItem[] {
  if (phase === "all") return items;
  return items.filter((item) => item.phase === phase);
}
