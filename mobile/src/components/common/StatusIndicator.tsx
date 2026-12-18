import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Colours, ComponentSizes, Radii, SemanticColours } from '@/theme';
import { useSessionStore } from '@/services/session-store';
import { AppText } from '@/components/typography';
import { AppIcon, type AppIconName } from '@/components/common/AppIcon';
import type { SyncState } from '@/types/domain';

export type StatusTone = 'positive' | 'warning' | 'danger' | 'neutral';

export interface StatusIndicatorProps {
  mode?: 'badge' | 'sync';
  tone?: StatusTone;
  label?: string;
  syncState?: SyncState;
  icon?: AppIconName;
  showDot?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const TONE_MAP: Record<
  StatusTone,
  { bg: string; border: string; text: string }
> = {
  positive: {
    bg: SemanticColours.positiveSurface,
    border: SemanticColours.positiveBorder,
    text: SemanticColours.positive,
  },
  warning: {
    bg: SemanticColours.warningSurface,
    border: SemanticColours.warningBorder,
    text: SemanticColours.warning,
  },
  danger: {
    bg: SemanticColours.dangerSurface,
    border: SemanticColours.dangerBorder,
    text: SemanticColours.danger,
  },
  neutral: {
    bg: SemanticColours.offlineSurface,
    border: SemanticColours.offlineBorder,
    text: SemanticColours.offline,
  },
};

const SYNC_META: Record<
  SyncState,
  { bn: string; en: string; tone: StatusTone }
> = {
  synced: { bn: 'সিঙ্ক সম্পন্ন', en: 'Synced', tone: 'positive' },
  local: { bn: 'লোকালি সংরক্ষিত', en: 'Saved locally', tone: 'neutral' },
  pending: { bn: 'সিঙ্কের অপেক্ষায়', en: 'Waiting to sync', tone: 'warning' },
  syncing: { bn: 'সিঙ্ক হচ্ছে...', en: 'Syncing...', tone: 'positive' },
  offline: { bn: 'অফলাইন', en: 'Offline', tone: 'neutral' },
  failed: { bn: 'সিঙ্ক ব্যর্থ', en: 'Sync failed', tone: 'danger' },
  conflict: { bn: 'কনফ্লিক্ট পর্যালোচনা', en: 'Conflict', tone: 'danger' },
};

export function StatusIndicator({
  mode = 'badge',
  tone,
  label,
  syncState,
  icon,
  showDot,
  onPress,
  style,
  testID,
}: StatusIndicatorProps) {
  const locale = useSessionStore((s) => s.locale);
  const storeSync = useSessionStore((s) => s.syncState);
  const activeSync = syncState ?? storeSync;

  const resolvedTone: StatusTone =
    tone ?? (mode === 'sync' ? SYNC_META[activeSync].tone : 'positive');
  const palette = TONE_MAP[resolvedTone];

  const resolvedLabel =
    label ??
    (mode === 'sync'
      ? locale === 'en'
        ? SYNC_META[activeSync].en
        : SYNC_META[activeSync].bn
      : '');

  const dotVisible = showDot ?? mode === 'sync';

  const body = (
    <View
      testID={onPress ? undefined : testID}
      style={[
        styles.base,
        mode === 'sync' ? styles.syncShape : styles.badgeShape,
        {
          backgroundColor: palette.bg,
          borderColor: mode === 'sync' ? palette.border : 'transparent',
        },
        style,
      ]}
    >
      {dotVisible ? (
        <View style={[styles.dot, { backgroundColor: palette.text }]} />
      ) : null}
      {icon ? <AppIcon name={icon} size={13} color={palette.text} /> : null}
      <AppText variant="micro" weight="semibold" color={palette.text} numberOfLines={1}>
        {resolvedLabel}
      </AppText>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
        accessibilityRole="button"
        accessibilityLabel={resolvedLabel}
        testID={testID}
        style={({ pressed }) => [pressed && { opacity: 0.82 }]}
      >
        {body}
      </Pressable>
    );
  }

  return body;
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderWidth: 1,
  },
  badgeShape: {
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  syncShape: {
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    minHeight: ComponentSizes.touchMin - 18,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
});
