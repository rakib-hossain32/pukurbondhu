import React, { useState } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Colours, FontFamilies, Radii, Spacing } from '@/theme';
import { AppLabel, AppText } from '@/components/typography';

export interface AppInputProps
  extends Omit<TextInputProps, 'style' | 'placeholderTextColor'> {
  label?: string;
  required?: boolean;
  rightLabelSlot?: React.ReactNode;
  helperText?: string;
  errorText?: string;
  warningText?: string;
  latinOnly?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  inputContainerStyle?: StyleProp<ViewStyle>;
}

export function AppInput({
  label,
  required = false,
  rightLabelSlot,
  helperText,
  errorText,
  warningText,
  latinOnly = false,
  multiline = false,
  editable = true,
  containerStyle,
  inputContainerStyle,
  onFocus,
  onBlur,
  ...rest
}: AppInputProps) {
  const [focused, setFocused] = useState(false);
  const hasError = Boolean(errorText);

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
          styles.inputBox,
          multiline && styles.multilineBox,
          focused && !hasError && styles.focusedBox,
          hasError && styles.errorBox,
          !editable && styles.disabledBox,
          inputContainerStyle,
        ]}
      >
        <TextInput
          editable={editable}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          placeholderTextColor={Colours.textMuted}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            latinOnly ? styles.latinFont : styles.bengaliFont,
            multiline && styles.multilineInput,
          ]}
          {...rest}
        />
      </View>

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
  inputBox: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: Colours.borderStrong,
    backgroundColor: Colours.surfaceWhite,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  multilineBox: {
    minHeight: 84,
    paddingVertical: 10,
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
  input: {
    fontSize: 16,
    color: Colours.forestText,
    paddingVertical: 8,
  },
  bengaliFont: {
    fontFamily: FontFamilies.bengali['400'],
  },
  latinFont: {
    fontFamily: FontFamilies.latin['400'],
  },
  multilineInput: {
    minHeight: 64,
  },
});
