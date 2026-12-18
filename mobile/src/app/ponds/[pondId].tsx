import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, IconSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { formatAreaSummary } from '@/domain/area';
import { computeCycleProductionSummary } from '@/domain/aquaculture';
import {
  archivePond,
  closeCultureCycle,
  getPondById,
  listCyclesByPond,
} from '@/repositories/pond-repository';
import { listFeedLogsByCycle } from '@/repositories/feeding-repository';
import {
  listGrowthSamplesByCycle,
  listMortalityLogsByCycle,
  listWaterLogsByPond,
} from '@/repositories/monitoring-repository';
import {
  listFishTransfersByFarm,
  listStockingEventsByCycle,
} from '@/repositories/stocking-repository';
import {
  listExpensesByFarm,
  listHarvestsByCycle,
  listSalesByFarm,
} from '@/repositories/finance-repository';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppCard,
  AppCurrency,
  AppHeading,
  AppIcon,
  AppModal,
  AppText,
  ContextLockBar,
  DestructiveButton,
  EmptyState,
  ErrorState,
  FilterChip,
  FilterChipRow,
  IconButton,
  LoadingState,
  PermissionGate,
  PrimaryButton,
  SecondaryButton,
  StatusIndicator,
} from '@/components';

type PondTabKey = 'overview' | 'feed' | 'water' | 'growth' | 'finance' | 'cycles';

