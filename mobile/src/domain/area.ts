import type { AreaUnit } from '@/types/domain';

export const AREA_TO_DECIMAL: Record<AreaUnit, number> = {
  decimal: 1,
  acre: 100,
  hectare: 247.105,
  bigha: 33,
};

export function convertArea(
  value: number,
  fromUnit: AreaUnit = 'decimal',
  toUnit: AreaUnit = 'decimal',
  bighaDecimal = 33
): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  const factors = { ...AREA_TO_DECIMAL, bigha: bighaDecimal };
  const inDecimal = num * (factors[fromUnit] || 1);
  const target = inDecimal / (factors[toUnit] || 1);
  return Math.round(target * 100) / 100;
}

export function formatAreaSummary(
  decimalValue: number,
  locale: 'bn' | 'en' = 'bn',
  bighaDecimal = 33
): string {
  const bigha = convertArea(decimalValue, 'decimal', 'bigha', bighaDecimal);
  const acre = convertArea(decimalValue, 'decimal', 'acre', bighaDecimal);
  if (locale === 'en') {
    return `${decimalValue} dec (${bigha} bigha / ${acre} ac)`;
  }
  const toBn = (n: number) =>
    String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
  return `${toBn(decimalValue)} শতাংশ (${toBn(bigha)} বিঘা / ${toBn(acre)} একর)`;
}
