import { addDecimal, compareDecimal, subtractDecimal } from "./decimal";

export type PositionAction = "OPENED" | "INCREASED" | "REDUCED" | "CLOSED" | "REVERSED" | "UNKNOWN";

export interface PositionFill {
  traderId: string;
  symbol: string;
  side: "BUY" | "SELL" | null;
  positionSide: "LONG" | "SHORT" | "BOTH" | null;
  executedQuantity: string | null;
  updatedAt: number | null;
}

export interface InferredPosition {
  traderId: string;
  symbol: string;
  positionSide: "LONG" | "SHORT" | "BOTH";
  quantity: string;
  confidence: "UNVERIFIED";
  lastAction: PositionAction;
  label: "本地推算";
  roundId: string | null;
}

export function inferPositions(fills: PositionFill[]): InferredPosition[] {
  const groups = new Map<string, InferredPosition & { signed: string }>();
  for (const fill of fills) {
    if (!fill.positionSide || !fill.side || !fill.executedQuantity) continue;
    const key = `${fill.traderId}|${fill.symbol}|${fill.positionSide}`;
    const current = groups.get(key) ?? {
      traderId: fill.traderId,
      symbol: fill.symbol,
      positionSide: fill.positionSide,
      quantity: "0",
      confidence: "UNVERIFIED" as const,
      lastAction: "UNKNOWN" as const,
      label: "本地推算" as const,
      roundId: null,
      signed: "0",
    };
    const next = applyFill(current.signed, fill.positionSide, fill.side, fill.executedQuantity);
    if (!next) {
      current.lastAction = "UNKNOWN";
      groups.set(key, current);
      continue;
    }
    current.signed = next.signed;
    current.quantity = next.quantity;
    current.lastAction = next.action;
    current.roundId =
      compareDecimal(next.signed, "0") === 0
        ? null
        : `${fill.traderId}:${fill.symbol}:${fill.positionSide}`;
    groups.set(key, current);
  }
  return [...groups.values()].map(({ signed: _signed, ...position }) => position);
}

export function comparePositionSnapshots(
  inferred: InferredPosition[],
  reported: Array<{ traderId: string; symbol: string; positionSide: string; quantity: string }>,
): Array<{ key: string; inferred: string; reported: string }> {
  const differences = [];
  for (const row of reported) {
    const match = inferred.find(
      (position) =>
        position.traderId === row.traderId &&
        position.symbol === row.symbol &&
        position.positionSide === row.positionSide,
    );
    const inferredQuantity = match?.quantity ?? "0";
    if (compareDecimal(inferredQuantity, row.quantity) !== 0) {
      differences.push({
        key: `${row.traderId}|${row.symbol}|${row.positionSide}`,
        inferred: inferredQuantity,
        reported: row.quantity,
      });
    }
  }
  return differences;
}

function applyFill(
  signed: string,
  positionSide: "LONG" | "SHORT" | "BOTH",
  side: "BUY" | "SELL",
  quantity: string,
): { signed: string; quantity: string; action: PositionAction } | null {
  const increasing =
    (positionSide === "LONG" && side === "BUY") ||
    (positionSide === "SHORT" && side === "SELL") ||
    (positionSide === "BOTH" && side === "BUY");
  const decreasing =
    (positionSide === "LONG" && side === "SELL") ||
    (positionSide === "SHORT" && side === "BUY") ||
    (positionSide === "BOTH" && side === "SELL");
  if (!increasing && !decreasing) return null;
  const hedge = positionSide === "LONG" || positionSide === "SHORT";
  if (hedge && decreasing && compareDecimal(signed, "0") <= 0) {
    return { signed, quantity: absoluteDecimal(signed), action: "UNKNOWN" };
  }
  const before = signed;
  const after = increasing ? addDecimal(signed, quantity) : subtractDecimal(signed, quantity);
  if (hedge && compareDecimal(after, "0") < 0) {
    return { signed, quantity: absoluteDecimal(signed), action: "UNKNOWN" };
  }
  return { signed: after, quantity: absoluteDecimal(after), action: actionFor(before, after) };
}

function actionFor(before: string, after: string): PositionAction {
  const beforeZero = compareDecimal(before, "0") === 0;
  const afterZero = compareDecimal(after, "0") === 0;
  const beforeSign = Math.sign(compareDecimal(before, "0"));
  const afterSign = Math.sign(compareDecimal(after, "0"));
  if (beforeZero && !afterZero) return "OPENED";
  if (!beforeZero && afterZero) return "CLOSED";
  if (beforeSign !== 0 && afterSign !== 0 && beforeSign !== afterSign) return "REVERSED";
  if (compareDecimal(absoluteDecimal(after), absoluteDecimal(before)) > 0) return "INCREASED";
  if (compareDecimal(absoluteDecimal(after), absoluteDecimal(before)) < 0) return "REDUCED";
  return "UNKNOWN";
}

function absoluteDecimal(value: string): string {
  return value.startsWith("-") ? value.slice(1) : value;
}
