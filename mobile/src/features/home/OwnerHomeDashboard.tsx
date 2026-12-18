import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery } from '@tanstack/react-query';
import Svg, { Circle } from 'react-native-svg';
import { Colours, IconSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { listActiveFarms } from '@/repositories/farm-repository';
import { listPondEntriesWithContext } from '@/repositories/pond-repository';
import { listFeedProducts } from '@/repositories/feeding-repository';
import { getFarmFinancialSummary } from '@/repositories/finance-repository';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppCard,
  AppCurrency,
  AppHeading,
  AppIcon,
  AppLabel,
  AppNumber,
  AppText,
  FilterChip,
  FilterChipRow,
  LoadingState,
  PrimaryButton,
  StatusIndicator,
  TertiaryButton,
} from '@/components';
import type { UserRole } from '@/types/domain';
import { AquaticCanopyHeader } from './AquaticCanopyHeader';

function OxygenRingGauge({ doVal }: { doVal: number | null }) {
  const value = doVal ?? 0;
  const pct = doVal === null ? 0 : Math.min(1, Math.max(0.15, value / 8));
  const r = 13;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct);
  const strokeColor =
    doVal === null
      ? Colours.textMuted
      : value < 4.5
      ? Colours.warmAccent
      : Colours.deepTeal;
  return (
    <View style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={34} height={34} viewBox="0 0 34 34">
        <Circle cx={17} cy={17} r={r} stroke={Colours.border} strokeWidth={3} fill="none" />
        <Circle
          cx={17}
          cy={17}
          r={r}
          stroke={strokeColor}
          strokeWidth={3}
          strokeDasharray={`${circ}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 17 17)"
          fill="none"
        />
      </Svg>
      <AppText
        variant="micro"
        weight="bold"
        latinOnly
        color={strokeColor}
        style={{ position: 'absolute', fontSize: 9 }}
      >
        {doVal === null ? '—' : value.toFixed(1)}
      </AppText>
    </View>
  );
}

const ROLE_CHIPS: { id: UserRole; bn: string; en: string }[] = [
  { id: 'owner', bn: 'মালিক', en: 'Owner' },
  { id: 'manager', bn: 'ম্যানেজার', en: 'Manager' },
  { id: 'worker', bn: 'কর্মী', en: 'Worker' },
  { id: 'accountant', bn: 'হিসাবরক্ষক', en: 'Accountant' },
];

export function OwnerHomeDashboard() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { role, locale, selectedFarmId, selectPond, switchRole } = useAppContext();

  const { data: farms = [], isLoading: loadingFarms } = useQuery({
    queryKey: ['farms'],
    queryFn: () => listActiveFarms(db),
  });
  const { data: pondEntries = [], isLoading: loadingPonds } = useQuery({
    queryKey: ['pond-entries', selectedFarmId, role],
    queryFn: () => listPondEntriesWithContext(db, selectedFarmId, role),
  });
  const { data: feeds = [] } = useQuery({
    queryKey: ['feeds', selectedFarmId],
    queryFn: () => listFeedProducts(db, selectedFarmId),
  });
  const { data: finance } = useQuery({
    queryKey: ['finance-summary', selectedFarmId, role],
    queryFn: () => getFarmFinancialSummary(db, selectedFarmId, role),
  });

  const farm = farms.find((f) => f.id === selectedFarmId) ?? farms[0];
  const ponds = pondEntries.map((item) => item.pond);
  const activeCyclesCount = pondEntries.filter((e) => Boolean(e.activeCycle)).length;
  const revenue = finance?.totalRevenue ?? 0;
  const expenses = finance?.totalOperatingExpenses ?? 0;
  const cashReceived = finance?.cashReceived ?? 0;
  const receivable = finance?.totalReceivable ?? 0;
  const estProfit = finance?.estimatedOperatingProfit ?? revenue - expenses;
  const collectedPct = revenue > 0 ? Math.round((cashReceived / revenue) * 100) : 0;
  const duePct = revenue > 0 ? Math.max(0, 100 - collectedPct) : 0;

  const totalAreaDec = ponds.reduce((s, p) => s + p.areaDecimal, 0);
  const totalFeedStock = feeds.reduce((s, f) => s + f.remainingKg, 0);
  const lowFeed = feeds.find((f) => f.remainingKg < f.minAlertKg);
  const alertPondEntry = pondEntries.find(
    (e) =>
      e.latestWater &&
      (e.latestWater.flagStatus === 'warning' ||
        e.latestWater.flagStatus === 'critical' ||
        (e.latestWater.dissolvedOxygenMgL !== null && e.latestWater.dissolvedOxygenMgL < 4.5))
  );

  if (loadingFarms && loadingPonds) {
    return <LoadingState message="খামারের ড্যাশবোর্ড লোড হচ্ছে..." />;
  }

  return (
    <View style={styles.root}>
      <AquaticCanopyHeader
        role="owner"
        title={farm ? (locale === 'en' ? farm.nameEn : farm.nameBn) : 'রহমান ফিশ ফার্ম'}
        subtitle={
          farm
            ? `${farm.upazilaBn}, ${farm.districtBn} · ${locale === 'en' ? 'Farm Owner' : 'খামার মালিক'}`
            : 'ত্রিশাল, ময়মনসিংহ · খামার মালিক'
        }
      >
        <View style={styles.heroStats}>
          <AppText variant="micro" weight="semibold" color="rgba(255,255,255,0.82)">
            {locale === 'en' ? 'Estate Snapshot' : 'খামার সারসংক্ষেপ'}
          </AppText>
          <AppText variant="h2" weight="bold" color="#FFFFFF">
            {formatNum(locale, ponds.length)} {locale === 'en' ? 'ponds' : 'টি পুকুর'} ·{' '}
            {formatNum(locale, activeCyclesCount)} {locale === 'en' ? 'active' : 'সক্রিয় চক্র'} ·{' '}
            {formatNum(locale, totalAreaDec)} {locale === 'en' ? 'dec' : 'শতাংশ'}
          </AppText>
        </View>
      </AquaticCanopyHeader>

      <View style={styles.canvas}>
        {/* Role Preview Switch */}
        <FilterChipRow>
          {ROLE_CHIPS.map((r) => (
            <FilterChip
              key={r.id}
              label={locale === 'en' ? r.en : r.bn}
              selected={role === r.id}
              onPress={() => {
                void switchRole(r.id);
              }}
            />
          ))}
        </FilterChipRow>

        {/* Open Editorial Profit & Cash/Receivable Split */}
        <View style={styles.editorialSection}>
          <View style={styles.sectionHeadRow}>
            <View style={styles.kickerRow}>
              <View style={styles.goldDot} />
              <AppLabel compact color={Colours.deepTeal}>
                {locale === 'en'
                  ? 'Est. Operating Profit (Demo)'
                  : 'আনুমানিক পরিচালন মুনাফা (নমুনা)'}
              </AppLabel>
            </View>
            <TertiaryButton
              appearance="link"
              title={locale === 'en' ? 'Reports →' : 'পূর্ণ রিপোর্ট →'}
              onPress={() => router.push('/(tabs)/reports')}
            />
          </View>

          <View style={styles.profitRow}>
            <AppCurrency amount={estProfit} variant="heroDisplay" tone="profit" />
            <StatusIndicator
              mode="badge"
              tone="positive"
              label={
                locale === 'en'
                  ? `${collectedPct}% Collected`
                  : `নগদ আদায় ${formatNum(locale, collectedPct)}%`
              }
            />
          </View>

          <View style={styles.splitTrack}>
            <View style={[styles.splitCash, { width: `${collectedPct}%` }]} />
            <View style={[styles.splitDue, { width: `${duePct}%` }]} />
          </View>

          <View style={styles.ledgerTrio}>
            <Pressable
              style={styles.ledgerCol}
              onPress={() => router.push('/finance/harvest')}
            >
              <AppLabel compact>{locale === 'en' ? 'Revenue' : 'মোট বিক্রি'}</AppLabel>
              <AppCurrency amount={revenue} variant="bodySm" weight="bold" />
            </Pressable>
            <Pressable
              style={styles.ledgerCol}
              onPress={() => router.push('/finance/expenses')}
            >
              <AppLabel compact>{locale === 'en' ? 'Expenses' : 'মোট খরচ'}</AppLabel>
              <AppCurrency amount={expenses} variant="bodySm" weight="bold" />
            </Pressable>
            <Pressable
              style={[styles.ledgerCol, styles.ledgerLast]}
              onPress={() => router.push('/finance/payments')}
            >
              <AppLabel compact>{locale === 'en' ? 'Receivables' : 'বকেয়া'}</AppLabel>
              <AppCurrency amount={receivable} variant="bodySm" tone="warning" />
            </Pressable>
          </View>
        </View>

        {/* Aquatic Pond Habitat Rail */}
        <View style={styles.sectionHeadRow}>
          <AppHeading level="h3">
            {locale === 'en' ? 'Pond Habitat Status' : 'পুকুর ইকোসিস্টেম'}
          </AppHeading>
          <TertiaryButton
            appearance="link"
            title={
              locale === 'en'
                ? `All (${ponds.length}) →`
                : `সব (${formatNum(locale, ponds.length)}) →`
            }
            onPress={() => router.push('/(tabs)/ponds')}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pondRail}
        >
          {pondEntries.length === 0 ? (
            <AppCard variant="soft" style={{ width: 260 }}>
              <AppText variant="bodySm" weight="semibold">
                {locale === 'en' ? 'No active ponds yet' : 'এই খামারে এখনো কোনো পুকুর নেই'}
              </AppText>
              <PrimaryButton
                size="sm"
                title={locale === 'en' ? '+ Add First Pond' : '+ নতুন পুকুর যোগ করুন'}
                onPress={() => router.push('/ponds/form')}
              />
            </AppCard>
          ) : (
            pondEntries.map((entry) => {
              const p = entry.pond;
              const isAlert =
                entry.latestWater &&
                (entry.latestWater.flagStatus === 'warning' ||
                  entry.latestWater.flagStatus === 'critical' ||
                  (entry.latestWater.dissolvedOxygenMgL !== null &&
                    entry.latestWater.dissolvedOxygenMgL < 4.5));
              const isIdle = !entry.activeCycle;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    void selectPond(p.id);
                    router.push(`/ponds/${p.id}`);
                  }}
                  style={({ pressed }) => [
                    styles.pondTile,
                    isAlert && { borderColor: Colours.warmAccent, backgroundColor: '#FFFBF3' },
                    pressed && { backgroundColor: Colours.softSurface },
                  ]}
                >
                  <View style={styles.pondTop}>
                    <OxygenRingGauge doVal={entry.latestWater?.dissolvedOxygenMgL ?? null} />
                    <StatusIndicator
                      mode="badge"
                      tone={isAlert ? 'warning' : isIdle ? 'neutral' : 'positive'}
                      label={
                        isAlert
                          ? locale === 'en'
                            ? 'DO Alert'
                            : 'অক্সিজেন'
                          : isIdle
                          ? locale === 'en'
                            ? 'Idle'
                            : 'প্রস্তুতি'
                          : locale === 'en'
                          ? 'Healthy'
                          : 'স্বাভাবিক'
                      }
                    />
                  </View>
                  <AppText variant="bodySm" weight="bold" numberOfLines={1}>
                    {locale === 'en' ? p.nameEn : p.nameBn}
                  </AppText>
                  <AppText variant="caption" color={Colours.textSecondary} numberOfLines={1}>
                    {formatNum(locale, p.areaDecimal)} {locale === 'en' ? 'dec' : 'শতাংশ'} ·{' '}
                    {entry.activeCycle
                      ? locale === 'en'
                        ? entry.activeCycle.speciesEn || entry.activeCycle.speciesBn
                        : entry.activeCycle.speciesBn
                      : locale === 'en'
                      ? 'No cycle'
                      : 'প্রস্তুতি'}
                  </AppText>
                  <AppText variant="caption" weight="semibold" color={Colours.deepTeal} numberOfLines={1}>
                    {entry.todayFeedKg > 0
                      ? locale === 'en'
                        ? `Feed: ${entry.todayFeedKg} kg`
                        : `আজ: ${formatNum(locale, entry.todayFeedKg)} কেজি`
                      : locale === 'en'
                      ? 'Tap for details →'
                      : 'বিস্তারিত দেখুন →'}
                  </AppText>
                </Pressable>
              );
            })
          )}
        </ScrollView>

        {/* Feed Reserve Runway */}
        <AppCard variant="soft" onPress={() => router.push('/operations/inventory')}>
          <View style={styles.sectionHeadRow}>
            <View>
              <AppHeading level="h3">
                {locale === 'en' ? 'Feed Inventory' : 'খাদ্য মজুদ'}
              </AppHeading>
              <AppNumber
                value={totalFeedStock}
                unit={locale === 'en' ? 'kg total reserve' : 'কেজি মোট মজুদ'}
                variant="caption"
                color={Colours.textSecondary}
              />
            </View>
            <AppIcon name="chevronRight" size={IconSizes.md} color={Colours.deepTeal} />
          </View>
          {feeds.map((f) => {
            const isLow = f.remainingKg < f.minAlertKg;
            const pct = Math.min(100, Math.max(10, Math.round((f.remainingKg / 350) * 100)));
            return (
              <View key={f.id} style={styles.runwayItem}>
                <View style={styles.sectionHeadRow}>
                  <AppText variant="caption" weight="semibold">
                    {f.nameBn}
                  </AppText>
                  <AppNumber
                    value={f.remainingKg}
                    unit="কেজি"
                    variant="caption"
                    weight="bold"
                    color={isLow ? '#9B6A12' : Colours.deepTeal}
                  />
                </View>
                <View style={styles.runwayTrack}>
                  <View
                    style={[
                      styles.runwayFill,
                      {
                        width: `${pct}%`,
                        backgroundColor: isLow ? Colours.warmAccent : Colours.deepTeal,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </AppCard>

        {/* Priority Alerts */}
        {lowFeed ? (
          <AppAlert
            variant="warning"
            mode="tiered"
            title={`কম খাদ্য মজুদ: ${lowFeed.nameBn} (${formatNum(locale, lowFeed.remainingKg)} কেজি)`}
            body={`নির্ধারিত সতর্কতা সীমা ${formatNum(locale, lowFeed.minAlertKg)} কেজির নিচে নেমেছে।`}
            ctaLabel="ইনভেন্টরি দেখুন"
            onPress={() => router.push('/operations/inventory')}
          />
        ) : null}
        {alertPondEntry ? (
          <AppAlert
            variant="warning"
            mode="tiered"
            title={`${alertPondEntry.pond.nameBn}: পানির অক্সিজেন পর্যালোচনা`}
            body={
              alertPondEntry.latestWater?.notesBn ||
              `সর্বশেষ অক্সিজেন ${alertPondEntry.latestWater?.dissolvedOxygenMgL ?? '--'} mg/L`
            }
            ctaLabel="পুকুর দেখুন"
            onPress={async () => {
              await selectPond(alertPondEntry.pond.id);
              router.push(`/ponds/${alertPondEntry.pond.id}`);
            }}
          />
        ) : null}

        {/* Executive Action Links */}
        <View style={styles.execGrid}>
          <Pressable style={styles.execPill} onPress={() => router.push('/farms/form')}>
            <AppIcon name="home" size={16} color={Colours.deepTeal} />
            <AppText variant="caption" weight="semibold">+ খামার</AppText>
          </Pressable>
          <Pressable style={styles.execPill} onPress={() => router.push('/ponds/form')}>
            <AppIcon name="pond" size={16} color={Colours.deepTeal} />
            <AppText variant="caption" weight="semibold">+ পুকুর</AppText>
          </Pressable>
          <Pressable style={styles.execPill} onPress={() => router.push('/team/members')}>
            <AppIcon name="users" size={16} color={Colours.deepTeal} />
            <AppText variant="caption" weight="semibold">টিম</AppText>
          </Pressable>
          <Pressable
            style={styles.execPill}
            onPress={() => router.push('/settings/components-preview')}
          >
            <AppIcon name="sparkles" size={16} color={Colours.deepTeal} />
            <AppText variant="caption" weight="semibold">UI কিট</AppText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.sm,
  },
  heroStats: {
    gap: 2,
  },
  canvas: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
  },
  editorialSection: {
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
    paddingBottom: Spacing.md,
    gap: Spacing.sm,
  },
  sectionHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  goldDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colours.warmAccent,
  },
  profitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  splitTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: Colours.surfaceSubtle,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  splitCash: {
    height: '100%',
    backgroundColor: Colours.deepTeal,
  },
  splitDue: {
    height: '100%',
    backgroundColor: Colours.warmAccent,
  },
  ledgerTrio: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 4,
  },
  ledgerCol: {
    flex: 1,
    borderRightWidth: 1,
    borderRightColor: Colours.border,
    paddingRight: Spacing.xs,
    gap: 2,
  },
  ledgerLast: {
    borderRightWidth: 0,
    paddingRight: 0,
  },
  pondRail: {
    gap: Spacing.sm,
    paddingRight: Spacing.md,
  },
  pondTile: {
    width: 164,
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.lg,
    borderCurve: 'continuous',
    padding: Spacing.md,
    gap: 4,
  },
  pondTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  runwayItem: {
    gap: 4,
  },
  runwayTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: Colours.surfaceSubtle,
    overflow: 'hidden',
  },
  runwayFill: {
    height: '100%',
    borderRadius: 999,
  },
  execGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  execPill: {
    flexBasis: '22%',
    flexGrow: 1,
    minHeight: 46,
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 8,
  },
});
