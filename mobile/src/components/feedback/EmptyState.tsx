import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Colours, Radii, Spacing } from '@/theme';
import { AppHeading, AppText } from '@/components/typography';
import { TertiaryButton } from '@/components/buttons';
import { StateArtworkSvg, type StateArtworkKind } from '@/components/common/StateArtworkSvg';

export interface EmptyStateProps {
  title: string;
  description: string;
  artwork?: StateArtworkKind;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function EmptyState({
  title,
  description,
  artwork = 'pond',
  actionLabel,
  onAction,
  style,
  testID,
}: EmptyStateProps) {
  return (
    <View testID={testID} style={[styles.box, style]}>
      <StateArtworkSvg kind={artwork} size={78} />
      <AppHeading level="h3" style={styles.centerText}>
        {title}
      </AppHeading>
      <AppText
        variant="bodySm"
        color={Colours.textSecondary}
        style={styles.centerText}
      >
        {description}
      </AppText>
      {actionLabel && onAction ? (
        <View style={styles.ctaWrap}>
          <TertiaryButton
            appearance="soft"
            size="sm"
            title={actionLabel}
            onPress={onAction}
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
