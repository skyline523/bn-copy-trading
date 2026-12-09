import { useState, type FormEvent } from "react";
import {
  createTrader,
  validateTraderDraft,
  type StoredTrader,
  type TraderDraft,
} from "./model";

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

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateTraderDraft(draft, traders);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    onChange([createTrader(result.value, crypto.randomUUID()), ...traders]);
    setDraft(emptyDraft);
    setErrors([]);
  }

  return (
    <div className="stack">
      <section className="panel">
        <h2>添加公开交易员</h2>
        <p className="lede">
          清单保存在这台浏览器里。采集器开始轮询之前，保存交易员不会向 Binance 发请求。
        </p>
        <form className="form" onSubmit={submit}>
          <label>
            Portfolio ID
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
      {traders.length === 0 ? (
        <section className="panel empty">
          <h2>还没有交易员</h2>
          <p className="muted">添加一个公开主页上的 Portfolio ID。示例文件里的占位 ID 不能保存。</p>
        </section>
      ) : (
        <div className="trader-list">
          {traders.map((trader) => (
            <article className="trader" key={trader.id}>
              <div>
                <h3>{trader.nickname}</h3>
                <p className="meta">
                  <code>{trader.portfolioId}</code>
                  {" · "}
                  {trader.pollIntervalMs}ms · {trader.enabled ? "启用" : "暂停"}
                </p>
              </div>
              <div className="actions">
                <button
                  type="button"
                  aria-pressed={trader.enabled}
                  onClick={() =>
                    onChange(
                      traders.map((item) =>
                        item.id === trader.id ? { ...item, enabled: !item.enabled } : item,
                      ),
                    )
                  }
                >
                  {trader.enabled ? "暂停" : "启用"}
                </button>
                {pendingDelete === trader.id ? (
                  <>
                    <button
                      className="danger"
                      type="button"
                      onClick={() => {
                        onChange(traders.filter((item) => item.id !== trader.id));
                        setPendingDelete(null);
                      }}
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
}
