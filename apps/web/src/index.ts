export const WEB_PHASE = "cloud-console" as const;

export function webStatus(): string {
  return "Cloud console lists tasks and browser-local traders. The Phase 1 monitor reads the API, not Binance.";
}
