import React from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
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
  Shadows,
  Spacing,
} from '@/theme';
import { useSessionStore } from '@/services/session-store';
import { AppText } from '@/components/typography';
import { AppIcon, type AppIconName } from '@/components/common/AppIcon';
import type { UserRole } from '@/types/domain';

export interface BottomTabBarComponentProps extends BottomTabBarProps {
  onPressQuickRecord: () => void;
}

interface RoleTabMeta {
  bn: string;
  en: string;
  icon: AppIconName;
}

const ROLE_TAB_CONFIG: Record<UserRole, Record<string, RoleTabMeta>> = {
  owner: {
    index: { bn: 'হোম', en: 'Home', icon: 'home' },
    ponds: { bn: 'পুকুর', en: 'Ponds', icon: 'pond' },
    center: { bn: 'রেকর্ড', en: 'Record', icon: 'quickRecord' },
    reports: { bn: 'রিপোর্ট', en: 'Reports', icon: 'report' },
    profile: { bn: 'প্রোফাইল', en: 'Profile', icon: 'profile' },
  },
  manager: {
    index: { bn: 'হোম', en: 'Home', icon: 'home' },
    ponds: { bn: 'পুকুর', en: 'Ponds', icon: 'pond' },
    center: { bn: 'রেকর্ড', en: 'Record', icon: 'quickRecord' },
    reports: { bn: 'কাজ', en: 'Tasks', icon: 'check' },
    profile: { bn: 'প্রোফাইল', en: 'Profile', icon: 'profile' },
  },
  worker: {
    index: { bn: 'হোম', en: 'Home', icon: 'home' },
    ponds: { bn: 'আমার পুকুর', en: 'My Ponds', icon: 'pond' },
    center: { bn: 'দ্রুত কাজ', en: 'Quick Log', icon: 'quickRecord' },
    reports: { bn: 'কাজ', en: 'Tasks', icon: 'check' },
    profile: { bn: 'প্রোফাইল', en: 'Profile', icon: 'profile' },
  },
  accountant: {
    index: { bn: 'হোম', en: 'Home', icon: 'home' },
    ponds: { bn: 'খাতা', en: 'Ledger', icon: 'wallet' },
    center: { bn: 'হিসাব', en: 'Entry', icon: 'quickRecord' },
    reports: { bn: 'রিপোর্ট', en: 'Reports', icon: 'report' },
    profile: { bn: 'প্রোফাইল', en: 'Profile', icon: 'profile' },
  },
};

