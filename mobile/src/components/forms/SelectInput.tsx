import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Colours, ComponentSizes, IconSizes, Radii, Spacing } from '@/theme';
import { useSessionStore } from '@/services/session-store';
import { AppLabel, AppText } from '@/components/typography';
import { AppIcon } from '@/components/common/AppIcon';
import { AppBottomSheet } from '@/components/overlays';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  subtitle?: string;
}

export interface SelectInputProps<T extends string = string> {
  label?: string;
  value: T | null | undefined;
  options: readonly SelectOption<T>[];
  onSelect: (value: T) => void;
  placeholder?: string;
  required?: boolean;
  rightLabelSlot?: React.ReactNode;
  helperText?: string;
  errorText?: string;
  sheetTitle?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function SelectInput<T extends string = string>({
  label,
  value,
  options,
  onSelect,
  placeholder,
  required = false,
  rightLabelSlot,
  helperText,
  errorText,
  sheetTitle,
  disabled = false,
  style,
  testID,
}: SelectInputProps<T>) {
  const locale = useSessionStore((s) => s.locale);
  const [open, setOpen] = useState(false);

  const selectedOption = options.find((o) => o.value === value);
  const resolvedPlaceholder =
    placeholder ?? (locale === 'en' ? 'Select an option' : 'নির্বাচন করুন');

  return (
    <View style={[styles.field, style]}>
      {label ? (
        <View style={styles.labelRow}>
          <AppLabel required={required}>{label}</AppLabel>
          {rightLabelSlot ? <View>{rightLabelSlot}</View> : null}
        </View>
      ) : null}

      <Pressable
        testID={testID}
        onPress={disabled ? undefined : () => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label ?? resolvedPlaceholder}
        accessibilityState={{ disabled }}
        style={({ pressed }) => [
          styles.selectBox,
          Boolean(errorText) && styles.errorBox,
          pressed && !disabled && styles.pressedBox,
          disabled && styles.disabledBox,
        ]}
      >
        <View style={styles.textWrap}>
          <AppText
            variant="body"
            color={selectedOption ? Colours.forestText : Colours.textMuted}
            numberOfLines={1}
          >
            {selectedOption ? selectedOption.label : resolvedPlaceholder}
          </AppText>
        </View>
        <AppIcon name="chevronDown" size={IconSizes.md} color={Colours.textSecondary} />
      </Pressable>

      {errorText ? (
        <AppText variant="caption" weight="semibold" color={Colours.error}>
          {errorText}
        </AppText>
      ) : helperText ? (
        <AppText variant="caption" color={Colours.textSecondary}>
          {helperText}
        </AppText>
      ) : null}

      <AppBottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={sheetTitle ?? label ?? resolvedPlaceholder}
      >
        <View style={styles.optionList}>
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => {
                  onSelect(opt.value);
                  setOpen(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                style={({ pressed }) => [
                  styles.optionRow,
                  isSelected && styles.optionRowSelected,
                  pressed && !isSelected && styles.optionRowPressed,
                ]}
              >
                <View style={styles.optionMeta}>
                  <AppText
                    variant="bodySm"
                    weight="semibold"
                    color={isSelected ? Colours.deepTeal : Colours.forestText}
                  >
                    {opt.label}
                  </AppText>
                  {opt.subtitle ? (
                    <AppText variant="caption" color={Colours.textSecondary}>
                      {opt.subtitle}
                    </AppText>
                  ) : null}
                </View>
                {isSelected ? (
                  <AppIcon name="check" size={IconSizes.md} color={Colours.deepTeal} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </AppBottomSheet>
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
  selectBox: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: Colours.borderStrong,
    backgroundColor: Colours.surfaceWhite,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  textWrap: {
    flex: 1,
  },
  errorBox: {
    borderColor: Colours.error,
    backgroundColor: Colours.errorSoft,
  },
  pressedBox: {
    backgroundColor: Colours.softSurface,
  },
  disabledBox: {
    backgroundColor: Colours.surfaceSubtle,
    opacity: 0.72,
  },
  optionList: {
    gap: Spacing.xs,
  },
  optionRow: {
    minHeight: ComponentSizes.touchMin + 6,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionRowSelected: {
    backgroundColor: Colours.paleGreen,
    borderColor: Colours.deepTeal,
  },
  optionRowPressed: {
    backgroundColor: Colours.softSurface,
  },
  optionMeta: {
    flex: 1,
    gap: 2,
  },
});
