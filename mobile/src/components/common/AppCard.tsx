import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Colours, Radii, Shadows, Spacing } from '@/theme';

export type AppCardVariant = 'default' | 'soft' | 'highlight';

export interface AppCardProps {
  children: React.ReactNode;
  variant?: AppCardVariant;
  onPress?: () => void;
  accessibilityLabel?: string;
  elevated?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function AppCard({
  children,
  variant = 'default',
  onPress,
  accessibilityLabel,
  elevated = false,
  style,
  testID,
}: AppCardProps) {
  const variantStyle =
    variant === 'soft'
      ? styles.soft
      : variant === 'highlight'
      ? styles.highlight
      : styles.default;

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        android_ripple={{ color: 'rgba(11, 102, 87, 0.08)' }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        style={({ pressed }) => [
          styles.base,
          variantStyle,
          elevated && Shadows.subtle,
          pressed && (variant === 'highlight' ? styles.highlightPressed : styles.pressed),
          style,
        ]}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View
      testID={testID}
      style={[styles.base, variantStyle, elevated && Shadows.subtle, style]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: Radii.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: Spacing.cardPad,
    gap: Spacing.sm,
  },
  default: {
    backgroundColor: Colours.surfaceWhite,
    borderColor: Colours.border,
  },
  soft: {
    backgroundColor: Colours.softSurface,
    borderColor: Colours.border,
  },
  highlight: {
    backgroundColor: Colours.deepTeal,
    borderColor: Colours.deepTeal,
  },
  pressed: {
    backgroundColor: Colours.softSurface,
    borderColor: Colours.borderStrong,
  },
  highlightPressed: {
    backgroundColor: Colours.deepTealPressed,
  },
});
