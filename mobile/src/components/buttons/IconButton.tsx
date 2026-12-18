import React from 'react';
import {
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
import { Colours, ComponentSizes, IconSizes, Motion } from '@/theme';
import { AppIcon, type AppIconName } from '@/components/common/AppIcon';

export interface IconButtonProps {
  icon: AppIconName;
  onPress?: () => void;
  accessibilityLabel: string;
  variant?: 'surface' | 'ghost';
  iconColor?: string;
  size?: number;
  hasBadge?: boolean;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  variant = 'surface',
  iconColor = Colours.forestText,
  size = IconSizes.lg,
  hasBadge = false,
  disabled = false,
  testID,
  style,
}: IconButtonProps) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    if (disabled || reducedMotion) return;
    scale.value = withTiming(Motion.iconPressScale, { duration: 120 });
  };

  const handlePressOut = () => {
    if (reducedMotion) return;
    scale.value = withTiming(1, { duration: 120 });
  };

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={disabled ? undefined : onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
        android_ripple={{ color: 'rgba(11, 102, 87, 0.12)', borderless: false }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        testID={testID}
        style={({ pressed }) => [
          styles.base,
          variant === 'surface' ? styles.surface : styles.ghost,
          pressed &&
            !disabled &&
            (variant === 'surface' ? styles.surfacePressed : styles.ghostPressed),
          disabled && styles.disabled,
          style,
        ]}
      >
        <AppIcon name={icon} size={size} color={iconColor} />
        {hasBadge ? <View style={styles.badgeDot} /> : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    width: ComponentSizes.iconButtonSize,
    height: ComponentSizes.iconButtonSize,
    minWidth: ComponentSizes.iconButtonSize,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  surface: {
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
  },
  surfacePressed: {
    backgroundColor: Colours.paleGreen,
    borderColor: Colours.borderStrong,
  },
  ghost: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  ghostPressed: {
    backgroundColor: Colours.surfaceSubtle,
  },
  disabled: {
    opacity: 0.44,
  },
  badgeDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colours.warmAccent,
    borderWidth: 1.5,
    borderColor: Colours.surfaceWhite,
  },
});
