export function percentile(values: number[], percentileValue: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const rank = Math.ceil((percentileValue / 100) * sorted.length) - 1;
  const index = Math.min(sorted.length - 1, Math.max(0, rank));
  return sorted[index] ?? null;
}

export function summarizeDurations(values: number[]): {
  p50: number | null;
  p95: number | null;
  p99: number | null;
} {
  return {
    p50: percentile(values, 50),
    p95: percentile(values, 95),
    p99: percentile(values, 99),
  };
}

export function observedLagMs(detectedAt: number, exchangeTime: number | null): number | null {
  if (exchangeTime === null) return null;
  return detectedAt - exchangeTime;
}

export function clockSkewMs(localNow: number, referenceNow: number): number {
  return localNow - referenceNow;
}
