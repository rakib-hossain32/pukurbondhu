import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { ZodError } from 'zod';
import { Colours, ComponentSizes, IconSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { computeCycleProductionSummary } from '@/domain/aquaculture';
import { listCyclesByPond } from '@/repositories/pond-repository';
import { listFeedLogsByCycle } from '@/repositories/feeding-repository';
import {
  listGrowthSamplesByCycle,
  listMortalityLogsByCycle,
  recordGrowthSample,
} from '@/repositories/monitoring-repository';
import {
  listFishTransfersByFarm,
  listStockingEventsByCycle,
} from '@/repositories/stocking-repository';
import { listHarvestsByCycle } from '@/repositories/finance-repository';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppCard,
  AppChart,
  AppHeading,
  AppIcon,
  AppInput,
  AppText,
  ContextLockBar,
  DateInput,
  EmptyState,
  IconButton,
  LoadingState,
  NumericInput,
  PermissionGate,
  PrimaryButton,
  SelectInput,
  StatusIndicator,
  type AppChartBarDatum,
  type AppChartTableRow,
  type SelectOption,
} from '@/components';

const SAMPLING_METHOD_OPTIONS: SelectOption<string>[] = [
  { value: 'ঝাঁকি জাল নমুনা', label: 'ঝাঁকি জাল নমুনা (Cast Net)' },
  { value: 'বেড় জাল নমুনা', label: 'বেড় জাল নমুনা (Seine Net)' },
  { value: 'হাপায় ওজন', label: 'হাপায় ওজন পরিমাপ' },
];

