import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Colours, Radii, Spacing } from '@/theme';
import { AppHeading, AppText } from '@/components/typography';
import { PrimaryButton } from '@/components/buttons';
import { StateArtworkSvg } from '@/components/common/StateArtworkSvg';

export interface ErrorStateProps {
  title?: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function ErrorState({
  title = 'তথ্য লোড করা যায়নি',
  message,
  retryLabel = 'আবার চেষ্টা করুন',
  onRetry,
  style,
  testID,
}: ErrorStateProps) {
  return (
    <View testID={testID} style={[styles.box, style]}>
      <StateArtworkSvg kind="danger" size={78} />
      <AppHeading level="h3" style={styles.centerText}>
        {title}
      </AppHeading>
      <AppText
        variant="bodySm"
        color={Colours.textSecondary}
        style={styles.centerText}
      >
        {message}
      </AppText>
      {onRetry ? (
        <View style={styles.ctaWrap}>
          <PrimaryButton
            size="sm"
            leftIcon="sync"
            title={retryLabel}
            onPress={onRetry}
          />
        </View>
      ) : null}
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
    paddingVertical: Spacing.xxl,
    paddingHorizontal: Spacing.lg + 2,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  centerText: {
    textAlign: 'center',
  },
  ctaWrap: {
    marginTop: Spacing.xs,
  },
});
