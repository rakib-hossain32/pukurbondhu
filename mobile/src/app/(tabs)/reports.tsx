import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { listActiveFarms } from '@/repositories/farm-repository';
import { listCyclesByPond, listPondsByFarm } from '@/repositories/pond-repository';
import { getFarmFilteredFinancialReport } from '@/repositories/finance-repository';
import { listTasksByFarm } from '@/repositories/operations-repository';
import type { ReportPeriodKey } from '@/domain/finance';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppCard,
  AppChart,
  AppCurrency,
  AppHeading,
  AppModal,
  AppText,
  ContextLockBar,
  DateInput,
  FarmSelector,
  FilterChip,
  FilterChipRow,
  LoadingState,
  PrimaryButton,
  StatusIndicator,
  TertiaryButton,
  type AppChartBarDatum,
  type AppChartTableRow,
} from '@/components';

const PERIOD_CHIPS: { id: ReportPeriodKey; bn: string; en: string }[] = [
  { id: 'daily', bn: 'আজ', en: 'Today' },
  { id: 'weekly', bn: '৭ দিন', en: '7 Days' },
  { id: 'monthly', bn: 'মাসিক', en: 'Monthly' },
  { id: 'cycle', bn: 'চক্রভিত্তিক', en: 'By Cycle' },
  { id: 'custom', bn: 'কাস্টম তারিখ', en: 'Custom' },
];

