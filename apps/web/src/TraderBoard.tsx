import { useEffect, useState, type FormEvent } from "react";
import { createTrader, validateTraderDraft, type StoredTrader, type TraderDraft } from "./model";

const emptyDraft: TraderDraft = {
  portfolioId: "",
  nickname: "",
  pollIntervalMs: "1000",
  enabled: true,
};

export function TraderBoard({
  traders,
  onChange,
}: {
  traders: StoredTrader[];
  onChange: (traders: StoredTrader[]) => void;
}) {
  const [draft, setDraft] = useState<TraderDraft>(emptyDraft);
  const [errors, setErrors] = useState<string[]>([]);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [source, setSource] = useState<"browser" | "api">("browser");
  const [rows, setRows] = useState<StoredTrader[]>(traders);
  const visible = source === "api" ? rows : traders;

  useEffect(() => {
    void refreshApi();
  }, []);

  async function refreshApi(): Promise<boolean> {
    try {
      const response = await fetch("/api/traders");
      if (!response.ok) return false;
      const body = (await response.json()) as unknown;
      if (!Array.isArray(body)) return false;
      setRows(body as StoredTrader[]);
      setSource("api");
      return true;
    } catch {
      return false;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateTraderDraft(draft, visible);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    if (source === "api") {
      const response = await fetch("/api/traders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(result.value),
      });
      if (!response.ok) {
        setErrors(["保存到 API 失败。"]);
        return;
      }
      await refreshApi();
    } else {
      onChange([createTrader(result.value, crypto.randomUUID()), ...traders]);
    }
    setDraft(emptyDraft);
    setErrors([]);
  }

  return (
    <div className="stack">
      <section className="panel">
        <h2>添加公开交易员</h2>
        <p className="lede">
          {source === "api"
            ? "清单保存在本地数据库里，采集器读取的是这份数据。"
            : "填公开 Portfolio ID 后，事件页会向币安公开接口读取该交易员的带单记录。"}
        </p>
        <form className="form" onSubmit={submit}>
          <label>
            Portfolio ID 或主页链接
            <input
              value={draft.portfolioId}
              onChange={(event) => setDraft({ ...draft, portfolioId: event.target.value })}
              name="portfolioId"
              autoComplete="off"
            />
          </label>
          <label>
            昵称
            <input
              value={draft.nickname}
              onChange={(event) => setDraft({ ...draft, nickname: event.target.value })}
              name="nickname"
              autoComplete="off"
            />
          </label>
          <label>
            间隔（毫秒）
            <input
              value={draft.pollIntervalMs}
              onChange={(event) => setDraft({ ...draft, pollIntervalMs: event.target.value })}
              name="pollIntervalMs"
              inputMode="numeric"
            />
          </label>
          <button className="primary" type="submit">
            添加
          </button>
        </form>
        <label className="check">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
          />
          启用监控
        </label>
        {errors.length > 0 ? (
          <ul className="errors">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        ) : null}
      </section>
      {visible.length === 0 ? (
        <section className="panel empty">
          <h2>还没有交易员</h2>
          <p className="muted">添加一个公开主页上的 Portfolio ID。示例文件里的占位 ID 不能保存。</p>
        </section>
      ) : (
        <div className="trader-list">
          {visible.map((trader) => (
            <article className="trader" key={trader.id}>
              <div>
                <h3>{trader.nickname}</h3>
                <p className="meta">
                  <code>{trader.portfolioId}</code>
                  {" · "}
                  {trader.pollIntervalMs}ms · {trader.enabled ? "启用" : "暂停"}
                </p>
                <p className="muted">
                  最近成功 {formatTime(trader.lastSuccessAt)} · 最近错误 {trader.lastError ?? "无"}{" "}
                  · 最近事件 {formatTime(trader.lastEventAt)}
                </p>
              </div>
              <div className="actions">
                <button
                  type="button"
                  aria-pressed={trader.enabled}
                  onClick={() => void toggleTrader(trader)}
                >
                  {trader.enabled ? "暂停" : "启用"}
                </button>
                {pendingDelete === trader.id ? (
                  <>
                    <button
                      className="danger"
                      type="button"
                      onClick={() => void removeTrader(trader.id)}
                    >
                      确认删除
                    </button>
                    <button type="button" onClick={() => setPendingDelete(null)}>
                      取消
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => setPendingDelete(trader.id)}>
                    删除
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );

  async function toggleTrader(trader: StoredTrader) {
    if (source === "api") {
      await fetch(`/api/traders/${trader.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: !trader.enabled }),
      });
      await refreshApi();
      return;
    }
    onChange(
      traders.map((item) => (item.id === trader.id ? { ...item, enabled: !item.enabled } : item)),
    );
  }

  async function removeTrader(id: string) {
    if (source === "api") {
      await fetch(`/api/traders/${id}`, { method: "DELETE" });
      await refreshApi();
    } else {
      onChange(traders.filter((item) => item.id !== id));
    }
    setPendingDelete(null);
  }
}

function formatTime(value: number | null | undefined): string {
  if (value == null) return "还没有";
  return new Date(value).toISOString().slice(0, 19).replace("T", " ");
}
