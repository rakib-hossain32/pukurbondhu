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
import {
  listPondEntriesWithContext,
  type PondRuntimeListItem,
} from '@/repositories/pond-repository';
import { convertArea } from '@/domain/area';
import {
  getFarmScopedPondEntries,
  getPondFilterCounts,
  getVisiblePondEntries,
  type PondFilterKey,
} from '@/domain/ponds';
import { formatNum } from '@/utils/formatters';
import {
  AppCard,
  AppHeading,
  AppText,
  ContextLockBar,
  EmptyState,
  ErrorState,
  FarmSelector,
  FilterChip,
  FilterChipRow,
  LoadingState,
  PrimaryButton,
  SearchField,
  StatusIndicator,
  TertiaryButton,
} from '@/components';

export default function PondsTabRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { role, locale, profile, selectedFarmId, selectPond } = useAppContext();

  const [activeFilter, setActiveFilter] = useState<PondFilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: farms = [] } = useQuery({
    queryKey: ['farms'],
    queryFn: () => listActiveFarms(db),
  });

  const {
    data: rawEntries = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['pond-entries', selectedFarmId, role],
    enabled: role !== 'accountant',
    queryFn: () => listPondEntriesWithContext(db, selectedFarmId, role, 'm-3'),
  });

  const activeFarm = farms.find((f) => f.id === selectedFarmId) ?? farms[0];

  const scopedEntries = useMemo(
    () =>
      getFarmScopedPondEntries({
        entries: rawEntries,
        farmId: selectedFarmId,
        role,
      }) as PondRuntimeListItem[],
    [rawEntries, selectedFarmId, role]
  );

  const counts = useMemo(
    () => getPondFilterCounts(scopedEntries),
    [scopedEntries]
  );

  const visibleEntries = useMemo(
    () =>
      getVisiblePondEntries({
        scopedEntries,
        filter: activeFilter,
        searchQuery,
      }) as PondRuntimeListItem[],
    [scopedEntries, activeFilter, searchQuery]
  );

  // Accountant second tab maps to Finance Ledger (খাতা) per ROUTE_MAP.md
  if (role === 'accountant') {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <StatusBar style="dark" />
        <View style={styles.topbar}>
          <View style={styles.col}>
            <AppHeading level="h2">আর্থিক খাতা (খরচ ও পরিশোধ)</AppHeading>
            <AppText variant="caption" color={Colours.textSecondary}>
              হিসাবরক্ষক লেনদেন কেন্দ্র
            </AppText>
          </View>
          <StatusIndicator mode="sync" />
        </View>
        <ScrollView contentContainerStyle={styles.scroll}>
          <ContextLockBar showPond={false} showCycle={false} />
          <AppCard>
            <AppHeading level="h3">হিসাব ও লেনদেন রুট</AppHeading>
            <PrimaryButton
              title="নতুন খরচ লিখুন"
              leftIcon="wallet"
              onPress={() => router.push('/finance/expenses')}
            />
            <TertiaryButton
              appearance="soft"
              title="মাছ বিক্রয় ও আহরণ"
              leftIcon="scale"
              onPress={() => router.push('/finance/harvest')}
            />
            <TertiaryButton
              appearance="soft"
              title="পেমেন্ট ও বকেয়া তালিকা"
              leftIcon="check"
              onPress={() => router.push('/finance/payments')}
            />
          </AppCard>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="dark" />
      <View style={styles.topbar}>
        <View style={styles.col}>
          <AppHeading level="h2">
            {role === 'worker'
              ? locale === 'en'
                ? 'Assigned Ponds'
                : 'আমার নির্ধারিত পুকুর'
              : locale === 'en'
              ? 'Ponds List'
              : 'পুকুর তালিকা'}
          </AppHeading>
          <AppText variant="caption" color={Colours.textSecondary} numberOfLines={1}>
            {activeFarm
              ? locale === 'en'
                ? activeFarm.nameEn
                : activeFarm.nameBn
              : 'রহমান ফিশ ফার্ম'}{' '}
            · {formatNum(locale, counts.all)}{' '}
            {locale === 'en' ? 'ponds' : 'টি পুকুর'}
          </AppText>
        </View>
        <View style={styles.topbarRight}>
          {profile.canCreatePond ? (
            <TertiaryButton
              appearance="soft"
              size="sm"
              title={locale === 'en' ? '+ Add Pond' : '+ নতুন পুকুর'}
              onPress={() => router.push('/ponds/form')}
            />
          ) : (
            <StatusIndicator mode="badge" tone="neutral" label="নির্ধারিত" />
          )}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.farmSyncRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            {farms.length > 1 && role !== 'worker' ? <FarmSelector /> : null}
          </View>
          <StatusIndicator mode="sync" />
        </View>

        {/* Search Field supporting Bengali & English names / species */}
        <SearchField
          testID="pond-search-input"
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder={
            locale === 'en'
              ? 'Search pond or fish species...'
              : 'পুকুর বা মাছের প্রজাতি খুঁজুন...'
          }
        />

        {/* Scrollable Filter Chips with Dynamic Counts Derived from Real Source Data */}
        <FilterChipRow>
          <FilterChip
            label={`${locale === 'en' ? 'All' : 'সকল'} (${formatNum(locale, counts.all)})`}
            selected={activeFilter === 'all'}
            onPress={() => setActiveFilter('all')}
          />
          <FilterChip
            label={`${locale === 'en' ? 'Active' : 'সক্রিয় চাষ'} (${formatNum(locale, counts.active)})`}
            selected={activeFilter === 'active'}
            onPress={() => setActiveFilter('active')}
          />
          <FilterChip
            label={`${locale === 'en' ? 'Alert' : 'সতর্কতা'} (${formatNum(locale, counts.alert)})`}
            selected={activeFilter === 'alert'}
            onPress={() => setActiveFilter('alert')}
          />
          <FilterChip
            label={`${locale === 'en' ? 'Preparing' : 'প্রস্তুতি'} (${formatNum(locale, counts.idle)})`}
            selected={activeFilter === 'idle'}
            onPress={() => setActiveFilter('idle')}
          />
        </FilterChipRow>

        {isLoading ? (
          <LoadingState message="পুকুরের তালিকা লোড হচ্ছে..." />
        ) : isError ? (
          <ErrorState
            title="পুকুরের তথ্য লোড করা যায়নি"
            message="লোকাল ডাটাবেস থেকে তথ্য পেতে সমস্যা হয়েছে।"
            onRetry={() => {
              void refetch();
            }}
          />
        ) : visibleEntries.length === 0 ? (
          <EmptyState
            artwork="pond"
            title={
              counts.all === 0
                ? locale === 'en'
                  ? 'No ponds in this farm yet'
                  : 'এই খামারে এখনো কোনো পুকুর নেই'
                : locale === 'en'
                ? 'No matching ponds found'
                : 'ফিল্টার অনুযায়ী কোনো পুকুর পাওয়া যায়নি'
            }
            description={
              counts.all === 0
                ? locale === 'en'
                  ? 'Add your first pond to begin stocking and daily feeding logs.'
                  : 'পোনা মজুদ এবং দৈনিক খাদ্য হিসাব শুরু করতে আপনার প্রথম পুকুর যোগ করুন।'
                : locale === 'en'
                ? 'Clear your search query or select All ponds filter.'
                : 'খোঁজার শব্দ পরিবর্তন করুন বা সকল পুকুর ফিল্টারে ফিরে যান।'
            }
            actionLabel={
              counts.all === 0 && profile.canCreatePond
                ? locale === 'en'
                  ? '+ Add New Pond'
                  : '+ নতুন পুকুর যোগ করুন'
                : locale === 'en'
                ? 'Reset Filters'
                : 'ফিল্টার রিসেট করুন'
            }
            onAction={() => {
              if (counts.all === 0 && profile.canCreatePond) {
                router.push('/ponds/form');
              } else {
                setActiveFilter('all');
                setSearchQuery('');
              }
            }}
          />
        ) : (
          <View style={styles.list}>
            {visibleEntries.map((entry) => {
              const p = entry.pond;
              const bigha = convertArea(p.areaDecimal, 'decimal', 'bigha', 33);
              const isAlert =
                entry.latestWater &&
                (entry.latestWater.flagStatus === 'warning' ||
                  entry.latestWater.flagStatus === 'critical' ||
                  (entry.latestWater.dissolvedOxygenMgL !== null &&
                    entry.latestWater.dissolvedOxygenMgL < 4.5));
              const isIdle = !entry.activeCycle;

              const badgeTone = isAlert ? 'warning' : isIdle ? 'neutral' : 'positive';
              const badgeLabel = isAlert
                ? locale === 'en'
                  ? 'Water Review'
                  : 'পানি পর্যালোচনা'
                : isIdle
                ? locale === 'en'
                  ? 'No Cycle'
                  : 'চাষ চক্র নেই'
                : locale === 'en'
                ? 'Active'
                : 'সক্রিয় চাষ';

              return (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    void selectPond(p.id);
                    router.push(`/ponds/${p.id}`);
                  }}
                  style={({ pressed }) => [
                    styles.pondCard,
                    isAlert && styles.pondCardAlert,
                    pressed && styles.cardPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={locale === 'en' ? p.nameEn : p.nameBn}
                >
                  <View style={styles.cardTopRow}>
                    <View style={styles.cardTitleWrap}>
                      <AppText variant="h3" weight="bold" numberOfLines={1}>
                        {locale === 'en' ? p.nameEn : p.nameBn}
                      </AppText>
                      <AppText variant="caption" color={Colours.textSecondary} numberOfLines={1}>
                        {formatNum(locale, p.areaDecimal)}{' '}
                        {locale === 'en' ? 'dec' : 'শতাংশ'} ({formatNum(locale, bigha)}{' '}
                        {locale === 'en' ? 'bigha' : 'বিঘা'}) ·{' '}
                        {entry.activeCycle
                          ? locale === 'en'
                            ? entry.activeCycle.speciesEn || entry.activeCycle.speciesBn
                            : entry.activeCycle.speciesBn
                          : locale === 'en'
                          ? 'Preparing stage'
                          : 'প্রস্তুতি পর্যায়'}
                      </AppText>
                    </View>
                    <StatusIndicator mode="badge" tone={badgeTone} label={badgeLabel} />
                  </View>

                  <View style={styles.divider} />

                  <View style={styles.cardBottomRow}>
                    <View style={styles.bottomLeft}>
                      <AppText variant="caption" color={Colours.textSecondary} numberOfLines={1}>
                        {entry.activeCycle
                          ? entry.activeCycle.nameBn
                          : locale === 'en'
                          ? 'Start a new culture cycle'
                          : 'নতুন চাষ চক্র শুরু করুন'}
                      </AppText>
                      <AppText variant="caption" color={Colours.textMuted} numberOfLines={1}>
                        {entry.latestActivityBn}
                      </AppText>
                    </View>
                    <AppText variant="bodySm" weight="bold" color={Colours.deepTeal}>
                      {entry.todayFeedKg > 0
                        ? locale === 'en'
                          ? `Today: ${entry.todayFeedKg} kg`
                          : `আজ: ${formatNum(locale, entry.todayFeedKg)} কেজি`
                        : locale === 'en'
                        ? 'Details →'
                        : 'বিস্তারিত'}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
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
    gap: Spacing.xs,
  },
  col: {
    flex: 1,
    minWidth: 0,
  },
  topbarRight: {
    flexShrink: 0,
  },
  farmSyncRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  scroll: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: 120,
  },
  list: {
    gap: Spacing.sm,
  },
  pondCard: {
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.xl,
    borderCurve: 'continuous',
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  pondCardAlert: {
    borderColor: Colours.warmAccent,
    backgroundColor: '#FFFDF8',
  },
  cardPressed: {
    backgroundColor: Colours.softSurface,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  cardTitleWrap: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  divider: {
    height: 1,
    backgroundColor: Colours.border,
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  bottomLeft: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
});
