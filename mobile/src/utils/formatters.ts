import type { AppLocale } from '@/types/domain';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export function toBnDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => BN_DIGITS[Number(digit)] ?? digit);
}

export function formatNum(locale: AppLocale, value: number | string): string {
  const formatted = typeof value === 'number' ? value.toLocaleString('en-IN') : String(value);
  return locale === 'en' ? formatted : toBnDigits(formatted);
}

export function formatBDT(amount: number, locale: AppLocale = 'bn'): string {
  const formatted = Number(amount || 0).toLocaleString('en-IN');
  return '৳' + (locale === 'en' ? formatted : toBnDigits(formatted));
}
