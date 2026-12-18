import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Colours, Radii } from '@/theme';
import {
  AppCurrency,
  AppLabel,
  AppNumber,
  AppText,
  type CurrencyTone,
} from '@/components/typography';
import type { AppLocale } from '@/types/domain';

export interface MetricDisplayProps {
  label: string;
  currencyAmount?: number;
  value?: number | string;
  unit?: string;
  sub?: string;
  tone?: CurrencyTone;
  locale?: AppLocale;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function MetricDisplay({
  label,
  currencyAmount,
  value,
  unit,
  sub,
  tone = 'default',
  locale,
  style,
  testID,
}: MetricDisplayProps) {
  return (
    <View testID={testID} style={[styles.card, style]}>
      <AppLabel compact color={Colours.textSecondary}>
        {label}
      </AppLabel>

      <View style={styles.valueRow}>
        {currencyAmount !== undefined ? (
          <AppCurrency
            amount={currencyAmount}
            variant="metricMd"
            tone={tone}
            locale={locale}
          />
        ) : value !== undefined ? (
          <AppNumber
            value={value}
            unit={unit}
            variant="metricMd"
            weight="bold"
            color={Colours.forestText}
            locale={locale}
          />
        ) : null}
      </View>

      {sub ? (
        <AppText variant="micro" color={Colours.textSecondary}>
          {sub}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 4,
  },
  valueRow: {
    marginTop: 2,
  },
});
