import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { listFarmActivityHistory } from '@/repositories/operations-repository';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppIcon,
  AppText,
  EmptyState,
  FarmSelector,
  FilterChip,
  FilterChipRow,
  IconButton,
  LoadingState,
  PermissionGate,
  StatusIndicator,
} from '@/components';

type ActivityFilter = 'all' | 'ops' | 'health' | 'finance';

export default function ActivityHistoryRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { role, locale, profile, selectedFarmId } = useAppContext();

  const [filter, setFilter] = useState<ActivityFilter>('all');

  const { data: activities = [], isLoading } = useQuery({
    queryKey: ['activity-history', selectedFarmId, role],
    queryFn: () => listFarmActivityHistory(db, selectedFarmId, role, profile.assignedPondIds),
  });

  const filtered = useMemo(() => {
    if (filter === 'ops') {
      return activities.filter((a) => a.category === 'feeding' || a.category === 'water');
    }
    if (filter === 'health') {
      return activities.filter((a) => a.category === 'health');
    }
    if (filter === 'finance') {
      return activities.filter(
        (a) => a.category === 'finance' || a.category === 'harvest' || a.category === 'audit'
      );
    }
    return activities;
  }, [activities, filter]);

  return (
    <PermissionGate routeKey="activity">
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <View style={styles.topbar}>
          <IconButton
            icon="chevronLeft"
            variant="ghost"
            accessibilityLabel={locale === 'en' ? 'Back' : 'পিছনে যান'}
            onPress={() => router.back()}
          />
          <AppHeading level="h2" numberOfLines={1} style={styles.topbarTitle}>
            {locale === 'en' ? 'Activity History' : 'কার্যক্রমের ইতিহাস'}
          </AppHeading>
          <StatusIndicator mode="sync" onPress={() => router.push('/sync')} />
        </View>

        {isLoading ? (
          <LoadingState message="কার্যক্রমের ইতিহাস লোড হচ্ছে..." />
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            <FarmSelector />

            {!profile.canSeeFinance ? (
              <AppAlert
                variant="info"
                icon="shield"
                title="মাঠ পর্যায়ের কার্যক্রম"
                body={
                  role === 'worker'
                    ? 'আপনার নির্ধারিত পুকুরগুলোর খাদ্য, পানি পরীক্ষা এবং মাছের স্বাস্থ্য লগ এখানে প্রদর্শিত হচ্ছে।'
                    : 'খামারের দৈনিক কার্যক্রম প্রদর্শিত হচ্ছে। আর্থিক অঙ্ক শুধুমাত্র মালিক ও হিসাবরক্ষকের জন্য।'
                }
              />
            ) : null}

            <FilterChipRow>
              <FilterChip
                label={`সকল (${formatNum(locale, activities.length)})`}
                selected={filter === 'all'}
                onPress={() => setFilter('all')}
              />
              <FilterChip
                label="খাদ্য ও পানি"
                selected={filter === 'ops'}
                onPress={() => setFilter('ops')}
              />
              <FilterChip
                label="স্বাস্থ্য ও মৃত্যুহার"
                selected={filter === 'health'}
                onPress={() => setFilter('health')}
              />
              {profile.canSeeFinance ? (
                <FilterChip
                  label="আর্থিক ও অডিট"
                  selected={filter === 'finance'}
                  onPress={() => setFilter('finance')}
                />
              ) : null}
            </FilterChipRow>

            {filtered.length === 0 ? (
              <EmptyState
                artwork="ledger"
                title="কোনো কার্যক্রমের রেকর্ড নেই"
                description="এই খামারে নতুন খাদ্য, পানি পরীক্ষা বা লেনদেন সংরক্ষণ করলে এখানে দেখা যাবে।"
              />
            ) : (
              <AppCard style={styles.listCard}>
                {filtered.map((item, idx) => (
                  <View
                    key={item.id}
                    style={[styles.row, idx === filtered.length - 1 && styles.rowLast]}
                  >
                    <View style={styles.left}>
                      <View style={styles.iconBox}>
                        <AppIcon name={item.icon} size={18} color={Colours.deepTeal} />
                      </View>
                      <View style={styles.textCol}>
                        <AppText variant="bodySm" weight="bold">
                          {item.titleBn}
                        </AppText>
                        <AppText variant="caption" color={Colours.textSecondary}>
                          {item.metaBn}
                        </AppText>
                      </View>
                    </View>
                    <StatusIndicator mode="badge" tone={item.tone} label={item.badgeBn} />
                  </View>
                ))}
              </AppCard>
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
    minWidth: 0,
  },
  body: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  listCard: {
    paddingVertical: Spacing.sm,
    gap: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  left: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: Radii.md,
    backgroundColor: Colours.softSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});
