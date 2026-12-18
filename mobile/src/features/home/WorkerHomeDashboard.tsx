import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery } from '@tanstack/react-query';
import { Colours, IconSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { listPondsByFarm } from '@/repositories/pond-repository';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppHeading,
  AppIcon,
  AppNumber,
  AppText,
  FilterChip,
  FilterChipRow,
  PrimaryButton,
  StatusIndicator,
} from '@/components';
import type { UserRole } from '@/types/domain';
import { AquaticCanopyHeader } from './AquaticCanopyHeader';

const ROLE_CHIPS: { id: UserRole; label: string }[] = [
  { id: 'owner', label: 'মালিক' },
  { id: 'manager', label: 'ম্যানেজার' },
  { id: 'worker', label: 'কর্মী' },
  { id: 'accountant', label: 'হিসাবরক্ষক' },
];

export function WorkerHomeDashboard() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { role, locale, selectedFarmId, selectPond, switchRole } = useAppContext();
  const [taskDone, setTaskDone] = useState(false);

  // Enforces strictly assigned ponds at SQL layer (pond-1 & pond-3 ONLY)
  const { data: assignedPonds = [] } = useQuery({
    queryKey: ['ponds', selectedFarmId, 'worker'],
    queryFn: () => listPondsByFarm(db, selectedFarmId, 'worker', 'm-3'),
  });

  return (
    <View style={styles.root}>
      <AquaticCanopyHeader
        role="worker"
        showFarmSwitcher={false}
        title={locale === 'en' ? 'Good Morning, Rashedul' : 'সুপ্রভাত, রাশেদুল'}
        subtitle={
          locale === 'en'
            ? 'Rahman Fish Farm · Field Worker'
            : 'রহমান ফিশ ফার্ম · মাঠ কর্মী'
        }
      >
        <View style={styles.workerStrip}>
          <StatusIndicator
            mode="badge"
            tone="positive"
            label={`${formatNum(locale, assignedPonds.length)}টি নির্ধারিত পুকুর`}
          />
          <AppText variant="caption" weight="semibold" color={Colours.forestText}>
            আজ সম্পন্ন: {formatNum(locale, taskDone ? 2 : 1)}/২ কাজ
          </AppText>
        </View>
      </AquaticCanopyHeader>

      <View style={styles.canvas}>
        <FilterChipRow>
          {ROLE_CHIPS.map((r) => (
            <FilterChip
              key={r.id}
              label={r.label}
              selected={role === r.id}
              onPress={() => {
                void switchRole(r.id);
              }}
            />
          ))}
        </FilterChipRow>

        {/* Simple High-Contrast Field Focus Banner (Zero Financial Metrics or Charts) */}
        <View style={styles.focusCard}>
          <AppText variant="caption" weight="semibold" color="rgba(255,255,255,0.86)">
            এখনকার কাজ · পুকুর ০১ · বিকাল ৪:৩০
          </AppText>
          <AppHeading level="h2" color="#FFFFFF">
            বিকালের ১৮ কেজি ফ্লোটিং ফিড দিন
          </AppHeading>
          <View style={styles.focusBtns}>
            <Pressable
              onPress={() => router.push('/operations/feeding')}
              style={styles.whiteBtn}
            >
              <AppIcon name="feed" size={18} color={Colours.deepTeal} />
              <AppText variant="label" weight="bold" color={Colours.deepTeal}>
                খাদ্য এন্ট্রি দিন
              </AppText>
            </Pressable>
            <Pressable
              onPress={() => setTaskDone((v) => !v)}
              style={styles.ghostWhiteBtn}
            >
              <AppIcon name="check" size={18} color="#FFFFFF" />
              <AppText variant="label" weight="bold" color="#FFFFFF">
                {taskDone ? 'সম্পন্ন' : 'শেষ'}
              </AppText>
            </Pressable>
          </View>
        </View>

        {/* Strictly Scoped Assigned Ponds */}
        <AppHeading level="h3">আপনার নির্ধারিত পুকুর ({formatNum(locale, assignedPonds.length)})</AppHeading>
        <View style={styles.pondRow}>
          {assignedPonds.map((p) => (
            <Pressable
              key={p.id}
              onPress={async () => {
                await selectPond(p.id);
                router.push(`/ponds/${p.id}`);
              }}
              style={styles.pondPill}
            >
              <AppText variant="bodySm" weight="bold" numberOfLines={1}>
                {p.nameBn}
              </AppText>
              <AppNumber
                value={p.areaDecimal}
                unit="শতাংশ"
                variant="caption"
                color={Colours.textSecondary}
              />
            </Pressable>
          ))}
        </View>

        {/* Two Large Unmistakable Field Actions */}
        <PrimaryButton
          title="মাছের সমস্যা জানান (মৃত্যুহার)"
          leftIcon="alert"
          onPress={() => router.push('/operations/mortality')}
        />
        <Pressable
          onPress={() => router.push('/operations/water-quality')}
          style={styles.bigActionCard}
        >
          <View style={styles.bigActionLeft}>
            <View style={styles.bigActionIcon}>
              <AppIcon name="droplet" size={20} color={Colours.deepTeal} />
            </View>
            <View style={styles.bigActionText}>
              <AppText variant="bodySm" weight="bold">পানি পর্যবেক্ষণ লিখুন</AppText>
              <AppText variant="caption" color={Colours.textSecondary}>
                পানির রঙ, তাপমাত্রা বা অক্সিজেন রিডিং
              </AppText>
            </View>
          </View>
          <AppIcon name="chevronRight" size={IconSizes.md} color={Colours.textSecondary} />
        </Pressable>

        {/* Supervisor Instruction */}
        <AppAlert
          variant="info"
          mode="tiered"
          title="ম্যানেজারের নির্দেশনা"
          body="বিকালের খাবার দেওয়ার আগে পুকুর ০১-এ মাছের সাঁতার দেখে নিন।"
          ctaLabel="সব কাজ দেখুন"
          onPress={() => router.push('/team/tasks')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.sm,
  },
  workerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  canvas: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
  },
  focusCard: {
    backgroundColor: Colours.deepTeal,
    borderRadius: Radii.xl,
    borderCurve: 'continuous',
    padding: Spacing.lg + 2,
    gap: Spacing.sm,
  },
  focusBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  whiteBtn: {
    flex: 1.5,
    minHeight: 48,
    borderRadius: Radii.button,
    backgroundColor: Colours.surfaceWhite,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  ghostWhiteBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: Radii.button,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pondRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  pondPill: {
    flex: 1,
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.borderStrong,
    borderRadius: Radii.lg,
    borderCurve: 'continuous',
    padding: Spacing.md,
    gap: 3,
  },
  bigActionCard: {
    minHeight: 62,
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.borderStrong,
    borderRadius: Radii.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  bigActionLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  bigActionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colours.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigActionText: {
    flex: 1,
    gap: 2,
  },
});
