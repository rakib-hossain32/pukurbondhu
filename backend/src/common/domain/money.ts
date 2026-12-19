const DECIMAL_PATTERN = /^([+-]?)(\d+)(?:\.(\d+))?$/;

export function parseDecimalToMinorUnits(
  value: string | number | null | undefined,
  scale = 2
): bigint {
  const raw = String(value ?? "0").trim();
  const match = DECIMAL_PATTERN.exec(raw);
  if (!match) {
    throw new Error(`Invalid decimal value: ${raw}`);
  }

  const sign = match[1] ?? "";
  const integerPart = match[2] ?? "0";
  const fractionPart = match[3] ?? "";
  const digits = `${integerPart}${fractionPart.slice(0, scale).padEnd(scale, "0")}`;
  let minorUnits = BigInt(digits);
  const roundingDigit = fractionPart.charAt(scale);
  if (roundingDigit && Number(roundingDigit) >= 5) {
    minorUnits += 1n;
  }
  return sign === "-" ? -minorUnits : minorUnits;
}

export function formatMinorUnits(minorUnits: bigint, scale = 2): string {
  const negative = minorUnits < 0n;
  const absolute = negative ? -minorUnits : minorUnits;
  const factor = 10n ** BigInt(scale);
  const integerPart = absolute / factor;
  const fractionPart = (absolute % factor).toString().padStart(scale, "0");
  return `${negative ? "-" : ""}${integerPart.toString()}${scale > 0 ? `.${fractionPart}` : ""}`;
}

export function normalizeDecimalString(
  value: string | number | null | undefined,
  scale = 2
): string {
  return formatMinorUnits(parseDecimalToMinorUnits(value, scale), scale);
}

export function minorUnitsToNumber(minorUnits: bigint, scale = 2): number {
  return decimalStringToNumber(formatMinorUnits(minorUnits, scale));
}

export function multiplyDecimalToMinorUnits(
  left: string | number,
  leftScale: number,
  right: string | number,
  rightScale: number,
  resultScale = 2
): bigint {
  const leftMinor = parseDecimalToMinorUnits(left, leftScale);
  const rightMinor = parseDecimalToMinorUnits(right, rightScale);
  const product = leftMinor * rightMinor;
  return parseDecimalToMinorUnits(
    formatMinorUnits(product, leftScale + rightScale),
    resultScale
  );
}

export function decimalStringToNumber(value: string): number {
  return Number(value);
}
