import { compareDecimal } from "./decimal";

export interface RiskInput {
  killSwitch: boolean;
  tradingEnabled: boolean;
  traderEnabled: boolean;
  symbol: string;
  whitelist: string[];
  quantity: string | null;
  maxOrderQty: string;
  openPositions: number;
  maxOpenPositions: number;
  dailyLoss: string;
  dailyLossLimit: string;
}

export interface RiskDecision {
  allow: boolean;
  reasons: string[];
}

export function evaluateRisk(input: RiskInput): RiskDecision {
  const reasons: string[] = [];
  if (input.killSwitch) reasons.push("kill-switch");
  if (!input.tradingEnabled) reasons.push("trading-disabled");
  if (!input.traderEnabled) reasons.push("trader-not-enabled");
  if (!input.whitelist.includes(input.symbol)) reasons.push("symbol-not-whitelisted");
  if (!input.quantity) reasons.push("missing-quantity");
  if (input.quantity && compareDecimal(input.quantity, input.maxOrderQty) > 0) {
    reasons.push("quantity-above-max");
  }
  if (input.openPositions >= input.maxOpenPositions) reasons.push("too-many-positions");
  if (compareDecimal(input.dailyLoss, input.dailyLossLimit) > 0) reasons.push("daily-loss");
  return { allow: reasons.length === 0, reasons };
}