export function BottomTabBar({
  state,
  emitter,
  navigateToTab,
  onPressQuickRecord,
}: BottomTabBarComponentProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const locale = useSessionStore((s) => s.locale);
  const role = useSessionStore((s) => s.role);
  const reducedMotion = useReducedMotion();
  const centerScale = useSharedValue(1);

  const roleConfig = ROLE_TAB_CONFIG[role] ?? ROLE_TAB_CONFIG.owner;
  const safeWidth = Math.max(width, 320);
  const isCompact = safeWidth <= ComponentSizes.breakpoints.compactWidth;
  const barHeight = ComponentSizes.bottomNavHeight;
  const cx = safeWidth / 2;
  const dipHalf = isCompact ? 50 : 54.5;
  const dipDepth = isCompact ? 40 : 44;

  const fillPath = `M0,1 L${cx - dipHalf},1 C${cx - dipHalf + 20},1 ${
    cx - dipHalf + 21
  },${dipDepth} ${cx},${dipDepth} C${cx + dipHalf - 21},${dipDepth} ${
    cx + dipHalf - 20
  },1 ${cx + dipHalf},1 L${safeWidth},1 L${safeWidth},${barHeight} L0,${barHeight} Z`;

  const strokePath = `M0,1 L${cx - dipHalf},1 C${cx - dipHalf + 20},1 ${
    cx - dipHalf + 21
  },${dipDepth} ${cx},${dipDepth} C${cx + dipHalf - 21},${dipDepth} ${
    cx + dipHalf - 20
  },1 ${cx + dipHalf},1 L${safeWidth},1`;

  const centerAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: centerScale.value }],
  }));

  const routes = state.routes;
  const leftRoutes = routes.slice(0, 2);
  const rightRoutes = routes.slice(2, 4);

  const renderTab = (route: (typeof routes)[number], indexInRoutes: number) => {
    const isFocused = state.index === indexInRoutes;
    const cfg = roleConfig[route.name] ?? {
      bn: route.name,
      en: route.name,
      icon: 'home' as AppIconName,
    };
    const label = locale === 'en' ? cfg.en : cfg.bn;

    return (
      <Pressable
        key={route.key}
        onPress={() => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigateToTab(route.key);
          }
        }}
        style={styles.tabItem}
        hitSlop={{ top: 6, bottom: 6 }}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={isFocused ? { selected: true } : {}}
      >
        <View style={[styles.iconPill, isFocused && styles.iconPillActive]}>
          <AppIcon
            name={cfg.icon}
            size={IconSizes.tab}
            color={isFocused ? Colours.deepTeal : Colours.textSecondary}
          />
        </View>
        <AppText
          variant="micro"
          weight="semibold"
          color={isFocused ? Colours.deepTeal : Colours.textSecondary}
          numberOfLines={1}
        >
          {label}
        </AppText>
      </Pressable>
    );
  };

  const centerLabel =
    locale === 'en' ? roleConfig.center.en : roleConfig.center.bn;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        { paddingBottom: Math.max(insets.bottom, 6) },
      ]}
    >
      <View style={[styles.barContainer, { height: barHeight }]}>
        <Svg
          width={safeWidth}
          height={barHeight}
          viewBox={`0 0 ${safeWidth} ${barHeight}`}
          pointerEvents="none"
          style={styles.backdropSvg}
        >
          <Path d={fillPath} fill={Colours.surfaceWhite} />
          <Path d={strokePath} fill="none" stroke={Colours.border} strokeWidth={1} />
        </Svg>

        <View style={styles.row}>
          {leftRoutes.map((r, i) => renderTab(r, i))}

          <View style={styles.centerSlot}>
            <Pressable
              onPress={onPressQuickRecord}
              onPressIn={() => {
                if (!reducedMotion) {
                  centerScale.value = withTiming(Motion.iconPressScale, {
                    duration: Motion.pressMs,
                  });
                }
              }}
              onPressOut={() => {
                if (!reducedMotion) {
                  centerScale.value = withTiming(1, { duration: Motion.pressMs });
                }
              }}
              style={styles.recordBtn}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={
                locale === 'en' ? 'Open Quick Record Actions' : 'দ্রুত রেকর্ড মেনু খুলুন'
              }
            >
              <Animated.View
                style={[
                  styles.squircle,
                  Shadows.quickRecordSquircle,
                  isCompact && styles.squircleCompact,
                  centerAnimStyle,
                ]}
              >
                <AppIcon
                  name="quickRecord"
                  size={IconSizes.quickRecord}
                  color={Colours.surfaceWhite}
                />
              </Animated.View>
              <AppText
                variant="micro"
                weight="bold"
                color={Colours.forestText}
                style={styles.centerLabel}
                numberOfLines={1}
              >
                {centerLabel}
              </AppText>
            </Pressable>
          </View>

          {rightRoutes.map((r, i) => renderTab(r, i + 2))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
  },
  barContainer: {
    position: 'relative',
    backgroundColor: 'transparent',
  },
  backdropSvg: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.xs,
  },
  tabItem: {
    flex: 1,
    minHeight: ComponentSizes.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconPill: {
    width: 44,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: Colours.paleGreen,
  },
  centerSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    backgroundColor: 'transparent',
  },
  recordBtn: {
    minWidth: 56,
    minHeight: ComponentSizes.touchMin,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: -24,
  },
  squircle: {
    width: ComponentSizes.squircleSize,
    height: ComponentSizes.squircleSize,
    borderRadius: Radii.squircle,
    borderCurve: 'continuous',
    backgroundColor: Colours.deepTeal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  squircleCompact: {
    width: ComponentSizes.squircleSizeCompact,
    height: ComponentSizes.squircleSizeCompact,
    borderRadius: 16,
    marginTop: 6,
  },
  centerLabel: {
    marginTop: 5,
  },
});
