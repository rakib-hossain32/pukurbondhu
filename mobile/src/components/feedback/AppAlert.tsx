import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Colours, IconSizes, Radii, SemanticColours, Spacing } from '@/theme';
import { AppText } from '@/components/typography';
import { AppIcon, type AppIconName } from '@/components/common/AppIcon';

export type AppAlertVariant = 'info' | 'warning' | 'danger';
export type AppAlertMode = 'banner' | 'tiered';

export interface AppAlertProps {
  variant?: AppAlertVariant;
  mode?: AppAlertMode;
  title: string;
  body?: string;
  ctaLabel?: string;
  icon?: AppIconName;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const ALERT_STYLES: Record<
  AppAlertVariant,
  {
    bg: string;
    border: string;
    stripe: string;
    titleColor: string;
    bodyColor: string;
    defaultIcon: AppIconName;
  }
> = {
  info: {
    bg: Colours.softSurface,
    border: SemanticColours.positiveBorder,
    stripe: SemanticColours.alertBars.routine,
    titleColor: Colours.forestText,
    bodyColor: Colours.textBody,
    defaultIcon: 'droplet',
  },
  warning: {
    bg: SemanticColours.warningSurface,
    border: SemanticColours.warningBorder,
    stripe: SemanticColours.alertBars.warning,
    titleColor: '#6E4B0C',
    bodyColor: '#6E4B0C',
    defaultIcon: 'alert',
  },
  danger: {
    bg: SemanticColours.dangerSurface,
    border: SemanticColours.dangerBorder,
    stripe: SemanticColours.alertBars.critical,
    titleColor: '#7C2B25',
    bodyColor: '#7C2B25',
    defaultIcon: 'alert',
  },
};

export function AppAlert({
  variant = 'info',
  mode = 'banner',
  title,
  body,
  ctaLabel,
  icon,
  onPress,
  style,
  testID,
}: AppAlertProps) {
  const palette = ALERT_STYLES[variant];
  const resolvedIcon = icon ?? palette.defaultIcon;

  const content = (
    <View
      testID={onPress ? undefined : testID}
      style={[
        styles.base,
        mode === 'tiered'
          ? {
              backgroundColor: Colours.surfaceWhite,
              borderColor: Colours.border,
              borderLeftWidth: 3.5,
              borderLeftColor: palette.stripe,
            }
          : {
              backgroundColor: palette.bg,
              borderColor: palette.border,
            },
        style,
      ]}
    >
      <View style={styles.iconWrap}>
        <AppIcon
          name={resolvedIcon}
          size={IconSizes.md}
          color={mode === 'tiered' ? palette.stripe : palette.titleColor}
        />
      </View>

      <View style={styles.contentCol}>
        <AppText
          variant="label"
          weight="bold"
          color={mode === 'tiered' ? Colours.forestText : palette.titleColor}
        >
          {title}
        </AppText>
        {body ? (
          <AppText
            variant="caption"
            color={mode === 'tiered' ? Colours.textSecondary : palette.bodyColor}
          >
            {body}
          </AppText>
        ) : null}
        {ctaLabel ? (
          <View style={styles.ctaRow}>
            <AppText
              variant="caption"
              weight="semibold"
              color={mode === 'tiered' ? palette.stripe : palette.titleColor}
            >
              {ctaLabel}
            </AppText>
            <AppIcon
              name="chevronRight"
              size={IconSizes.xs}
              color={mode === 'tiered' ? palette.stripe : palette.titleColor}
            />
          </View>
        ) : null}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        android_ripple={{ color: 'rgba(11, 102, 87, 0.08)' }}
        accessibilityRole="button"
        accessibilityLabel={title}
        testID={testID}
        style={({ pressed }) => [pressed && { opacity: 0.88 }]}
      >
        {content}
      </Pressable>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  base: {
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  iconWrap: {
    marginTop: 2,
  },
  contentCol: {
    flex: 1,
    gap: 3,
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 4,
  },
});
