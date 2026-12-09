export interface PollState {
  id: string;
  enabled: boolean;
  inFlight: boolean;
  nextPollAt: number;
  intervalMs: number;
  unchangedStreak: number;
}

export function planPolls(states: PollState[], now: number, maxConcurrency: number): string[] {
  const slots = maxConcurrency - states.filter((state) => state.inFlight).length;
  if (slots <= 0) return [];
  return states
    .filter((state) => state.enabled && !state.inFlight && state.nextPollAt <= now)
    .sort((left, right) => left.nextPollAt - right.nextPollAt || left.id.localeCompare(right.id))
    .slice(0, slots)
    .map((state) => state.id);
}

export function successDelay(intervalMs: number, newEvents: number, unchangedStreak: number): number {
  if (newEvents > 0) return intervalMs;
  return Math.min(intervalMs + unchangedStreak * 500, 5_000);
}

export function failureDelay(input: {
  intervalMs: number;
  retryCount: number;
  retryAfterMs: number | null;
  random: () => number;
}): number {
  if (input.retryAfterMs !== null) return input.retryAfterMs;
  const exponential = Math.min(input.intervalMs * 2 ** input.retryCount, 60_000);
  const jitter = Math.floor(input.random() * Math.max(1, Math.floor(exponential * 0.2)));
  return exponential + jitter;
}
