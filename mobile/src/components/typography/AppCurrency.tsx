import React from 'react';
import { StyleSheet } from 'react-native';
import { Colours, SemanticColours } from '@/theme';
import { useSessionStore } from '@/services/session-store';
import { formatBDT } from '@/utils/formatters';
import { AppText, type AppTextProps } from './AppText';

export type CurrencyTone = 'default' | 'profit' | 'loss' | 'warning' | 'inverse';

export interface AppCurrencyProps extends Omit<AppTextProps, 'children'> {
  amount: number;
  locale?: 'bn' | 'en';
  tone?: CurrencyTone;
  showPositiveSign?: boolean;
}

function getToneColor(tone: CurrencyTone, amount: number): string {
  switch (tone) {
    case 'profit':
      return amount < 0 ? SemanticColours.danger : SemanticColours.positive;
    case 'loss':
      return SemanticColours.danger;
    case 'warning':
      return SemanticColours.warning;
    case 'inverse':
      return SemanticColours.canopy.darkTextPrimary;
    default:
      return Colours.textPrimary;
  }
}

export function AppCurrency({
  amount,
  locale,
  tone = 'default',
  showPositiveSign = false,
  variant = 'metricMd',
  weight = 'bold',
  color,
  style,
  ...rest
}: AppCurrencyProps) {
  const sessionLocale = useSessionStore((s) => s.locale);
  const activeLocale = locale ?? sessionLocale;

  const formatted = formatBDT(amount, activeLocale);
  const signedText =
    showPositiveSign && amount > 0 ? `+${formatted}` : formatted;

  return (
    <AppText
      variant={variant}
      weight={weight}
      color={color ?? getToneColor(tone, amount)}
      style={[styles.tabular, style]}
      {...rest}
    >
      {signedText}
    </AppText>
  );
}

const styles = StyleSheet.create({
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