export default function GrowthRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { locale, profile, selectedFarmId, selectedPondId, selectedCycleId } =
    useAppContext();

  const [sampleCountText, setSampleCountText] = useState('30');
  const [totalKgText, setTotalKgText] = useState('12.6');
  const [sampleDate, setSampleDate] = useState('2026-12-17');
  const [methodBn, setMethodBn] = useState('ঝাঁকি জাল নমুনা');
  const [notesBn, setNotesBn] = useState('');
  const [showOptional, setShowOptional] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const { data: cycles = [], isLoading: loadingCycles } = useQuery({
    queryKey: ['cycles', selectedPondId],
    enabled: Boolean(selectedPondId),
    queryFn: () => listCyclesByPond(db, selectedPondId),
  });

  const activeCycle = useMemo(() => {
    const bySelected = cycles.find((c) => c.id === selectedCycleId);
    if (bySelected && bySelected.status === 'ACTIVE') return bySelected;
    return cycles.find((c) => c.status === 'ACTIVE') ?? cycles[0] ?? null;
  }, [cycles, selectedCycleId]);

  const effectiveCycleId = activeCycle?.id ?? '';

  const { data: growthSamples = [] } = useQuery({
    queryKey: ['growth-samples', effectiveCycleId],
    enabled: Boolean(effectiveCycleId),
    queryFn: () => listGrowthSamplesByCycle(db, effectiveCycleId),
  });

  const { data: stockingEvents = [] } = useQuery({
    queryKey: ['stocking', effectiveCycleId],
    enabled: Boolean(effectiveCycleId),
    queryFn: () => listStockingEventsByCycle(db, effectiveCycleId),
  });

  const { data: feedLogs = [] } = useQuery({
    queryKey: ['feed-logs', effectiveCycleId],
    enabled: Boolean(effectiveCycleId),
    queryFn: () => listFeedLogsByCycle(db, effectiveCycleId),
  });

  const { data: mortalityLogs = [] } = useQuery({
    queryKey: ['mortality-logs', effectiveCycleId],
    enabled: Boolean(effectiveCycleId),
    queryFn: () => listMortalityLogsByCycle(db, effectiveCycleId),
  });

  const { data: harvests = [] } = useQuery({
    queryKey: ['harvests', effectiveCycleId],
    enabled: Boolean(effectiveCycleId),
    queryFn: () => listHarvestsByCycle(db, effectiveCycleId),
  });

  const { data: transfers = [] } = useQuery({
    queryKey: ['transfers', selectedFarmId],
    queryFn: () => listFishTransfersByFarm(db, selectedFarmId),
  });

  const summary = useMemo(() => {
    const transfersIn = transfers.filter((t) => t.toCycleId === effectiveCycleId);
    const transfersOut = transfers.filter((t) => t.fromCycleId === effectiveCycleId);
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
    effectiveCycleId,
    stockingEvents,
    mortalityLogs,
    harvests,
    feedLogs,
    growthSamples,
  ]);

  const latestSample = growthSamples[0] ?? null;
  const growthPct = useMemo(() => {
    if (!latestSample || !latestSample.prevAvgWeightG || latestSample.prevAvgWeightG <= 0) {
      return null;
    }
    return (
      Math.round(
        ((latestSample.avgWeightG - latestSample.prevAvgWeightG) /
          latestSample.prevAvgWeightG) *
          1000
      ) / 10
    );
  }, [latestSample]);

  const sampleCountNum = Math.trunc(Number(sampleCountText) || 0);
  const totalKgNum = Number(totalKgText) || 0;
  const previewAvgWeightG =
    sampleCountNum > 0 && totalKgNum > 0
      ? Math.round(((totalKgNum * 1000) / sampleCountNum) * 10) / 10
      : 0;

  const chartData = useMemo(() => {
    const recent = [...growthSamples].slice(0, 4).reverse();
    const bars: AppChartBarDatum[] = recent.map((gs) => ({
      label: formatNum(locale, gs.sampleDate.slice(5, 10)),
      v1: gs.avgWeightG,
    }));
    const tableRows: AppChartTableRow[] = recent.map((gs) => ({
      label: formatNum(locale, gs.sampleDate),
      c1: `${formatNum(locale, gs.avgWeightG)} গ্রাম (${formatNum(locale, gs.sampleCount)}টি)`,
    }));
    return { bars, tableRows };
  }, [growthSamples, locale]);

  const handleSave = async () => {
    setErrorMsg('');
    setSavedNotice('');
    if (!effectiveCycleId) {
      setErrorMsg('বৃদ্ধি নমুনা সংরক্ষণের আগে পুকুরে একটি চাষ চক্র চালু করুন।');
      return;
    }
    if (sampleCountNum <= 0 || totalKgNum <= 0) {
      setErrorMsg('নমুনা মাছের সংখ্যা ও মোট ওজন (কেজি) ০-এর বেশি হতে হবে।');
      return;
    }

    setSaving(true);
    try {
      const saved = await recordGrowthSample(db, {
        farmId: selectedFarmId,
        pondId: selectedPondId,
        cycleId: effectiveCycleId,
        sampleDate,
        sampleCount: sampleCountNum,
        totalSampleWeightKg: totalKgNum,
        measurementMethodBn: methodBn,
        notesBn: notesBn.trim(),
        recordedByBn: profile.nameBn,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['growth-samples', effectiveCycleId] }),
        queryClient.invalidateQueries({ queryKey: ['pond-entries'] }),
      ]);
      setNotesBn('');
      setSavedNotice(
        `নমুনা সংরক্ষিত হয়েছে — নতুন গড় ওজন: ${formatNum(
          locale,
          saved.avgWeightG
        )} গ্রাম।`
      );
    } catch (err) {
      if (err instanceof ZodError) {
        setErrorMsg(err.issues[0]?.message ?? 'তথ্যের মান সঠিক নয়');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'সংরক্ষণে সমস্যা হয়েছে');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <PermissionGate routeKey="operations/growth">
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <View style={styles.topbar}>
          <IconButton
            icon="chevronLeft"
            variant="ghost"
            accessibilityLabel={locale === 'en' ? 'Back' : 'পিছনে যান'}
            onPress={() => router.back()}
          />
          <AppHeading level="h2" style={styles.topbarTitle}>
            {locale === 'en' ? 'Fish Growth & Biomass' : 'মাছের বৃদ্ধি পরিমাপ'}
          </AppHeading>
          <StatusIndicator mode="sync" style={styles.topbarSync} />
        </View>

        {loadingCycles ? (
          <LoadingState message="বৃদ্ধি ও বায়োমাস হিসাব লোড হচ্ছে..." />
        ) : (
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            <ContextLockBar />

            {!activeCycle ? (
              <AppAlert
                variant="warning"
                mode="tiered"
                title="সক্রিয় চাষ চক্র পাওয়া যায়নি"
                body="মাছের বৃদ্ধি ও আনুমানিক বায়োমাস দেখতে আগে পুকুরের চাষ চক্র সেটআপ করুন।"
                ctaLabel="চক্র সেটআপ করুন"
                onPress={() => router.push(`/cycles/setup?pondId=${selectedPondId}`)}
              />
            ) : null}

            {/* Calculated Standing Biomass Summary Card */}
            <AppCard variant="soft">
              <View style={styles.summaryTopRow}>
                <View style={{ flex: 1 }}>
                  <AppText variant="caption" color={Colours.textSecondary}>
                    আনুমানিক মোট বায়োমাস (হিসাবকৃত)
                  </AppText>
                  <AppText variant="heroDisplay" weight="bold" color={Colours.forestText}>
                    {summary.standingBiomass.value !== null
                      ? `~${formatNum(locale, summary.standingBiomass.value)} কেজি`
                      : 'তথ্য পর্যাপ্ত নয়'}
                  </AppText>
                </View>
                {growthPct !== null ? (
                  <StatusIndicator
                    mode="badge"
                    tone={growthPct >= 0 ? 'positive' : 'warning'}
                    label={`${growthPct >= 0 ? '+' : ''}${formatNum(
                      locale,
                      growthPct
                    )}% বৃদ্ধি`}
                  />
                ) : (
                  <StatusIndicator mode="badge" tone="neutral" label="প্রাথমিক নমুনা" />
                )}
              </View>
              <AppText variant="caption" color={Colours.textSecondary}>
                সর্বশেষ গড় ওজন:{' '}
                {latestSample
                  ? `${formatNum(locale, latestSample.avgWeightG)} গ্রাম`
                  : 'নমুনা নেই'}{' '}
                · সরল আনুমানিক FCR: {summary.apparentFCR.labelBn} · আনুমানিক জীবিত:{' '}
                {formatNum(locale, summary.estimatedSurvivingCount)}টি
              </AppText>
            </AppCard>

            {savedNotice ? (
              <AppAlert variant="info" title="নমুনা সংরক্ষিত" body={savedNotice} />
            ) : null}
            {errorMsg ? (
              <AppAlert variant="danger" title="এন্ট্রি ত্রুটি" body={errorMsg} />
            ) : null}

            {/* Record New Growth Sample Card */}
            <AppCard style={styles.formCard}>
              <AppHeading level="h3">নতুন নমুনা ওজন যোগ করুন</AppHeading>
              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <NumericInput
                    label="নমুনা মাছের সংখ্যা"
                    required
                    allowDecimal={false}
                    value={sampleCountText}
                    onChangeText={setSampleCountText}
                    unit="টি"
                  />
                </View>
                <View style={styles.colHalf}>
                  <NumericInput
                    label="মোট ওজন (কেজি)"
                    required
                    value={totalKgText}
                    onChangeText={setTotalKgText}
                    unit="কেজি"
                  />
                </View>
              </View>

              <View style={styles.calcStrip}>
                <AppText variant="caption" weight="semibold" color={Colours.deepTeal}>
                  হিসাবকৃত গড় ওজন:{' '}
                  {previewAvgWeightG > 0
                    ? `≈ ${formatNum(locale, previewAvgWeightG)} গ্রাম / মাছ`
                    : 'সঠিক সংখ্যা ও ওজন লিখুন'}
                </AppText>
              </View>

              <Pressable
                onPress={() => setShowOptional((v) => !v)}
                style={styles.disclosureBtn}
                accessibilityRole="button"
              >
                <AppText variant="bodySm" weight="bold" color={Colours.deepTeal}>
                  {showOptional
                    ? 'ঐচ্ছিক তথ্য লুকান'
                    : 'আরও তথ্য যোগ করুন (ঐচ্ছিক)'}
                </AppText>
                <View style={showOptional ? { transform: [{ rotate: '180deg' }] } : undefined}>
                  <AppIcon
                    name="chevronDown"
                    size={IconSizes.md}
                    color={Colours.deepTeal}
                  />
                </View>
              </Pressable>

              {showOptional ? (
                <View style={styles.optionalSection}>
                  <DateInput
                    label="নমুনার তারিখ"
                    value={sampleDate}
                    onChange={setSampleDate}
                  />
                  <SelectInput
                    label="পরিমাপ পদ্ধতি"
                    value={methodBn}
                    options={SAMPLING_METHOD_OPTIONS}
                    onSelect={setMethodBn}
                  />
                  <AppInput
                    label="নোট / মন্তব্য"
                    value={notesBn}
                    onChangeText={setNotesBn}
                    placeholder="যেমন: মাছের আকৃতি সমান ও সুস্থ"
                  />
                </View>
              ) : null}

              <PrimaryButton
                title="নমুনা সংরক্ষণ করুন"
                leftIcon="check"
                loading={saving}
                onPress={() => {
                  void handleSave();
                }}
              />
            </AppCard>

            {/* Average Weight Trend Chart */}
            {chartData.bars.length > 0 ? (
              <AppChart
                title="গড় ওজন বৃদ্ধির প্রবণতা"
                period={`সর্বশেষ ${formatNum(locale, chartData.bars.length)}টি নমুনা`}
                unit="গ্রাম"
                legend={[{ label: 'গড় ওজন (গ্রাম)', color: Colours.deepTeal }]}
                bars={chartData.bars}
                tableRows={chartData.tableRows}
                insight="নিয়মিত ১৫ দিন পরপর নমুনা ওজন নিলে সঠিক খাদ্য হার ও আনুমানিক FCR জানা যায়।"
              />
            ) : null}

            {/* Growth History */}
            <AppHeading level="h3">
              বৃদ্ধির ইতিহাস ({formatNum(locale, growthSamples.length)})
            </AppHeading>
            {growthSamples.length === 0 ? (
              <EmptyState
                artwork="pond"
                title="এখনো কোনো নমুনা ওজন নেই"
                description="জাল টেনে কয়েকটি মাছের ওজন মেপে সংরক্ষণ করলে বায়োমাস হিসাব চালু হবে।"
              />
            ) : (
              growthSamples.map((gs) => (
                <AppCard key={gs.id}>
                  <View style={styles.histTop}>
                    <AppText variant="bodySm" weight="bold">
                      গড় {formatNum(locale, gs.avgWeightG)} গ্রাম
                      {gs.prevAvgWeightG
                        ? ` (পূর্বের চেয়ে ${
                            gs.avgWeightG >= gs.prevAvgWeightG ? '+' : ''
                          }${formatNum(
                            locale,
                            Math.round((gs.avgWeightG - gs.prevAvgWeightG) * 10) / 10
                          )} গ্রাম)`
                        : ''}
                    </AppText>
                    <StatusIndicator
                      mode="badge"
                      tone="positive"
                      label={`${formatNum(locale, gs.sampleCount)}টি নমুনা`}
                    />
                  </View>
                  <AppText variant="caption" color={Colours.textSecondary}>
                    {formatNum(locale, gs.sampleDate)} · মোট{' '}
                    {formatNum(locale, gs.totalSampleWeightKg)} কেজি ·{' '}
                    {gs.measurementMethodBn}
                  </AppText>
                  {gs.estimatedBiomassKg !== null ? (
                    <AppText variant="caption" weight="semibold" color={Colours.deepTeal}>
                      হিসাবকৃত বায়োমাস: ~{formatNum(locale, gs.estimatedBiomassKg)} কেজি
                    </AppText>
                  ) : null}
                </AppCard>
              ))
            )}
          </ScrollView>
        )}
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  topbarTitle: {
    flex: 1,
  },
  topbarSync: {
    alignSelf: 'center',
  },
  body: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  formCard: {
    gap: Spacing.md,
  },
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  colHalf: {
    flex: 1,
    minWidth: 0,
  },
  calcStrip: {
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.sm,
    padding: Spacing.sm,
  },
  disclosureBtn: {
    minHeight: 46,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colours.borderStrong,
    backgroundColor: Colours.softSurface,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionalSection: {
    gap: Spacing.md,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colours.border,
  },
  histTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
});
