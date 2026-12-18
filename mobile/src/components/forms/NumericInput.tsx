import React, { useState } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Colours, FontFamilies, Radii, Spacing } from '@/theme';
import { useSessionStore } from '@/services/session-store';
import { formatNum } from '@/utils/formatters';
import { AppLabel, AppText } from '@/components/typography';
import { FilterChip, FilterChipRow } from '@/components/common/FilterChip';

export interface NumericInputProps {
  label?: string;
  value: string;
  onChangeText: (val: string) => void;
  unit?: string;
  placeholder?: string;
  required?: boolean;
  rightLabelSlot?: React.ReactNode;
  helperText?: string;
  errorText?: string;
  warningText?: string;
  presets?: readonly number[];
  presetUnit?: string;
  allowDecimal?: boolean;
  editable?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

export function NumericInput({
  label,
  value,
  onChangeText,
  unit,
  placeholder = '0',
  required = false,
  rightLabelSlot,
  helperText,
  errorText,
  warningText,
  presets,
  presetUnit,
  allowDecimal = true,
  editable = true,
  containerStyle,
  testID,
}: NumericInputProps) {
  const locale = useSessionStore((s) => s.locale);
  const [focused, setFocused] = useState(false);
  const hasError = Boolean(errorText);

  const handleChange = (raw: string) => {
    const cleaned = allowDecimal
      ? raw.replace(/[^0-9.]/g, '')
      : raw.replace(/[^0-9]/g, '');
    onChangeText(cleaned);
  };

  return (
    <View style={[styles.field, containerStyle]}>
      {label ? (
        <View style={styles.labelRow}>
          <AppLabel required={required}>{label}</AppLabel>
          {rightLabelSlot ? <View>{rightLabelSlot}</View> : null}
        </View>
      ) : null}

      <View
        style={[
          styles.inputWrap,
          focused && !hasError && styles.focusedBox,
          hasError && styles.errorBox,
          !editable && styles.disabledBox,
        ]}
      >
        <TextInput
          testID={testID}
          value={value}
          onChangeText={handleChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          editable={editable}
          placeholder={placeholder}
          placeholderTextColor={Colours.textMuted}
          keyboardType={allowDecimal ? 'decimal-pad' : 'number-pad'}
          accessibilityLabel={label ?? 'Numeric input'}
          style={styles.numericInput}
        />
        {unit ? (
          <View style={styles.unitPill}>
            <AppText variant="caption" weight="semibold" color={Colours.textSecondary}>
              {unit}
            </AppText>
          </View>
        ) : null}
      </View>

      {presets && presets.length > 0 ? (
        <FilterChipRow style={styles.presetRow}>
          {presets.map((num) => {
            const active = Number(value) === num;
            const suffix = presetUnit ?? unit ?? '';
            const chipText = suffix
              ? `${formatNum(locale, num)} ${suffix}`
              : formatNum(locale, num);
            return (
              <FilterChip
                key={num}
                label={chipText}
                selected={active}
                onPress={() => onChangeText(String(num))}
              />
            );
          })}
        </FilterChipRow>
      ) : null}

      {errorText ? (
        <AppText variant="caption" weight="semibold" color={Colours.error}>
          {errorText}
        </AppText>
      ) : warningText ? (
        <AppText variant="caption" weight="semibold" color="#9B6A12">
          {warningText}
        </AppText>
      ) : helperText ? (
        <AppText variant="caption" color={Colours.textSecondary}>
          {helperText}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  inputWrap: {
    minHeight: 54,
    borderWidth: 1,
    borderColor: Colours.borderStrong,
    backgroundColor: Colours.surfaceWhite,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    paddingLeft: 14,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  focusedBox: {
    borderColor: Colours.deepTeal,
    borderWidth: 1.5,
  },
  errorBox: {
    borderColor: Colours.error,
    backgroundColor: Colours.errorSoft,
  },
  disabledBox: {
    backgroundColor: Colours.surfaceSubtle,
    opacity: 0.72,
  },
  numericInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FontFamilies.latin['700'],
    fontSize: 22,
    fontVariant: ['tabular-nums'],
    color: Colours.forestText,
    paddingVertical: 8,
  },
  unitPill: {
    backgroundColor: Colours.surfaceSubtle,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  presetRow: {
    marginTop: 2,
  },
});
