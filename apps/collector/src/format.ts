import type { MonitorEvent } from "@copypulse/contracts";

export function formatStamp(now: Date): string {
  const hours = String(now.getUTCHours()).padStart(2, "0");
  const minutes = String(now.getUTCMinutes()).padStart(2, "0");
  const seconds = String(now.getUTCSeconds()).padStart(2, "0");
  const millis = String(now.getUTCMilliseconds()).padStart(3, "0");
  return `${hours}:${minutes}:${seconds}.${millis}Z`;
}

export function formatMonitorLine(now: Date, level: string, message: string): string {
  return `[${formatStamp(now)}] [${level}] ${message}`;
}

export function formatEventLine(now: Date, nickname: string, event: MonitorEvent): string {
  const tag =
    event.eventType === "ORDER_DISCOVERED"
      ? "NEW_ORDER"
      : event.eventType === "ORDER_UPDATED"
        ? "ORDER_UPDATED"
        : event.eventType;
  const parts = [`trader=${nickname}`];
  const symbol = textField(event.payload.symbol);
  const side = textField(event.payload.side);
  const quantity = textField(event.payload.executedQuantity);
  const price = textField(event.payload.price);
  const status = textField(event.payload.status);
  if (symbol) parts.push(`symbol=${symbol}`);
  if (side) parts.push(`side=${side}`);
  if (quantity) parts.push(`qty=${quantity}`);
  if (price) parts.push(`price=${price}`);
  if (status) parts.push(`status=${status}`);
  if (event.orderId) parts.push(`orderId=${event.orderId}`);
  return formatMonitorLine(now, tag, parts.join(" "));
}

export function formatMetricLine(
  now: Date,
  nickname: string,
  processingMs: number,
  observedLag: number | null,
): string {
  const lag = observedLag === null ? "observedLag=missing" : `observedLag=${observedLag}ms`;
  return formatMonitorLine(now, "METRIC", `trader=${nickname} ${lag} processing=${processingMs}ms`);
}

function textField(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
