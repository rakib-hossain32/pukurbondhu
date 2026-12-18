import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Colours, FontFamilies, IconSizes, Radii, Spacing } from '@/theme';
import { useSessionStore } from '@/services/session-store';
import { AppText } from '@/components/typography';
import { AppIcon } from '@/components/common/AppIcon';

export interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  accessibilityLabel?: string;
  onClear?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function SearchField({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  onClear,
  style,
  testID,
}: SearchFieldProps) {
  const locale = useSessionStore((s) => s.locale);
  const [focused, setFocused] = useState(false);
  const defaultPlaceholder =
    locale === 'en'
      ? 'Search pond or fish species...'
      : 'পুকুর বা মাছের প্রজাতি খুঁজুন...';

  return (
    <View
      style={[
        styles.wrap,
        focused && styles.wrapFocused,
        style,
      ]}
    >
      <AppIcon
        name="search"
        size={IconSizes.md}
        color={focused ? Colours.deepTeal : Colours.textSecondary}
      />
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder ?? defaultPlaceholder}
        placeholderTextColor={Colours.textMuted}
        accessibilityLabel={
          accessibilityLabel ?? (locale === 'en' ? 'Search' : 'খুঁজুন')
        }
        returnKeyType="search"
        style={styles.input}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => {
            onChangeText('');
            onClear?.();
          }}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel={locale === 'en' ? 'Clear search' : 'মুছুন'}
          style={({ pressed }) => [styles.clearBtn, pressed && { opacity: 0.7 }]}
        >
          <AppText variant="caption" weight="semibold" color={Colours.deepTeal}>
            {locale === 'en' ? 'Clear' : 'মুছুন'}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: Colours.borderStrong,
    backgroundColor: Colours.surfaceWhite,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.md + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  wrapFocused: {
    borderColor: Colours.deepTeal,
    borderWidth: 1.5,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    fontFamily: FontFamilies.bengali['400'],
    fontSize: 15,
    color: Colours.forestText,
    paddingVertical: 8,
  },
  clearBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: Colours.paleGreen,
  },
});
