export function parseJsonPreserveDecimals(text: string): unknown {
  return JSON.parse(quoteDecimalTokens(text)) as unknown;
}

export function quoteDecimalTokens(text: string): string {
  let out = "";
  let index = 0;
  let inString = false;

  while (index < text.length) {
    const character = text[index] ?? "";
    if (inString) {
      out += character;
      if (character === "\\") {
        out += text[index + 1] ?? "";
        index += 2;
        continue;
      }
      if (character === '"') inString = false;
      index += 1;
      continue;
    }

    if (character === '"') {
      inString = true;
      out += character;
      index += 1;
      continue;
    }

    if (character === "-" || isDigit(character)) {
      const start = index;
      if (text[index] === "-") index += 1;
      while (isDigit(text[index] ?? "")) index += 1;
      if (text[index] === ".") {
        index += 1;
        while (isDigit(text[index] ?? "")) index += 1;
      }
      const exponent = text[index] ?? "";
      if (exponent === "e" || exponent === "E") {
        index += 1;
        if (text[index] === "+" || text[index] === "-") index += 1;
        while (isDigit(text[index] ?? "")) index += 1;
      }
      const token = text.slice(start, index);
      if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(token)) {
        out += JSON.stringify(token);
        continue;
      }
      out += token;
      continue;
    }

    out += character;
    index += 1;
  }

  return out;
}

function isDigit(character: string): boolean {
  return character >= "0" && character <= "9";
}
