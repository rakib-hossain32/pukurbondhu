import React, { useEffect } from 'react';
import {
  Modal,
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
import { Colours, Motion, Radii, Shadows, Spacing } from '@/theme';
import { AppHeading, AppText } from '@/components/typography';
import { IconButton } from '@/components/buttons';

export interface AppModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  dismissOnBackdrop?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function AppModal({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  dismissOnBackdrop = true,
  style,
  testID,
}: AppModalProps) {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.95);

  useEffect(() => {
    if (visible) {
      if (reducedMotion) {
        opacity.value = 1;
        scale.value = 1;
      } else {
        opacity.value = withTiming(1, { duration: Motion.fadeMs });
        scale.value = withTiming(1, { duration: Motion.fadeMs });
      }
    } else {
      opacity.value = 0;
      scale.value = 0.95;
    }
  }, [visible, reducedMotion, opacity, scale]);

  const cardAnimStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable
        style={styles.scrim}
        onPress={dismissOnBackdrop ? onClose : undefined}
        accessibilityLabel="Close dialog backdrop"
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={styles.centerWrap}
        >
          <Animated.View
            testID={testID}
            accessibilityViewIsModal
            style={[styles.dialog, Shadows.sheet, cardAnimStyle, style]}
          >
            {(title || subtitle) ? (
              <View style={styles.header}>
                <View style={styles.headerText}>
                  {title ? <AppHeading level="h2">{title}</AppHeading> : null}
                  {subtitle ? (
                    <AppText variant="caption" color={Colours.textSecondary}>
                      {subtitle}
                    </AppText>
                  ) : null}
                </View>
                <IconButton
                  icon="plus"
                  onPress={onClose}
                  accessibilityLabel="বন্ধ করুন"
                  variant="ghost"
                  style={styles.closeRotate}
                />
              </View>
            ) : null}

            <View style={styles.body}>{children}</View>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(23, 74, 62, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  centerWrap: {
    width: '100%',
    maxWidth: 340,
  },
  dialog: {
    width: '100%',
    backgroundColor: Colours.surfaceWhite,
    borderRadius: Radii.sheet,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: Colours.border,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  closeRotate: {
    transform: [{ rotate: '45deg' }],
  },
  body: {
    gap: Spacing.sm,
  },
  footer: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
});
