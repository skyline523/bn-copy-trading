import {
  failureDelay,
  planPolls,
  successDelay,
  type PollState,
} from "@copypulse/domain/schedule";

export interface ScheduledTrader {
  id: string;
  portfolioId: string;
  nickname: string;
  enabled: boolean;
  pollIntervalMs: number;
}

export interface PollOutcome {
  ok: boolean;
  retryAfterMs: number | null;
  durationMs: number;
  processingMs: number;
  records: number;
  newEvents: number;
  statusCode: number | null;
  lines: string[];
  latestExchangeTime: number | null;
}

export async function runScheduler(input: {
  traders: ScheduledTrader[];
  maxConcurrency: number;
  maxRetry?: number;
  once: boolean;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  random: () => number;
  shouldStop: () => boolean;
  pollTrader: (trader: ScheduledTrader, pageNumber: number) => Promise<PollOutcome>;
}): Promise<{ polls: number }> {
  const maxRetry = input.maxRetry ?? 3;
  const states = new Map<
    string,
    PollState & {
      retryCount: number;
      pageTurns: number;
      lastSuccessAt: number | null;
      lastSeenOrderTime: number | null;
    }
  >();
  for (const trader of input.traders) {
    states.set(trader.id, {
      id: trader.id,
      enabled: trader.enabled,
      inFlight: false,
      nextPollAt: 0,
      intervalMs: trader.pollIntervalMs,
      unchangedStreak: 0,
      retryCount: 0,
      pageTurns: 0,
      lastSuccessAt: null,
      lastSeenOrderTime: null,
    });
  }
  const byId = new Map(input.traders.map((trader) => [trader.id, trader]));
  let polls = 0;
  const seen = new Set<string>();

  const step = async () => {
    const chosen = planPolls([...states.values()], input.now(), input.maxConcurrency);
    await Promise.all(
      chosen.map(async (id) => {
        const state = states.get(id);
        const trader = byId.get(id);
        if (!state || !trader) return;
        state.inFlight = true;
        state.pageTurns += 1;
        const pageNumber = state.pageTurns % 10 === 0 ? 2 : 1;
        try {
          const outcome = await input.pollTrader(trader, pageNumber);
          polls += 1;
          if (outcome.ok) {
            state.retryCount = 0;
            state.lastSuccessAt = input.now();
            if (outcome.latestExchangeTime !== null) {
              state.lastSeenOrderTime = outcome.latestExchangeTime;
            }
            state.unchangedStreak = outcome.newEvents > 0 ? 0 : state.unchangedStreak + 1;
            state.nextPollAt =
              input.now() + successDelay(state.intervalMs, outcome.newEvents, state.unchangedStreak);
          } else {
            state.retryCount = Math.min(state.retryCount + 1, maxRetry);
            state.nextPollAt =
              input.now() +
              failureDelay({
                intervalMs: state.intervalMs,
                retryCount: state.retryCount,
                retryAfterMs: outcome.retryAfterMs,
                random: input.random,
              });
          }
        } finally {
          state.inFlight = false;
          seen.add(id);
        }
      }),
    );
  };

  if (input.once) {
    while (
      !input.shouldStop() &&
      [...states.values()].some((state) => state.enabled && !seen.has(state.id))
    ) {
      await step();
    }
    return { polls };
  }

  while (!input.shouldStop()) {
    await step();
    if (input.shouldStop()) break;
    const waiting = [...states.values()].filter((state) => state.enabled);
    const nextAt = Math.min(...waiting.map((state) => state.nextPollAt));
    const delay = Number.isFinite(nextAt) ? Math.max(0, nextAt - input.now()) : input.now();
    await input.sleep(Math.min(delay, 1_000));
  }
  return { polls };
}
