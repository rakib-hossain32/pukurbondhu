import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery } from '@tanstack/react-query';
import { Colours, IconSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { listActiveFarms } from '@/repositories/farm-repository';
import { listPondEntriesWithContext } from '@/repositories/pond-repository';
import { listFeedProducts } from '@/repositories/feeding-repository';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppIcon,
  AppText,
  FilterChip,
  FilterChipRow,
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

export function ManagerHomeDashboard() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { role, locale, selectedFarmId, selectPond, switchRole } = useAppContext();

  const [completedIds, setCompletedIds] = useState<Record<string, boolean>>({
    't-1': true,
    't-2': false,
    't-3': false,
  });

  const { data: farms = [] } = useQuery({
    queryKey: ['farms'],
    queryFn: () => listActiveFarms(db),
  });
  const { data: pondEntries = [] } = useQuery({
    queryKey: ['pond-entries', selectedFarmId, role],
    queryFn: () => listPondEntriesWithContext(db, selectedFarmId, role),
  });
  const ponds = pondEntries.map((item) => item.pond);
  const { data: feeds = [] } = useQuery({
    queryKey: ['feeds', selectedFarmId],
    queryFn: () => listFeedProducts(db, selectedFarmId),
  });

  const farm = farms.find((f) => f.id === selectedFarmId) ?? farms[0];
  const lowFeed = feeds.find((f) => f.remainingKg < f.minAlertKg);
  const alertPond = pondEntries.find(
    (e) =>
      e.latestWater &&
      (e.latestWater.flagStatus === 'warning' ||
        e.latestWater.flagStatus === 'critical' ||
        (e.latestWater.dissolvedOxygenMgL !== null && e.latestWater.dissolvedOxygenMgL < 4.5))
  );
  const doneCount = Object.values(completedIds).filter(Boolean).length;
  const totalCount = 3;
  const pendingCount = totalCount - doneCount;

  const tasks = [
    { id: 't-1', titleBn: 'পুকুর ০১: সকালের ২০ কেজি ফ্লোটিং ফিড', meta: 'রাশেদুল · সকাল ৭:৩০' },
    { id: 't-2', titleBn: 'পুকুর ০১: বিকালের ১৮ কেজি ফিড', meta: 'রাশেদুল · বিকাল ৪:৩০' },
    { id: 't-3', titleBn: 'পুকুর ০২: পানির অক্সিজেন পুনঃপরীক্ষা', meta: 'করিম উদ্দিন · দুপুর ২:০০' },
  ];

  return (
    <View style={styles.root}>
      <AquaticCanopyHeader
        role="manager"
        title={farm ? (locale === 'en' ? farm.nameEn : farm.nameBn) : 'রহমান ফিশ ফার্ম'}
        subtitle={locale === 'en' ? 'Operations Command · Karim Uddin' : 'অপারেশনস কমান্ড · করিম উদ্দিন'}
      >
        <View style={styles.commandStats}>
          <AppText variant="micro" weight="semibold" color="rgba(255,255,255,0.82)">
            অপারেশন কমান্ড ({formatNum(locale, doneCount)}/{formatNum(locale, totalCount)})
          </AppText>
          <AppText variant="h2" weight="bold" color="#FFFFFF">
            {pendingCount > 0
              ? `${formatNum(locale, pendingCount)}টি দৈনিক কাজ বাকি`
              : 'আজকের সব কাজ সম্পন্ন'}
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

        {/* Immediate Field Triage (Zero Owner Revenue / Profit Figures) */}
        <AppHeading level="h3">তাৎক্ষণিক পদক্ষেপ প্রয়োজন</AppHeading>
        {alertPond ? (
          <AppAlert
            variant="warning"
            mode="tiered"
            title={`${alertPond.pond.nameBn}: অক্সিজেন ${alertPond.latestWater?.dissolvedOxygenMgL ?? '--'} mg/L`}
            body={
              alertPond.latestWater?.notesBn ||
              'স্বাভাবিক সীমার বাইরে — এরেটর পরীক্ষা করে পুনরায় পানির রিডিং নিন।'
            }
            ctaLabel="পানির পরীক্ষা খুলুন"
            onPress={async () => {
              await selectPond(alertPond.pond.id);
              router.push('/operations/water-quality');
            }}
          />
        ) : (
          <AppAlert
            variant="info"
            mode="tiered"
            title="সব পুকুরের পানির অবস্থা স্বাভাবিক"
            body="নিয়মিত সকাল ও বিকালের অক্সিজেন এবং খাদ্য লগ পরীক্ষা করুন।"
            ctaLabel="পানি পরীক্ষা লিখুন"
            onPress={() => router.push('/operations/water-quality')}
          />
        )}
        {lowFeed ? (
          <AppAlert
            variant="info"
            mode="tiered"
            title={`খাদ্য মজুদ সতর্কতা: ${lowFeed.nameBn} (${formatNum(locale, lowFeed.remainingKg)} কেজি)`}
            body="ইনভেন্টরি ন্যূনতম সীমার নিচে — মালিককে ক্রয়ের অনুরোধ পাঠান।"
            ctaLabel="স্টক দেখুন"
            onPress={() => router.push('/operations/inventory')}
          />
        ) : null}

        {/* Tactical 2x2 Operations Grid */}
        <View style={styles.grid2}>
          <Pressable style={styles.cmdTile} onPress={() => router.push('/operations/feeding')}>
            <View style={styles.cmdIcon}><AppIcon name="feed" size={18} color={Colours.deepTeal} /></View>
            <AppText variant="bodySm" weight="bold">খাদ্য এন্ট্রি</AppText>
            <AppText variant="caption" color={Colours.textSecondary}>দৈনিক ফিড লগ</AppText>
          </Pressable>
          <Pressable style={styles.cmdTile} onPress={() => router.push('/operations/water-quality')}>
            <View style={styles.cmdIcon}><AppIcon name="droplet" size={18} color={Colours.deepTeal} /></View>
            <AppText variant="bodySm" weight="bold">পানি পরীক্ষা</AppText>
            <AppText variant="caption" color={Colours.textSecondary}>DO / pH / তাপ</AppText>
          </Pressable>
          <Pressable style={styles.cmdTile} onPress={() => router.push('/operations/mortality')}>
            <View style={[styles.cmdIcon, styles.warnIcon]}><AppIcon name="alert" size={18} color="#9B6A12" /></View>
            <AppText variant="bodySm" weight="bold">স্বাস্থ্য ও মৃত্যুহার</AppText>
            <AppText variant="caption" color={Colours.textSecondary}>সতর্ক লক্ষণ</AppText>
          </Pressable>
          <Pressable style={styles.cmdTile} onPress={() => router.push('/team/tasks')}>
            <View style={styles.cmdIcon}><AppIcon name="check" size={18} color={Colours.deepTeal} /></View>
            <AppText variant="bodySm" weight="bold">কর্মী কাজ বণ্টন</AppText>
            <AppText variant="caption" color={Colours.textSecondary}>{formatNum(locale, ponds.length)} পুকুর</AppText>
          </Pressable>
        </View>

        {/* Field Task Queue */}
        <AppCard>
          <AppHeading level="h3">দৈনিক কাজের তালিকা ও অগ্রগতি</AppHeading>
          {tasks.map((tk) => {
            const done = Boolean(completedIds[tk.id]);
            return (
              <Pressable
                key={tk.id}
                onPress={async () => {
                  setCompletedIds((prev) => ({ ...prev, [tk.id]: !prev[tk.id] }));
                  await selectPond('pond-1');
                }}
                style={styles.taskRow}
              >
                <View style={styles.taskLeft}>
                  <AppIcon
                    name="check"
                    size={IconSizes.md}
                    color={done ? Colours.deepTeal : Colours.textMuted}
                  />
                  <View style={styles.taskText}>
                    <AppText
                      variant="bodySm"
                      weight="semibold"
                      style={done ? styles.strike : undefined}
                    >
                      {tk.titleBn}
                    </AppText>
                    <AppText variant="caption" color={Colours.textSecondary}>
                      {tk.meta}
                    </AppText>
                  </View>
                </View>
                <StatusIndicator
                  mode="badge"
                  tone={done ? 'positive' : 'warning'}
                  label={done ? 'সম্পন্ন' : 'বাকি'}
                />
              </Pressable>
            );
          })}
        </AppCard>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.sm,
  },
  commandStats: {
    gap: 2,
  },
  canvas: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
  },
  grid2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  cmdTile: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    padding: Spacing.md,
    gap: 4,
  },
  cmdIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colours.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  warnIcon: {
    backgroundColor: Colours.warmAccentSoft,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
    gap: Spacing.sm,
  },
  taskLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  taskText: {
    flex: 1,
  },
  strike: {
    textDecorationLine: 'line-through',
    opacity: 0.6,
  },
});
