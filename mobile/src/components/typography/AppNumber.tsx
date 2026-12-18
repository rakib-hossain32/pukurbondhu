import React from 'react';
import { StyleSheet } from 'react-native';
import { useSessionStore } from '@/services/session-store';
import { formatNum } from '@/utils/formatters';
import { AppText, type AppTextProps } from './AppText';

export interface AppNumberProps extends Omit<AppTextProps, 'children'> {
  value: number | string;
  unit?: string;
  locale?: 'bn' | 'en';
  decimals?: number;
}

export function AppNumber({
  value,
  unit,
  locale,
  decimals,
  variant = 'body',
  weight = 'semibold',
  style,
  ...rest
}: AppNumberProps) {
  const sessionLocale = useSessionStore((s) => s.locale);
  const activeLocale = locale ?? sessionLocale;

  const formattedValue =
    typeof value === 'number'
      ? decimals !== undefined
        ? formatNum(activeLocale, value.toFixed(decimals))
        : formatNum(activeLocale, value)
      : formatNum(activeLocale, value);

  const display = unit ? `${formattedValue} ${unit}` : formattedValue;

  return (
    <AppText
      variant={variant}
      weight={weight}
      style={[styles.tabular, style]}
      {...rest}
    >
      {display}
    </AppText>
  );
}

const styles = StyleSheet.create({
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
