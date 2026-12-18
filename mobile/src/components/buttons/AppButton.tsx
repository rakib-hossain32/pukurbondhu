import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  Colours,
  ComponentSizes,
  IconSizes,
  Motion,
  Radii,
  SemanticColours,
  Shadows,
  Spacing,
} from '@/theme';
import { AppText } from '@/components/typography';
import { AppIcon, type AppIconName } from '@/components/common/AppIcon';

export type AppButtonVariant =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'link'
  | 'destructive';

export type AppButtonSize = 'md' | 'sm';
export type AppButtonStatus = 'idle' | 'success' | 'error';

export interface AppButtonProps {
  title: string;
  onPress?: () => void;
  variant?: AppButtonVariant;
  size?: AppButtonSize;
  leftIcon?: AppIconName;
  rightIcon?: AppIconName;
  disabled?: boolean;
  loading?: boolean;
  status?: AppButtonStatus;
  fullWidth?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const VARIANT_COLORS: Record<
  AppButtonVariant,
  {
    bg: string;
    pressedBg: string;
    border: string;
    text: string;
    ripple: string;
  }
> = {
  primary: {
    bg: Colours.deepTeal,
    pressedBg: Colours.deepTealPressed,
    border: Colours.deepTeal,
    text: Colours.surfaceWhite,
    ripple: 'rgba(255, 255, 255, 0.18)',
  },
  secondary: {
    bg: Colours.surfaceWhite,
    pressedBg: Colours.surfaceSubtle,
    border: Colours.borderStrong,
    text: Colours.forestText,
    ripple: 'rgba(11, 102, 87, 0.1)',
  },
  tertiary: {
    bg: Colours.paleGreen,
    pressedBg: '#CEE6D9',
    border: '#CFE3D8',
    text: Colours.deepTeal,
    ripple: 'rgba(11, 102, 87, 0.12)',
  },
  link: {
    bg: 'transparent',
    pressedBg: Colours.paleGreen,
    border: 'transparent',
    text: Colours.deepTeal,
    ripple: 'rgba(11, 102, 87, 0.1)',
  },
  destructive: {
    bg: Colours.errorSoft,
    pressedBg: '#EED2CF',
    border: SemanticColours.dangerBorder,
    text: Colours.error,
    ripple: 'rgba(163, 61, 54, 0.12)',
  },
};

export function AppButton({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  disabled = false,
  loading = false,
  status = 'idle',
  fullWidth,
  accessibilityLabel,
  testID,
  style,
}: AppButtonProps) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const isBlocked = disabled || loading;
  const resolvedFullWidth =
    fullWidth !== undefined ? fullWidth : size === 'md' && variant !== 'link';

  let palette = VARIANT_COLORS[variant];
  if (status === 'success') {
    palette = {
      bg: Colours.deepTeal,
      pressedBg: Colours.deepTealPressed,
      border: Colours.deepTeal,
      text: Colours.surfaceWhite,
      ripple: 'rgba(255, 255, 255, 0.18)',
    };
  } else if (status === 'error') {
    palette = {
      bg: Colours.errorSoft,
      pressedBg: '#EED2CF',
      border: Colours.error,
      text: Colours.error,
      ripple: 'rgba(163, 61, 54, 0.12)',
    };
  }

  const minHeight =
    variant === 'link'
      ? 36
      : size === 'sm'
      ? ComponentSizes.buttonCompactHeight
      : variant === 'primary'
      ? ComponentSizes.buttonPrimaryHeight
      : ComponentSizes.buttonSecondaryHeight;

  const iconSize = size === 'sm' || variant === 'link' ? IconSizes.sm : IconSizes.md;
  const effectiveLeftIcon =
    status === 'success' && !leftIcon
      ? 'check'
      : status === 'error' && !leftIcon
      ? 'alert'
      : leftIcon;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    if (isBlocked || reducedMotion) return;
    scale.value = withTiming(Motion.pressScale, { duration: Motion.pressMs });
  };

  const handlePressOut = () => {
    if (reducedMotion) return;
    scale.value = withTiming(1, { duration: Motion.pressMs });
  };

  return (
    <Animated.View
      style={[
        resolvedFullWidth ? styles.fullWidth : styles.selfSized,
        animatedStyle,
      ]}
    >
      <Pressable
        onPress={isBlocked ? undefined : onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={isBlocked}
        hitSlop={minHeight < ComponentSizes.touchMin ? { top: 6, bottom: 6 } : undefined}
        android_ripple={{ color: palette.ripple }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityState={{ disabled: isBlocked, busy: loading }}
        testID={testID}
        style={({ pressed }) => [
          styles.base,
          variant === 'primary' && status === 'idle' && !disabled && Shadows.subtle,
          variant === 'link'
            ? styles.linkSizing
            : size === 'sm'
            ? styles.smSizing
            : styles.mdSizing,
          {
            minHeight,
            backgroundColor: pressed && !isBlocked ? palette.pressedBg : palette.bg,
            borderColor: palette.border,
          },
          disabled && styles.disabled,
          loading && styles.loading,
          style,
        ]}
      >
        <View style={styles.contentRow}>
          {loading ? (
            <ActivityIndicator size="small" color={palette.text} />
          ) : effectiveLeftIcon ? (
            <AppIcon name={effectiveLeftIcon} size={iconSize} color={palette.text} />
          ) : null}

          <AppText
            variant={variant === 'link' || size === 'sm' ? 'label' : 'bodySm'}
            weight="semibold"
            color={palette.text}
            numberOfLines={1}
            style={size === 'md' && variant !== 'link' ? styles.mdLabel : undefined}
          >
            {title}
          </AppText>

          {!loading && rightIcon ? (
            <AppIcon name={rightIcon} size={iconSize} color={palette.text} />
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fullWidth: {
    width: '100%',
  },
  selfSized: {
    alignSelf: 'flex-start',
  },
  base: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderCurve: 'continuous',
  },
  mdSizing: {
    borderRadius: Radii.button,
    paddingHorizontal: Spacing.lg + 2,
    paddingVertical: 11,
  },
  smSizing: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: Spacing.sm,
  },
  linkSizing: {
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  mdLabel: {
    fontSize: 15,
    lineHeight: 21,
  },
  disabled: {
    opacity: 0.44,
  },
  loading: {
    opacity: 0.88,
  },
});
