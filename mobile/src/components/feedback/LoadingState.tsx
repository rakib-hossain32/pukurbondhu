import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Colours, Radii, Spacing } from '@/theme';
import { AppText } from '@/components/typography';

export interface LoadingStateProps {
  message?: string;
  mode?: 'skeleton' | 'spinner';
  lines?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function LoadingState({
  message = 'তথ্য লোড হচ্ছে...',
  mode = 'skeleton',
  lines = 3,
  style,
  testID,
}: LoadingStateProps) {
  const reducedMotion = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (mode !== 'skeleton' || reducedMotion) {
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(0.55, { duration: 700 }),
        withTiming(1, { duration: 700 })
      ),
      -1,
      true
    );
  }, [mode, reducedMotion, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  return (
    <View testID={testID} accessibilityRole="progressbar" style={[styles.box, style]}>
      {mode === 'spinner' ? (
        <View style={styles.spinnerWrap}>
          <ActivityIndicator size="large" color={Colours.deepTeal} />
          <AppText variant="bodySm" color={Colours.textSecondary}>
            {message}
          </AppText>
        </View>
      ) : (
        <View style={styles.skeletonCol}>
          {Array.from({ length: lines }).map((_, idx) => (
            <Animated.View
              key={idx}
              style={[
                styles.skeletonLine,
                idx === lines - 1 && styles.skeletonShort,
                pulseStyle,
              ]}
            />
          ))}
          <AppText variant="caption" color={Colours.textSecondary}>
            {message}
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.xl,
    borderCurve: 'continuous',
    padding: Spacing.lg,
  },
  spinnerWrap: {
    paddingVertical: Spacing.md,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  skeletonCol: {
    gap: 10,
  },
  skeletonLine: {
    height: 14,
    width: '100%',
    borderRadius: 7,
    backgroundColor: Colours.surfaceSubtle,
  },
  skeletonShort: {
    width: '68%',
  },
});
