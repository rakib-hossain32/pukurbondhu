import React, { useEffect } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Colours, Motion, Radii, Shadows, Spacing } from '@/theme';
import { AppHeading, AppText } from '@/components/typography';
import { TertiaryButton } from '@/components/buttons';
import { StatusIndicator } from '@/components/common/StatusIndicator';
import { useSessionStore } from '@/services/session-store';

export interface AppBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  badgeLabel?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function AppBottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  badgeLabel,
  children,
  style,
  testID,
}: AppBottomSheetProps) {
  const insets = useSafeAreaInsets();
  const locale = useSessionStore((s) => s.locale);
  const reducedMotion = useReducedMotion();
  const translateY = useSharedValue(28);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      if (reducedMotion) {
        opacity.value = 1;
        translateY.value = 0;
      } else {
        opacity.value = withTiming(1, { duration: Motion.fadeMs });
        translateY.value = withTiming(0, {
          duration: Motion.sheetEnterMs,
          easing: Easing.out(Easing.cubic),
        });
      }
    } else {
      opacity.value = 0;
      translateY.value = 28;
    }
  }, [visible, reducedMotion, opacity, translateY]);

  const sheetAnimStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.scrim} onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={styles.sheetOuter}
        >
          <Animated.View
            testID={testID}
            accessibilityViewIsModal
            style={[
              styles.sheet,
              Shadows.sheet,
              { paddingBottom: Math.max(insets.bottom + Spacing.lg, Spacing.xxl) },
              sheetAnimStyle,
              style,
            ]}
          >
            <View style={styles.handle} />

            <View style={styles.header}>
              <View style={styles.headerLeft}>
                <View style={styles.titleRow}>
                  <AppHeading level="h2" style={styles.titleFlex}>
                    {title}
                  </AppHeading>
                  {badgeLabel ? (
                    <StatusIndicator mode="badge" tone="positive" label={badgeLabel} />
                  ) : null}
                </View>
                {subtitle ? (
                  <AppText variant="caption" color={Colours.textSecondary}>
                    {subtitle}
                  </AppText>
                ) : null}
              </View>

              <TertiaryButton
                appearance="link"
                title={locale === 'en' ? 'Close' : 'বন্ধ করুন'}
                onPress={onClose}
              />
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.content}
            >
              {children}
            </ScrollView>
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(23, 74, 62, 0.38)',
    justifyContent: 'flex-end',
  },
  sheetOuter: {
    width: '100%',
    maxHeight: '84%',
  },
  sheet: {
    backgroundColor: Colours.surfaceWhite,
    borderTopLeftRadius: Radii.sheet,
    borderTopRightRadius: Radii.sheet,
    borderCurve: 'continuous',
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.lg + 2,
    borderTopWidth: 1,
    borderColor: Colours.border,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: Colours.borderStrong,
    alignSelf: 'center',
    marginBottom: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  headerLeft: {
    flex: 1,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  titleFlex: {
    flexShrink: 1,
  },
  content: {
    paddingBottom: Spacing.sm,
  },
});
