export function compareDecimal(left: string, right: string): number {
  const a = normalize(left);
  const b = normalize(right);
  if (a.sign !== b.sign) return a.sign < b.sign ? -1 : 1;
  const scale = Math.max(a.scale, b.scale);
  const aDigits = a.digits * 10n ** BigInt(scale - a.scale);
  const bDigits = b.digits * 10n ** BigInt(scale - b.scale);
  if (aDigits === bDigits) return 0;
  const magnitude = aDigits > bDigits ? 1 : -1;
  return a.sign < 0 ? -magnitude : magnitude;
}

export function addDecimal(left: string, right: string): string {
  return combine(left, right, 1n);
}

export function subtractDecimal(left: string, right: string): string {
  return combine(left, right, -1n);
}

export function isMultipleOf(value: string, step: string): boolean {
  const amount = normalize(value);
  const unit = normalize(step);
  const scale = Math.max(amount.scale, unit.scale);
  const amountDigits = amount.digits * 10n ** BigInt(scale - amount.scale);
  const unitDigits = unit.digits * 10n ** BigInt(scale - unit.scale);
  if (unitDigits === 0n) return false;
  return amountDigits % unitDigits === 0n;
}

function combine(left: string, right: string, rightSign: bigint): string {
  const a = normalize(left);
  const b = normalize(right);
  const scale = Math.max(a.scale, b.scale);
  const aDigits = a.sign * a.digits * 10n ** BigInt(scale - a.scale);
  const bDigits = rightSign * b.sign * b.digits * 10n ** BigInt(scale - b.scale);
  return fromScaled(aDigits + bDigits, scale);
}

function normalize(value: string): { sign: bigint; digits: bigint; scale: number } {
  if (!/^-?\d+(\.\d+)?$/.test(value)) throw new Error(`Invalid decimal: ${value}`);
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = value.replace("-", "").split(".");
  return {
    sign: negative ? -1n : 1n,
    digits: BigInt(`${whole}${fraction}`),
    scale: fraction.length,
  };
}

function fromScaled(digits: bigint, scale: number): string {
  const negative = digits < 0n;
  const absolute = negative ? -digits : digits;
  const text = absolute.toString().padStart(scale + 1, "0");
  const whole = text.slice(0, text.length - scale);
  const fraction = scale === 0 ? "" : text.slice(text.length - scale).replace(/0+$/, "");
  const body = fraction.length > 0 ? `${whole}.${fraction}` : whole;
  return negative && absolute !== 0n ? `-${body}` : body;
}
