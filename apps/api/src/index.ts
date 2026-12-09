export const API_PHASE = "local-api" as const;

export function apiStatus(): string {
  return "HTTP API serves traders, events, orders, positions, and simulated copy decisions.";
}
