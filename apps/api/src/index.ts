export const API_PHASE = "phase-1" as const;

export function apiStatus(): string {
  return "HTTP API starts in Phase 1, after the collector is accepted.";
}