export default function PondDetailRoute() {
  const router = useRouter();
  const { pondId } = useLocalSearchParams<{ pondId: string }>();
  const resolvedId = Array.isArray(pondId) ? pondId[0] : pondId ?? 'pond-1';

  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { role, locale, profile, selectedFarmId, selectCycle } = useAppContext();

  const [activeTab, setActiveTab] = useState<PondTabKey>('overview');
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [closeCycleOpen, setCloseCycleOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const {
    data: pond,
    isLoading: loadingPond,
    isError: errorPond,
    refetch: refetchPond,
  } = useQuery({
    queryKey: ['pond-detail', resolvedId],
    queryFn: () => getPondById(db, resolvedId),
  });

  const { data: cycles = [] } = useQuery({
    queryKey: ['cycles', resolvedId],
    queryFn: () => listCyclesByPond(db, resolvedId),
  });

  const activeCycle = useMemo(
    () => cycles.find((c) => c.status === 'ACTIVE') ?? cycles[0] ?? null,
    [cycles]
  );

  const cycleId = activeCycle?.id ?? '';

  const { data: stockingEvents = [] } = useQuery({
    queryKey: ['stocking', cycleId],
    enabled: Boolean(cycleId),
    queryFn: () => listStockingEventsByCycle(db, cycleId),
  });

  const { data: feedLogs = [] } = useQuery({
    queryKey: ['feed-logs', cycleId],
    enabled: Boolean(cycleId),
    queryFn: () => listFeedLogsByCycle(db, cycleId),
  });

  const { data: waterLogs = [] } = useQuery({
    queryKey: ['water-logs', resolvedId],
    queryFn: () => listWaterLogsByPond(db, resolvedId),
  });

  const { data: growthSamples = [] } = useQuery({
    queryKey: ['growth-samples', cycleId],
    enabled: Boolean(cycleId),
    queryFn: () => listGrowthSamplesByCycle(db, cycleId),
  });

  const { data: mortalityLogs = [] } = useQuery({
    queryKey: ['mortality-logs', cycleId],
    enabled: Boolean(cycleId),
    queryFn: () => listMortalityLogsByCycle(db, cycleId),
  });

  const { data: harvests = [] } = useQuery({
    queryKey: ['harvests', cycleId],
    enabled: Boolean(cycleId),
    queryFn: () => listHarvestsByCycle(db, cycleId),
  });

  const { data: transfers = [] } = useQuery({
    queryKey: ['transfers', pond?.farmId ?? selectedFarmId],
    queryFn: () => listFishTransfersByFarm(db, pond?.farmId ?? selectedFarmId),
  });

  const { data: farmExpenses = [] } = useQuery({
    queryKey: ['expenses', pond?.farmId ?? selectedFarmId, role],
    enabled: profile.canSeeFinance,
    queryFn: () => listExpensesByFarm(db, pond?.farmId ?? selectedFarmId, role),
  });

  const { data: farmSales = [] } = useQuery({
    queryKey: ['sales', pond?.farmId ?? selectedFarmId, role],
    enabled: profile.canSeeFinance,
    queryFn: () => listSalesByFarm(db, pond?.farmId ?? selectedFarmId, role),
  });

  const performance = useMemo(() => {
    const transfersIn = transfers.filter((t) => t.toCycleId === cycleId);
    const transfersOut = transfers.filter((t) => t.fromCycleId === cycleId);
    return computeCycleProductionSummary({
      stockingEvents,
      transfersIn,
      transfersOut,
      mortalityLogs,
      harvests,
      feedLogs,
      latestGrowthSample: growthSamples[0] ?? null,
    });
  }, [
    transfers,
    cycleId,
    stockingEvents,
    mortalityLogs,
    harvests,
    feedLogs,
    growthSamples,
  ]);

  const pondExpenses = useMemo(
    () => farmExpenses.filter((e) => !e.voided && e.pondId === resolvedId),
    [farmExpenses, resolvedId]
  );

  const pondSales = useMemo(
    () => farmSales.filter((s) => !s.voided && s.pondId === resolvedId),
    [farmSales, resolvedId]
  );

  const pondFeedCost = useMemo(
    () => feedLogs.reduce((sum, fl) => sum + Number(fl.costSnapshot || 0), 0),
    [feedLogs]
  );

  const pondTotalExpense =
    pondExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0) + pondFeedCost;
  const pondTotalRevenue = pondSales.reduce((sum, s) => sum + Number(s.netTotal || 0), 0);
  const pondTotalCollected = pondSales.reduce((sum, s) => sum + Number(s.receivedAmount || 0), 0);
  const pondTotalDue = pondSales.reduce((sum, s) => sum + Number(s.dueAmount || 0), 0);

  const latestGrowth = growthSamples[0] ?? null;

  const tabs: { id: PondTabKey; label: string }[] = [
    { id: 'overview', label: locale === 'en' ? 'Overview' : 'সংক্ষিপ্ত' },
    { id: 'feed', label: locale === 'en' ? 'Feed Logs' : 'খাদ্য লগ' },
    { id: 'water', label: locale === 'en' ? 'Water' : 'পানি' },
    { id: 'growth', label: locale === 'en' ? 'Growth & Mortality' : 'বৃদ্ধি ও মৃত্যু' },
    ...(profile.canSeeFinance
      ? [{ id: 'finance' as const, label: locale === 'en' ? 'Finance' : 'আর্থিক' }]
      : []),
    { id: 'cycles', label: locale === 'en' ? 'Cycle History' : 'চক্র ইতিহাস' },
  ];

  const handleArchivePond = async () => {
    setSubmitting(true);
    try {
      await archivePond(db, role, resolvedId, 'user-local', 'আতিকুর রহমান');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ponds'] }),
        queryClient.invalidateQueries({ queryKey: ['pond-entries'] }),
      ]);
      setArchiveOpen(false);
      router.replace('/(tabs)/ponds');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseCycle = async () => {
    if (!activeCycle || !pond) return;
    setSubmitting(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      await closeCultureCycle(
        db,
        activeCycle.id,
        today,
        'user-local',
        'আতিকুর রহমান',
        pond.farmId
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cycles', resolvedId] }),
        queryClient.invalidateQueries({ queryKey: ['pond-entries'] }),
      ]);
      setCloseCycleOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PermissionGate routeKey="ponds/[pondId]" pondId={resolvedId}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="dark" />

        {/* S06B Header Topbar */}
        <View style={styles.topbar}>
          <IconButton
            icon="chevronLeft"
            variant="ghost"
            accessibilityLabel={locale === 'en' ? 'Back' : 'পিছনে যান'}
            onPress={() => router.back()}
          />
          <View style={styles.titleWrap}>
            <AppHeading level="h2" numberOfLines={1}>
              {pond
                ? locale === 'en'
                  ? pond.nameEn
                  : pond.nameBn
                : locale === 'en'
                ? 'Pond Details'
                : 'পুকুর বিস্তারিত'}
            </AppHeading>
            {pond ? (
              <AppText variant="caption" color={Colours.textSecondary} numberOfLines={1}>
                {formatAreaSummary(pond.areaDecimal, locale, 33)}
              </AppText>
            ) : null}
          </View>
          <StatusIndicator mode="sync" style={styles.topbarSync} />
          {profile.canCreatePond && pond ? (
            <IconButton
              icon="edit"
              variant="surface"
              accessibilityLabel={locale === 'en' ? 'Edit Pond' : 'পুকুর সম্পাদনা'}
              onPress={() => router.push(`/ponds/form?pondId=${pond.id}`)}
            />
          ) : null}
        </View>

        {loadingPond ? (
          <LoadingState message="পুকুরের বিবরণ লোড হচ্ছে..." />
        ) : errorPond || !pond ? (
          <ErrorState
            title="পুকুরের তথ্য পাওয়া যায়নি"
            message="পুকুরের রেকর্ড লোড করতে সমস্যা হয়েছে অথবা পুকুরটি আর্কাইভ করা হয়েছে।"
            onRetry={() => {
              void refetchPond();
            }}
          />
        ) : (
          <ScrollView
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
          >
            <ContextLockBar />

            {/* 6-Tab Scrollable Pill Bar */}
            <FilterChipRow>
              {tabs.map((tab) => (
                <FilterChip
                  key={tab.id}
                  label={tab.label}
                  selected={activeTab === tab.id}
                  onPress={() => setActiveTab(tab.id)}
                />
              ))}
            </FilterChipRow>

            {activeTab === 'overview' ? (
              <View style={styles.sectionStack}>
                {/* Deep Teal Active Cycle Card */}
                {activeCycle && activeCycle.status === 'ACTIVE' ? (
                  <View style={styles.heroCycleCard}>
                    <View style={styles.heroTopRow}>
                      <View style={styles.heroTopLeft}>
                        <AppText
                          variant="caption"
                          weight="semibold"
                          color="rgba(255,255,255,0.82)"
                        >
                          {locale === 'en' ? 'Active Culture Cycle' : 'বর্তমান চাষ চক্র'}
                        </AppText>
                        <AppHeading level="h2" color="#FFFFFF">
                          {activeCycle.nameBn}
                        </AppHeading>
                        <AppText variant="caption" color="rgba(255,255,255,0.85)">
                          {activeCycle.speciesBn} · {activeCycle.cultureMethodBn}
                        </AppText>
                      </View>
                      <View style={styles.activeBadge}>
                        <AppText variant="micro" weight="bold" color="#FFFFFF">
                          সক্রিয় চক্র
                        </AppText>
                      </View>
                    </View>

                    <View style={styles.heroDivider} />

                    <View style={styles.heroKpiRow}>
                      <View style={styles.heroKpiCol}>
                        <AppText variant="micro" color="rgba(255,255,255,0.78)">
                          মজুদ পোনা
                        </AppText>
                        <AppText variant="h3" weight="bold" color="#FFFFFF">
                          {formatNum(locale, performance.totalStockedCount)}
                        </AppText>
                      </View>
                      <View style={styles.heroKpiCol}>
                        <AppText variant="micro" color="rgba(255,255,255,0.78)">
                          গড় ওজন (নমুনা)
                        </AppText>
                        <AppText variant="h3" weight="bold" color="#FFFFFF">
                          {latestGrowth
                            ? `${formatNum(locale, latestGrowth.avgWeightG)} গ্রাম`
                            : 'নমুনা নেই'}
                        </AppText>
                      </View>
                      <View style={styles.heroKpiCol}>
                        <AppText variant="micro" color="rgba(255,255,255,0.78)">
                          আনুমানিক বায়োমাস
                        </AppText>
                        <AppText variant="h3" weight="bold" color="#FFFFFF">
                          {performance.standingBiomass.value !== null
                            ? `~${formatNum(locale, performance.standingBiomass.value)} কেজি`
                            : 'পর্যাপ্ত তথ্য নেই'}
                        </AppText>
                      </View>
                    </View>
                  </View>
                ) : (
                  <EmptyState
                    artwork="pond"
                    title="কোনো সক্রিয় চাষ চক্র চালু নেই"
                    description="পোনা মজুদ এবং উৎপাদন হিসাব শুরু করতে নতুন চাষ চক্র সেটআপ করুন।"
                    actionLabel={profile.canCreatePond ? '+ নতুন চাষ চক্র শুরু করুন' : undefined}
                    onAction={
                      profile.canCreatePond
                        ? () => router.push(`/cycles/setup?pondId=${pond.id}`)
                        : undefined
                    }
                  />
                )}

                {/* Pond Spec & Apparent FCR Card */}
                <AppCard>
                  <View style={styles.specRow}>
                    <AppText variant="bodySm" color={Colours.textSecondary}>
                      পুকুরের ধরন ও গভীরতা:
                    </AppText>
                    <AppText variant="bodySm" weight="bold">
                      {pond.pondTypeBn} ·{' '}
                      {pond.waterDepthFt
                        ? `${formatNum(locale, pond.waterDepthFt)} ফুট`
                        : 'তথ্য নেই'}
                    </AppText>
                  </View>
                  <View style={styles.specRow}>
                    <AppText variant="bodySm" color={Colours.textSecondary}>
                      সরল আনুমানিক FCR:
                    </AppText>
                    <AppText
                      variant="bodySm"
                      weight="bold"
                      color={
                        performance.apparentFCR.value !== null
                          ? Colours.deepTeal
                          : Colours.textSecondary
                      }
                    >
                      {performance.apparentFCR.value !== null
                        ? performance.apparentFCR.labelBn
                        : 'পর্যাপ্ত তথ্য নেই'}
                    </AppText>
                  </View>
                  <View style={styles.specRow}>
                    <AppText variant="bodySm" color={Colours.textSecondary}>
                      আনুমানিক বেঁচে থাকার হার:
                    </AppText>
                    <AppText variant="bodySm" weight="semibold">
                      {performance.survivalRate.value !== null
                        ? performance.survivalRate.labelBn
                        : 'তথ্য পর্যাপ্ত নয়'}
                    </AppText>
                  </View>
                </AppCard>

                {/* 4 Operational Quick-Entry Tiles */}
                {role !== 'accountant' ? (
                  <View style={styles.opsGrid}>
                    <Pressable
                      style={styles.opsBtn}
                      onPress={() => router.push('/operations/feeding')}
                    >
                      <View style={styles.opsIcon}>
                        <AppIcon name="feed" size={18} color={Colours.deepTeal} />
                      </View>
                      <AppText variant="bodySm" weight="bold">
                        খাদ্য দিন
                      </AppText>
                    </Pressable>
                    <Pressable
                      style={styles.opsBtn}
                      onPress={() => router.push('/operations/water-quality')}
                    >
                      <View style={styles.opsIcon}>
                        <AppIcon name="droplet" size={18} color={Colours.deepTeal} />
                      </View>
                      <AppText variant="bodySm" weight="bold">
                        পানি পরীক্ষা
                      </AppText>
                    </Pressable>
                    <Pressable
                      style={styles.opsBtn}
                      onPress={() => router.push('/operations/growth')}
                    >
                      <View style={styles.opsIcon}>
                        <AppIcon name="fish" size={18} color={Colours.deepTeal} />
                      </View>
                      <AppText variant="bodySm" weight="bold">
                        বৃদ্ধি নমুনা
                      </AppText>
                    </Pressable>
                    <Pressable
                      style={styles.opsBtn}
                      onPress={() => router.push('/operations/mortality')}
                    >
                      <View style={styles.opsIcon}>
                        <AppIcon name="alert" size={18} color="#9B6A12" />
                      </View>
                      <AppText variant="bodySm" weight="bold">
                        মৃত্যুহার
                      </AppText>
                    </Pressable>
                  </View>
                ) : null}

                {/* Cycle Setup & Stocking / Transfer Navigation Buttons */}
                {profile.canCreatePond ? (
                  <View style={styles.twoColBtns}>
                    <SecondaryButton
                      title="নতুন চক্র / সেটআপ"
                      onPress={() => router.push(`/cycles/setup?pondId=${pond.id}`)}
                      style={styles.halfBtn}
                    />
                    <SecondaryButton
                      title="পোনা ও স্থানান্তর"
                      onPress={() => router.push(`/ponds/stocking?pondId=${pond.id}`)}
                      style={styles.halfBtn}
                    />
                  </View>
                ) : null}

                {/* Owner Pond Archive Danger Action */}
                {role === 'owner' ? (
                  <DestructiveButton
                    title="পুকুর আর্কাইভ করুন"
                    onPress={() => setArchiveOpen(true)}
                  />
                ) : null}
              </View>
            ) : null}

            {/* Tab 2: Feed Logs */}
            {activeTab === 'feed' ? (
              <View style={styles.sectionStack}>
                {feedLogs.length === 0 ? (
                  <EmptyState
                    artwork="pond"
                    title="এই পুকুরে কোনো খাদ্য লগ নেই"
                    description="দৈনিক খাদ্য এন্ট্রি যোগ করলে এখানে পুকুরভিত্তিক খাদ্য তালিকা দেখা যাবে।"
                    actionLabel={role !== 'accountant' ? '+ খাদ্য এন্ট্রি দিন' : undefined}
                    onAction={
                      role !== 'accountant'
                        ? () => router.push('/operations/feeding')
                        : undefined
                    }
                  />
                ) : (
                  feedLogs.map((fl) => (
                    <AppCard key={fl.id}>
                      <View style={styles.specRow}>
                        <AppText variant="bodySm" weight="bold">
                          {fl.feedNameSnapshotBn}
                        </AppText>
                        <StatusIndicator
                          mode="badge"
                          tone="positive"
                          label={`${formatNum(locale, fl.quantityKg)} কেজি`}
                        />
                      </View>
                      <AppText variant="caption" color={Colours.textSecondary}>
                        {formatNum(locale, fl.feedDate)} · {fl.feedTime} · এন্ট্রি: {fl.recordedByBn}
                      </AppText>
                      {fl.notesBn ? (
                        <AppText variant="caption" color={Colours.textMuted}>
                          {fl.notesBn}
                        </AppText>
                      ) : null}
                    </AppCard>
                  ))
                )}
              </View>
            ) : null}

            {/* Tab 3: Water Quality */}
            {activeTab === 'water' ? (
              <View style={styles.sectionStack}>
                {waterLogs.length === 0 ? (
                  <EmptyState
                    artwork="pond"
                    title="পানি পরীক্ষার কোনো রেকর্ড নেই"
                    description="DO, pH ও তাপমাত্রা পরীক্ষা করে লগ সংরক্ষণ করুন।"
                    actionLabel={role !== 'accountant' ? '+ পানি পরীক্ষা লিখুন' : undefined}
                    onAction={
                      role !== 'accountant'
                        ? () => router.push('/operations/water-quality')
                        : undefined
                    }
                  />
                ) : (
                  waterLogs.map((wl) => (
                    <AppCard key={wl.id}>
                      <View style={styles.specRow}>
                        <AppText variant="bodySm" weight="bold">
                          DO: {wl.dissolvedOxygenMgL ?? '--'} mg/L · pH: {wl.ph ?? '--'}
                        </AppText>
                        <StatusIndicator
                          mode="badge"
                          tone={
                            wl.flagStatus === 'critical'
                              ? 'danger'
                              : wl.flagStatus === 'warning'
                              ? 'warning'
                              : 'positive'
                          }
                          label={
                            wl.flagStatus === 'critical'
                              ? 'জরুরি'
                              : wl.flagStatus === 'warning'
                              ? 'সতর্কতা'
                              : 'স্বাভাবিক'
                          }
                        />
                      </View>
                      <AppText variant="caption" color={Colours.textSecondary}>
                        তাপমাত্রা: {wl.tempCelsius ?? '--'}°C · অ্যামোনিয়া:{' '}
                        {wl.ammoniaMgL ?? '--'} mg/L · {wl.methodBn}
                      </AppText>
                      {wl.notesBn ? (
                        <AppText variant="caption" color={Colours.textMuted}>
                          {wl.notesBn} ({wl.recordedByBn})
                        </AppText>
                      ) : null}
                    </AppCard>
                  ))
                )}
              </View>
            ) : null}

            {/* Tab 4: Growth & Mortality */}
            {activeTab === 'growth' ? (
              <View style={styles.sectionStack}>
                <AppHeading level="h3">মাছের বৃদ্ধি নমুনা ({formatNum(locale, growthSamples.length)})</AppHeading>
                {growthSamples.length === 0 ? (
                  <AppAlert
                    variant="info"
                    title="কোনো বৃদ্ধি নমুনা নেই"
                    body="জাল টেনে মাছের নমুনা ওজন নিলে এখানে গড় ওজন ও বায়োমাস দেখা যাবে।"
                  />
                ) : (
                  growthSamples.map((gs) => (
                    <AppCard key={gs.id}>
                      <View style={styles.specRow}>
                        <AppText variant="bodySm" weight="bold">
                          গড় ওজন: {formatNum(locale, gs.avgWeightG)} গ্রাম
                        </AppText>
                        <StatusIndicator
                          mode="badge"
                          tone="positive"
                          label={`${formatNum(locale, gs.sampleCount)}টি নমুনা`}
                        />
                      </View>
                      <AppText variant="caption" color={Colours.textSecondary}>
                        তারিখ: {formatNum(locale, gs.sampleDate)} · মোট নমুনা ওজন:{' '}
                        {formatNum(locale, gs.totalSampleWeightKg)} কেজি
                      </AppText>
                      {gs.estimatedBiomassKg !== null ? (
                        <AppText variant="caption" color={Colours.deepTeal} weight="semibold">
                          আনুমানিক বায়োমাস: ~{formatNum(locale, gs.estimatedBiomassKg)} কেজি
                        </AppText>
                      ) : null}
                    </AppCard>
                  ))
                )}

                <AppHeading level="h3">মৃত্যুহার রেকর্ড ({formatNum(locale, mortalityLogs.length)})</AppHeading>
                {mortalityLogs.length === 0 ? (
                  <AppAlert
                    variant="info"
                    title="কোনো মৃত্যুহার রেকর্ড হয়নি"
                    body="এই চক্রে এখনো কোনো মাছের মৃত্যুর তথ্য যোগ করা হয়নি।"
                  />
                ) : (
                  mortalityLogs.map((ml) => (
                    <AppCard key={ml.id}>
                      <View style={styles.specRow}>
                        <AppText variant="bodySm" weight="bold">
                          {ml.speciesBn} · {formatNum(locale, ml.mortalityCount)}টি মাছ
                        </AppText>
                        <StatusIndicator mode="badge" tone="warning" label="মৃত্যুহার" />
                      </View>
                      <AppText variant="caption" color={Colours.textSecondary}>
                        {formatNum(locale, ml.recordedDate)} · লক্ষণ: {ml.symptomsBn || 'তথ্য নেই'}
                      </AppText>
                      {ml.actionTakenBn ? (
                        <AppText variant="caption" color={Colours.textMuted}>
                          ব্যবস্থা: {ml.actionTakenBn}
                        </AppText>
                      ) : null}
                    </AppCard>
                  ))
                )}
              </View>
            ) : null}

            {/* Tab 5: Financial (Strictly Owner / Accountant Only) */}
            {activeTab === 'finance' && profile.canSeeFinance ? (
              <View style={styles.sectionStack}>
                <AppCard variant="soft">
                  <AppHeading level="h3">পুকুরের আর্থিক সারসংক্ষেপ</AppHeading>
                  <View style={styles.finGrid}>
                    <View style={styles.finCol}>
                      <AppText variant="caption" color={Colours.textSecondary}>
                        মোট বিক্রি
                      </AppText>
                      <AppCurrency amount={pondTotalRevenue} variant="h3" weight="bold" />
                    </View>
                    <View style={styles.finCol}>
                      <AppText variant="caption" color={Colours.textSecondary}>
                        নগদ আদায়
                      </AppText>
                      <AppCurrency amount={pondTotalCollected} variant="h3" weight="bold" />
                    </View>
                    <View style={styles.finCol}>
                      <AppText variant="caption" color={Colours.textSecondary}>
                        বকেয়া পাওনা
                      </AppText>
                      <AppCurrency amount={pondTotalDue} variant="h3" tone="warning" />
                    </View>
                    <View style={styles.finCol}>
                      <AppText variant="caption" color={Colours.textSecondary}>
                        মোট খরচ (খাদ্যসহ)
                      </AppText>
                      <AppCurrency amount={pondTotalExpense} variant="h3" weight="bold" />
                    </View>
                  </View>
                </AppCard>

                <AppHeading level="h3">খরচ তালিকা ({formatNum(locale, pondExpenses.length)})</AppHeading>
                {pondExpenses.length === 0 ? (
                  <EmptyState
                    artwork="ledger"
                    title="এই পুকুরে কোনো সরাসরি খরচ নেই"
                    description="পুকুরভিত্তিক খরচ লিখলে এখানে হিসাব প্রদর্শিত হবে।"
                  />
                ) : (
                  pondExpenses.map((ex) => (
                    <AppCard key={ex.id}>
                      <View style={styles.specRow}>
                        <AppText variant="bodySm" weight="bold">
                          {ex.categoryBn}
                        </AppText>
                        <AppCurrency amount={ex.amount} variant="bodySm" weight="bold" />
                      </View>
                      <AppText variant="caption" color={Colours.textSecondary}>
                        {formatNum(locale, ex.expenseDate)} · {ex.supplierBn || 'সরবরাহকারী নেই'}
                      </AppText>
                    </AppCard>
                  ))
                )}
              </View>
            ) : null}

            {/* Tab 6: Cycle History */}
            {activeTab === 'cycles' ? (
              <View style={styles.sectionStack}>
                {cycles.length === 0 ? (
                  <EmptyState
                    artwork="pond"
                    title="কোনো চাষ চক্র পাওয়া যায়নি"
                    description="পুকুরটির প্রথম চাষ চক্র তৈরি করুন।"
                    actionLabel={profile.canCreatePond ? '+ নতুন চাষ চক্র' : undefined}
                    onAction={
                      profile.canCreatePond
                        ? () => router.push(`/cycles/setup?pondId=${pond.id}`)
                        : undefined
                    }
                  />
                ) : (
                  cycles.map((cy) => (
                    <AppCard key={cy.id}>
                      <View style={styles.specRow}>
                        <View style={{ flex: 1 }}>
                          <AppText variant="bodySm" weight="bold">
                            {cy.nameBn}
                          </AppText>
                          <AppText variant="caption" color={Colours.textSecondary}>
                            {cy.speciesBn} · {cy.cultureMethodBn}
                          </AppText>
                        </View>
                        <StatusIndicator
                          mode="badge"
                          tone={cy.status === 'ACTIVE' ? 'positive' : 'neutral'}
                          label={cy.status === 'ACTIVE' ? 'সক্রিয়' : 'সমাপ্ত'}
                        />
                      </View>
                      <AppText variant="caption" color={Colours.textMuted}>
                        শুরু: {formatNum(locale, cy.startDate)} ·{' '}
                        {cy.actualEndDate
                          ? `সমাপ্ত: ${formatNum(locale, cy.actualEndDate)}`
                          : cy.expectedEndDate
                          ? `সম্ভাব্য শেষ: ${formatNum(locale, cy.expectedEndDate)}`
                          : 'চলমান'}
                      </AppText>
                      {cy.status === 'ACTIVE' && profile.canCreatePond ? (
                        <View style={styles.cycleActionRow}>
                          <SecondaryButton
                            size="sm"
                            title="এই চক্র সক্রিয় করুন"
                            onPress={() => {
                              void selectCycle(cy.id);
                            }}
                            style={styles.halfBtn}
                          />
                          <DestructiveButton
                            size="sm"
                            title="চক্র সমাপ্ত করুন"
                            onPress={() => setCloseCycleOpen(true)}
                            style={styles.halfBtn}
                          />
                        </View>
                      ) : null}
                    </AppCard>
                  ))
                )}
              </View>
            ) : null}
          </ScrollView>
        )}

        {/* Archive Pond Confirmation Modal */}
        <AppModal
          visible={archiveOpen}
          onClose={() => setArchiveOpen(false)}
          title="পুকুর আর্কাইভ নিশ্চিতকরণ"
          subtitle="আর্কাইভ করলে পুকুরটি সক্রিয় তালিকা থেকে সরে যাবে, তবে সব হিসাব ও লগ সুরক্ষিত থাকবে।"
          footer={
            <View style={styles.twoColBtns}>
              <SecondaryButton
                title="বাতিল"
                onPress={() => setArchiveOpen(false)}
                style={styles.halfBtn}
              />
              <DestructiveButton
                title="আর্কাইভ করুন"
                loading={submitting}
                onPress={() => {
                  void handleArchivePond();
                }}
                style={styles.halfBtn}
              />
            </View>
          }
        >
          <AppText variant="bodySm" color={Colours.textSecondary}>
            আপনি কি নিশ্চিতভাবে পুকুরটি আর্কাইভ করতে চান?
          </AppText>
        </AppModal>

        {/* Close Culture Cycle Confirmation Modal */}
        <AppModal
          visible={closeCycleOpen}
          onClose={() => setCloseCycleOpen(false)}
          title="চাষ চক্র সমাপ্ত ঘোষণা"
          subtitle="বর্তমান চক্রটি সমাপ্ত করলে নতুন চক্র শুরু করা যাবে। পুরনো সব তথ্য চক্র ইতিহাসে থাকবে।"
          footer={
            <View style={styles.twoColBtns}>
              <SecondaryButton
                title="বাতিল"
                onPress={() => setCloseCycleOpen(false)}
                style={styles.halfBtn}
              />
              <PrimaryButton
                title="চক্র সমাপ্ত করুন"
                loading={submitting}
                onPress={() => {
                  void handleCloseCycle();
                }}
                style={styles.halfBtn}
              />
            </View>
          }
        >
          <AppText variant="bodySm" color={Colours.textSecondary}>
            {activeCycle?.nameBn} চক্রটি আজকের তারিখে সমাপ্ত হবে।
          </AppText>
        </AppModal>
      </SafeAreaView>
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colours.bgMain,
  },
  topbar: {
    minHeight: ComponentSizes.topBarMinHeight,
    backgroundColor: Colours.surfaceWhite,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  titleWrap: {
    flex: 1,
    minWidth: 0,
  },
  topbarSync: {
    alignSelf: 'center',
  },
  body: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  sectionStack: {
    gap: Spacing.md,
  },
  heroCycleCard: {
    backgroundColor: Colours.deepTeal,
    borderRadius: Radii.xl,
    borderCurve: 'continuous',
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  heroTopLeft: {
    flex: 1,
    gap: 2,
  },
  activeBadge: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  heroDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  heroKpiRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  heroKpiCol: {
    flex: 1,
    gap: 2,
  },
  specRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  opsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  opsBtn: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 54,
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.lg,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  opsIcon: {
    width: 34,
    height: 34,
    borderRadius: Radii.md,
    backgroundColor: Colours.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  twoColBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  halfBtn: {
    flex: 1,
  },
  finGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  finCol: {
    flexBasis: '45%',
    flexGrow: 1,
    gap: 2,
  },
  cycleActionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
});
