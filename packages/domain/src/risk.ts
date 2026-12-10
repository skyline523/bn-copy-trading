import { compareDecimal, isMultipleOf } from "./decimal";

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
  minOrderQty?: string;
  quantityStep?: string | null;
  balance?: string | null;
  requiredBalance?: string | null;
  leverage?: number | null;
  maxLeverage?: number;
  positionQty?: string | null;
  maxPosition?: string;
  traderPositionQty?: string | null;
  maxTraderPosition?: string;
  positionMode?: "ONE_WAY" | "HEDGE" | null;
  accountPositionMode?: "ONE_WAY" | "HEDGE" | null;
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
  if (
    input.minOrderQty &&
    input.quantity &&
    compareDecimal(input.quantity, input.minOrderQty) < 0
  ) {
    reasons.push("quantity-below-min");
  }
  if (input.quantityStep && input.quantity && !isMultipleOf(input.quantity, input.quantityStep)) {
    reasons.push("quantity-precision");
  }
  if (
    input.balance != null &&
    input.requiredBalance != null &&
    compareDecimal(input.balance, input.requiredBalance) < 0
  ) {
    reasons.push("insufficient-balance");
  }
  if (input.leverage != null && input.maxLeverage != null && input.leverage > input.maxLeverage) {
    reasons.push("leverage-above-max");
  }
  if (
    input.positionQty != null &&
    input.maxPosition != null &&
    compareDecimal(input.positionQty, input.maxPosition) > 0
  ) {
    reasons.push("position-above-max");
  }
  if (
    input.traderPositionQty != null &&
    input.maxTraderPosition != null &&
    compareDecimal(input.traderPositionQty, input.maxTraderPosition) > 0
  ) {
    reasons.push("trader-position-above-max");
  }
  if (
    input.positionMode != null &&
    input.accountPositionMode != null &&
    input.positionMode !== input.accountPositionMode
  ) {
    reasons.push("position-mode");
  }
  if (input.openPositions >= input.maxOpenPositions) reasons.push("too-many-positions");
  if (compareDecimal(input.dailyLoss, input.dailyLossLimit) > 0) reasons.push("daily-loss");
  return { allow: reasons.length === 0, reasons };
}
