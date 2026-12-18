import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import {
  Colours,
  HeroIllustrations,
  IconSizes,
  Radii,
  SemanticColours,
  Spacing,
} from '@/theme';
import { useSessionStore } from '@/services/session-store';
import { AppHeading, AppText } from '@/components/typography';
import { AppIcon, BrandLogo } from '@/components/common/AppIcon';
import { StatusIndicator } from '@/components/common/StatusIndicator';
import type { UserRole } from '@/types/domain';

export interface AquaticCanopyHeaderProps {
  role: UserRole;
  title: string;
  subtitle: string;
  showFarmSwitcher?: boolean;
  children?: React.ReactNode;
}

export function AquaticCanopyHeader({
  role,
  title,
  subtitle,
  showFarmSwitcher = true,
  children,
}: AquaticCanopyHeaderProps) {
  const router = useRouter();
  const locale = useSessionStore((s) => s.locale);
  const [imgError, setImgError] = useState(false);

  const isLight = role === 'worker' || role === 'accountant';
  const baseBg =
    role === 'worker'
      ? SemanticColours.canopy.workerBgStart
      : role === 'accountant'
      ? SemanticColours.canopy.accountantBgEnd
      : SemanticColours.canopy.ownerBgStart;

  const scrimColor =
    role === 'worker'
      ? 'rgba(232, 243, 238, 0.72)'
      : role === 'accountant'
      ? 'rgba(244, 248, 246, 0.78)'
      : 'rgba(23, 74, 62, 0.64)';

  const textPrimary = isLight
    ? Colours.forestText
    : SemanticColours.canopy.darkTextPrimary;
  const textSub = isLight
    ? Colours.textSecondary
    : SemanticColours.canopy.darkTextMuted;

  return (
    <View style={[styles.canopy, { backgroundColor: baseBg }]}>
      {!imgError ? (
        <Image
          source={HeroIllustrations[role]}
          style={[StyleSheet.absoluteFill, styles.art]}
          contentFit="cover"
          transition={140}
          onError={() => setImgError(true)}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.fallbackLogo]}>
          <BrandLogo size={54} variant={isLight ? 'teal' : 'white'} />
        </View>
      )}

      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: scrimColor }]}
      />

      <View style={styles.inner}>
        <View style={styles.topRow}>
          {showFarmSwitcher ? (
            <Pressable
              onPress={() => router.push('/farms/context-switcher')}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={
                locale === 'en' ? 'Switch farm context' : 'খামার পরিবর্তন করুন'
              }
              style={({ pressed }) => [
                styles.switcherCol,
                pressed && { opacity: 0.8 },
              ]}
            >
              <View style={styles.titleRow}>
                <AppHeading
                  level="h2"
                  color={textPrimary}
                  numberOfLines={1}
                  style={styles.titleShrink}
                >
                  {title}
                </AppHeading>
                <AppIcon name="chevronDown" size={IconSizes.sm} color={textPrimary} />
              </View>
              <AppText variant="caption" color={textSub} numberOfLines={1}>
                {subtitle}
              </AppText>
            </Pressable>
          ) : (
            <View style={styles.switcherCol}>
              <AppHeading level="h2" color={textPrimary} numberOfLines={1}>
                {title}
              </AppHeading>
              <AppText variant="caption" color={textSub} numberOfLines={1}>
                {subtitle}
              </AppText>
            </View>
          )}

          <View style={styles.rightActions}>
            <StatusIndicator mode="sync" onPress={() => router.push('/sync')} />
            <Pressable
              onPress={() => router.push('/notifications')}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={
                locale === 'en' ? 'Notifications' : 'বিজ্ঞপ্তি কেন্দ্র'
              }
              style={({ pressed }) => [
                styles.bellBtn,
                isLight ? styles.bellLight : styles.bellDark,
                pressed && { opacity: 0.8 },
              ]}
            >
              <AppIcon
                name="bell"
                size={IconSizes.md}
                color={isLight ? Colours.forestText : Colours.surfaceWhite}
              />
              <View style={styles.dot} />
            </Pressable>
          </View>
        </View>

        {children ? <View style={styles.extraWrap}>{children}</View> : null}
      </View>

      {!isLight ? (
        <Svg
          width="100%"
          height={14}
          viewBox="0 0 393 14"
          preserveAspectRatio="none"
          pointerEvents="none"
          style={styles.arch}
        >
          <Path d="M0,0 Q196.5,14 393,0 L393,14 L0,14 Z" fill={Colours.bgMain} />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  canopy: {
    position: 'relative',
    overflow: 'hidden',
    paddingTop: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xl + 4,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
  },
  art: {
    opacity: 0.92,
  },
  fallbackLogo: {
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    padding: Spacing.lg,
    opacity: 0.35,
  },
  inner: {
    zIndex: 2,
    gap: Spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  switcherCol: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  titleShrink: {
    flexShrink: 1,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellDark: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  bellLight: {
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
  },
  dot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colours.warmAccent,
  },
  extraWrap: {
    marginTop: 2,
  },
  arch: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});