export default function ReportsOrTasksTabRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { role, locale, profile, selectedFarmId, selectedPondId } = useAppContext();

  const [period, setPeriod] = useState<ReportPeriodKey>('cycle');
  const [filterPondId, setFilterPondId] = useState<string>('');
  const [filterCycleId, setFilterCycleId] = useState<string>('');
  const [customStart, setCustomStart] = useState<string>('2026-11-01');
  const [customEnd, setCustomEnd] = useState<string>('2026-12-17');
  const [exportOpen, setExportOpen] = useState<boolean>(false);

  const { data: farms = [] } = useQuery({
    queryKey: ['farms'],
    queryFn: () => listActiveFarms(db),
  });

  const { data: ponds = [] } = useQuery({
    queryKey: ['ponds', selectedFarmId, role],
    queryFn: () => listPondsByFarm(db, selectedFarmId, role, 'm-3'),
  });

  const { data: cyclesForFilterPond = [] } = useQuery({
    queryKey: ['cycles', filterPondId || selectedPondId],
    enabled: Boolean(filterPondId || selectedPondId),
    queryFn: () => listCyclesByPond(db, filterPondId || selectedPondId),
  });

  const { data: fieldTasks = [] } = useQuery({
    queryKey: ['tasks', selectedFarmId, role],
    enabled: !profile.canSeeFinance,
    queryFn: () => listTasksByFarm(db, selectedFarmId, role, profile.assignedPondIds),
  });

  const { data: report, isLoading: loadingReport } = useQuery({
    queryKey: [
      'financial-report',
      selectedFarmId,
      role,
      period,
      filterPondId,
      filterCycleId,
      customStart,
      customEnd,
    ],
    enabled: profile.canSeeFinance,
    queryFn: () =>
      getFarmFilteredFinancialReport(db, {
        farmId: selectedFarmId,
        role,
        period,
        pondId: filterPondId || null,
        cycleId: filterCycleId || null,
        startDate: customStart,
        endDate: customEnd,
        referenceDate: '2026-12-17',
      }),
  });

  const chartPayload = useMemo(() => {
    const series = report?.series ?? [];
    const bars: AppChartBarDatum[] = series.map((pt) => ({
      label: pt.labelBn,
      v1: Math.round((pt.revenue / 1000) * 10) / 10,
      v2: Math.round((pt.expenses / 1000) * 10) / 10,
    }));
    const tableRows: AppChartTableRow[] = series.map((pt) => ({
      label: pt.labelBn,
      c1: `৳${formatNum(locale, pt.revenue)}`,
      c2: `৳${formatNum(locale, pt.expenses)}`,
    }));
    return { bars, tableRows };
  }, [report, locale]);

  // STRICT SECURITY GUARD: Manager & Worker NEVER see Reports, Charts, Exports, or Profit/Loss!
  if (!profile.canSeeFinance) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <StatusBar style="dark" />
        <View style={styles.topbar}>
          <View style={styles.col}>
            <AppHeading level="h2">দৈনিক কাজ ও অগ্রগতি</AppHeading>
            <AppText variant="caption" color={Colours.textSecondary}>
              {profile.roleBn} কর্মক্ষেত্র
            </AppText>
          </View>
          <StatusIndicator
            mode="sync"
            onPress={() => router.push('/sync')}
            style={styles.topbarSync}
          />
        </View>
        <ScrollView contentContainerStyle={styles.scroll}>
          <ContextLockBar showCycle={false} />
          <AppCard>
            <AppHeading level="h3">
              আজকের নির্ধারিত কাজ ({formatNum(locale, fieldTasks.length)})
            </AppHeading>
            <AppText variant="bodySm" color={Colours.textSecondary}>
              নির্ধারিত পুকুরের দৈনিক খাদ্য, পানির পরীক্ষা এবং পর্যবেক্ষণ কাজ সম্পন্ন করুন।
            </AppText>
            <PrimaryButton
              title="কাজের তালিকা খুলুন"
              leftIcon="check"
              onPress={() => router.push('/team/tasks')}
            />
            <TertiaryButton
              appearance="soft"
              title="দ্রুত খাদ্য এন্ট্রি"
              leftIcon="feed"
              onPress={() => router.push('/operations/feeding')}
            />
            <TertiaryButton
              appearance="soft"
              title="কার্যক্রমের ইতিহাস"
              leftIcon="table"
              onPress={() => router.push('/activity')}
            />
          </AppCard>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const activeFarm = farms.find((f) => f.id === selectedFarmId) ?? farms[0];
  const selectedPondObj = ponds.find((p) => p.id === filterPondId);
  const summary = report?.summary;
  const revenue = summary?.totalRevenue ?? 0;
  const cashReceived = summary?.cashReceived ?? 0;
  const expenses = summary?.totalOperatingExpenses ?? 0;
  const profit = summary?.estimatedOperatingProfit ?? 0;
  const receivables = summary?.totalReceivable ?? 0;
  const feedCost = summary?.feedConsumedCost ?? 0;
  const feedKg = report?.feedConsumedKg ?? 0;
  const harvestKg = report?.harvestWeightKg ?? 0;

  const exportCsvText = [
    `PukurBondhu Financial Statement (Estimated - Non-Statutory)`,
    `Farm: ${activeFarm?.nameBn ?? selectedFarmId}`,
    `Scope: ${selectedPondObj ? selectedPondObj.nameBn : 'All Ponds'} | Period: ${period}`,
    `Booked Revenue (Net),BDT ${revenue}`,
    `Cash Received,BDT ${cashReceived}`,
    `Receivables Due,BDT ${receivables}`,
    `Operating Expenses (Feed Consumed + Non-Inventory Expenses),BDT ${expenses}`,
    `  Feed Consumed (${feedKg} kg),BDT ${feedCost}`,
    `  Direct Non-Feed Expenses,BDT ${summary?.nonFeedPurchaseExpenses ?? 0}`,
    `Harvest Volume (kg),${harvestKg}`,
    `Estimated Operating Profit/Loss,BDT ${profit}`,
  ].join('\n');

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="dark" />
      <View style={styles.topbar}>
        <View style={styles.col}>
          <AppHeading level="h2">
            {locale === 'en' ? 'Reports & Analytics' : 'রিপোর্ট ও বিশ্লেষণ'}
          </AppHeading>
        </View>
        <TertiaryButton
          appearance="soft"
          size="sm"
          leftIcon="exportDoc"
          title="এক্সপোর্ট"
          onPress={() => setExportOpen(true)}
        />
      </View>

      {loadingReport ? (
        <LoadingState message="আর্থিক রিপোর্ট ও বিশ্লেষণ তৈরি হচ্ছে..." />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.farmSyncRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <FarmSelector />
            </View>
            <StatusIndicator mode="sync" />
          </View>

          {/* Time Period Selector (Daily / Weekly / Monthly / Cycle / Custom) */}
          <FilterChipRow>
            {PERIOD_CHIPS.map((p) => (
              <FilterChip
                key={p.id}
                label={locale === 'en' ? p.en : p.bn}
                selected={period === p.id}
                onPress={() => setPeriod(p.id)}
              />
            ))}
          </FilterChipRow>

          {/* Custom Date Range Pickers */}
          {period === 'custom' ? (
            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <DateInput
                  label="শুরুর তারিখ"
                  value={customStart}
                  onChange={setCustomStart}
                />
              </View>
              <View style={styles.colHalf}>
                <DateInput
                  label="শেষ তারিখ"
                  value={customEnd}
                  onChange={setCustomEnd}
                />
              </View>
            </View>
          ) : null}

          {/* Pond-wise Filter */}
          <FilterChipRow>
            <FilterChip
              label="সকল পুকুর"
              selected={!filterPondId}
              onPress={() => {
                setFilterPondId('');
                setFilterCycleId('');
              }}
            />
            {ponds.map((p) => (
              <FilterChip
                key={p.id}
                label={p.nameBn.split(' ')[0] + ' ' + (p.nameBn.split(' ')[1] ?? '')}
                selected={filterPondId === p.id}
                onPress={() => {
                  setFilterPondId(p.id);
                  setFilterCycleId('');
                }}
              />
            ))}
          </FilterChipRow>

          {/* Cycle-wise Filter when Cycle mode or specific pond selected */}
          {(period === 'cycle' || Boolean(filterPondId)) && cyclesForFilterPond.length > 0 ? (
            <FilterChipRow>
              <FilterChip
                label="সব চক্র"
                selected={!filterCycleId}
                onPress={() => setFilterCycleId('')}
              />
              {cyclesForFilterPond.map((c) => (
                <FilterChip
                  key={c.id}
                  label={c.nameBn}
                  selected={filterCycleId === c.id}
                  onPress={() => setFilterCycleId(c.id)}
                />
              ))}
            </FilterChipRow>
          ) : null}

          {/* Scope & Sample Estimate Tag */}
          <View style={styles.scopeBar}>
            <AppText variant="caption" color={Colours.textSecondary} style={{ flex: 1 }}>
              আওতা: {activeFarm?.nameBn ?? 'খামার'} ·{' '}
              {selectedPondObj ? selectedPondObj.nameBn : 'সকল পুকুর'}
            </AppText>
            <StatusIndicator mode="badge" tone="neutral" label="পরিচালনা হিসাব" />
          </View>

          {/* 2x2 Real Financial & Production Metrics Grid */}
          <View style={styles.metricGrid}>
            <View style={styles.metricBox}>
              <AppText variant="micro" color={Colours.textSecondary}>
                মোট বিক্রি (আয়)
              </AppText>
              <AppCurrency amount={revenue} variant="h2" weight="bold" />
              <AppText variant="micro" color={Colours.textSecondary}>
                নগদ আদায়: ৳{formatNum(locale, cashReceived)}
              </AppText>
            </View>

            <View style={styles.metricBox}>
              <AppText variant="micro" color={Colours.textSecondary}>
                মোট পরিচালন খরচ
              </AppText>
              <AppCurrency amount={expenses} variant="h2" weight="bold" />
              <AppText variant="micro" color={Colours.textSecondary}>
                খাদ্য ({formatNum(locale, feedKg)} কেজি) ও অন্যান্য
              </AppText>
            </View>

            <View
              style={[
                styles.metricBox,
                profit >= 0 ? styles.profitHighlight : styles.lossHighlight,
              ]}
            >
              <AppText variant="micro" color={Colours.textSecondary}>
                আনুমানিক পরিচালন মুনাফা
              </AppText>
              <AppCurrency
                amount={profit}
                variant="h2"
                weight="bold"
                tone={profit >= 0 ? 'profit' : 'loss'}
              />
              <AppText variant="micro" color={Colours.textSecondary}>
                পরিচালন হিসাব (সংবিধিবদ্ধ নয়)
              </AppText>
            </View>

            <Pressable
              onPress={() => router.push('/finance/payments')}
              style={styles.metricBox}
              accessibilityRole="button"
            >
              <AppText variant="micro" color={Colours.textSecondary}>
                ক্রেতাদের কাছে বকেয়া
              </AppText>
              <AppCurrency amount={receivables} variant="h2" weight="bold" tone="warning" />
              <AppText variant="micro" color={Colours.deepTeal}>
                মোট আহরণ: {formatNum(locale, harvestKg)} কেজি →
              </AppText>
            </Pressable>
          </View>

          {/* Monthly / Period Income vs Expense Chart + Table Switch */}
          {chartPayload.bars.length > 0 ? (
            <AppChart
              title="আয় বনাম খরচ তুলনা"
              period={PERIOD_CHIPS.find((p) => p.id === period)?.bn ?? ''}
              unit="হাজার টাকা (৳K)"
              legend={[
                { label: 'বিক্রি (আয়)', color: Colours.deepTeal },
                { label: 'পরিচালন খরচ', color: Colours.warmAccent },
              ]}
              bars={chartPayload.bars}
              tableRows={chartPayload.tableRows}
              insight={
                profit >= 0
                  ? `নির্বাচিত সময়ে মোট আয় ৳${formatNum(
                      locale,
                      revenue
                    )}, পরিচালন খরচ ৳${formatNum(locale, expenses)} এবং নিট উদ্বৃত্ত +৳${formatNum(
                      locale,
                      profit
                    )}।`
                  : `নির্বাচিত সময়ে পরিচালন ব্যয় আয়ের তুলনায় ৳${formatNum(
                      locale,
                      Math.abs(profit)
                    )} বেশি।`
              }
            />
          ) : (
            <AppAlert
              variant="info"
              title="নির্বাচিত সময়সীমায় লেনদেন নেই"
              body="অন্য সময়সীমা (যেমন: চক্রভিত্তিক) নির্বাচন করলে আয় ও ব্যয়ের তুলনামূলক গ্রাফ দেখা যাবে।"
            />
          )}

          {/* Category Breakdown Table Card */}
          <AppCard variant="soft">
            <AppHeading level="h3">হিসাবের স্বচ্ছ বিভাজন</AppHeading>
            <View style={styles.splitRow}>
              <AppText variant="bodySm" color={Colours.textSecondary}>
                ব্যবহৃত খাদ্যের মূল্য ({formatNum(locale, feedKg)} কেজি)
              </AppText>
              <AppCurrency amount={feedCost} variant="bodySm" weight="bold" />
            </View>
            <View style={styles.splitRow}>
              <AppText variant="bodySm" color={Colours.textSecondary}>
                প্রত্যক্ষ পোনা, শ্রম, ওষুধ ও বিদ্যুৎ খরচ
              </AppText>
              <AppCurrency
                amount={summary?.nonFeedPurchaseExpenses ?? 0}
                variant="bodySm"
                weight="bold"
              />
            </View>
            <View style={styles.splitRow}>
              <AppText variant="bodySm" color={Colours.textSecondary}>
                মোট আহরিত মাছের ওজন
              </AppText>
              <AppText variant="bodySm" weight="bold">
                {formatNum(locale, harvestKg)} কেজি
              </AppText>
            </View>
          </AppCard>

          <AppAlert
            variant="info"
            icon="shield"
            title="হিসাবের নীতি (সংস্করণ ১.০)"
            body="ফিড ব্যাগ ক্রয় ও ব্যবহৃত ফিড দুইবার গণনা করা হয়নি; মোট বিক্রি, হাতে নগদ আদায় ও বকেয়া পাওনা আলাদাভাবে প্রদর্শিত।"
          />
        </ScrollView>
      )}

      {/* CSV Summary Export Preview Modal */}
      <AppModal
        visible={exportOpen}
        onClose={() => setExportOpen(false)}
        title="রিপোর্ট এক্সপোর্ট সারাংশ (CSV)"
        subtitle="পরিচালন হিসাব (সংবিধিবদ্ধ অডিট স্টেটমেন্ট নয়)"
        footer={
          <PrimaryButton title="ঠিক আছে" onPress={() => setExportOpen(false)} />
        }
      >
        <View style={styles.exportBox}>
          <AppText variant="caption" latinOnly color={Colours.forestText}>
            {exportCsvText}
          </AppText>
        </View>
      </AppModal>
    </SafeAreaView>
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
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  col: {
    flex: 1,
    minWidth: 0,
  },
  topbarSync: {
    alignSelf: 'center',
  },
  scroll: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: 120,
  },
  farmSyncRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  colHalf: {
    flex: 1,
    minWidth: 0,
  },
  scopeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  metricBox: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    gap: 2,
  },
  profitHighlight: {
    backgroundColor: Colours.paleGreen,
    borderColor: '#C5E1D6',
  },
  lossHighlight: {
    backgroundColor: '#FDF3F2',
    borderColor: '#EBC3BF',
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  exportBox: {
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colours.border,
    padding: Spacing.md,
  },
});
