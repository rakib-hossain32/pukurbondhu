import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import {
  computeSyncStatusSnapshot,
  getSyncMetadata,
  listAllOutboxOperations,
  resolveSyncConflict,
} from '@/sync/outbox-engine';
import {
  getExternalIntegrationStatuses,
  resetLocalDemoDatabase,
} from '@/services/integrations';
import { formatNum } from '@/utils/formatters';
import type { SyncOutboxRow, SyncState } from '@/types/domain';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppLabel,
  AppModal,
  AppText,
  FilterChip,
  IconButton,
  PermissionGate,
  PrimaryButton,
  SecondaryButton,
  StatusIndicator,
} from '@/components';

const ALL_SYNC_STATES: {
  key: SyncState;
  bn: string;
  en: string;
  descBn: string;
  descEn: string;
}[] = [
  {
    key: 'synced',
    bn: 'সিঙ্ক সম্পন্ন',
    en: 'Synced',
    descBn: 'লোকাল SQLite এবং সার্ভারের সাথে সকল তথ্য হালনাগাদ অবস্থার প্রিভিউ।',
    descEn: 'All records reconciled between device and server.',
  },
  {
    key: 'local',
    bn: 'লোকালি সংরক্ষিত',
    en: 'Saved locally',
    descBn: 'তথ্য নিরাপদে ফোনে সংরক্ষিত আছে (অফলাইন বা লোকাল মোড সক্রিয়)।',
    descEn: 'Records safely persisted locally in SQLite without remote upload.',
  },
  {
    key: 'pending',
    bn: 'সিঙ্কের অপেক্ষায়',
    en: 'Waiting to sync',
    descBn: 'পরিবর্তনগুলো আউটবক্সে অপেক্ষমাণ আছে; সার্ভার সংযুক্ত হলে আপলোড হবে।',
    descEn: 'Changes queued in outbox awaiting server sync transport.',
  },
  {
    key: 'syncing',
    bn: 'সিঙ্ক হচ্ছে...',
    en: 'Syncing...',
    descBn: 'সারিবদ্ধ রেকর্ডগুলো সার্ভারে পাঠানোর প্রক্রিয়া চালু অবস্থার প্রিভিউ।',
    descEn: 'Uploading queued local records in chronological dependency order.',
  },
  {
    key: 'offline',
    bn: 'অফলাইন',
    en: 'Offline',
    descBn: 'ইন্টারনেট বা সার্ভার সংযোগ নেই। সমস্ত এন্ট্রি ফোনে নিরাপদে জমা হচ্ছে।',
    descEn: 'Device offline; entries saved safely inside local SQLite database.',
  },
  {
    key: 'failed',
    bn: 'সিঙ্ক ব্যর্থ',
    en: 'Sync failed',
    descBn: 'সার্ভার ত্রুটির কারণে কিছু এন্ট্রি পুনরায় চেষ্টার অপেক্ষায় আছে।',
    descEn: 'Some operations encountered errors and await exponential backoff retry.',
  },
  {
    key: 'conflict',
    bn: 'কনফ্লিক্ট পর্যালোচনা',
    en: 'Conflict review',
    descBn: 'একই রেকর্ডে দুটি ভিন্ন ডিভাইস থেকে পরিবর্তন পাওয়া গেছে — যাচাই করুন।',
    descEn: 'Concurrent edit conflict detected between local device and remote state.',
  },
];

export default function SyncCenterRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { role, locale, profile, selectedFarmId, syncState, setSyncState } = useAppContext();

  const [notice, setNotice] = useState('');
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [previewConflictResolved, setPreviewConflictResolved] = useState(false);

  const { data: snapshot } = useQuery({
    queryKey: ['sync-snapshot', syncState],
    queryFn: () => computeSyncStatusSnapshot(db, { isOnline: syncState !== 'offline' }),
  });

  const { data: syncMeta } = useQuery({
    queryKey: ['sync-meta'],
    queryFn: () => getSyncMetadata(db),
  });

  const { data: outbox = [] } = useQuery({
    queryKey: ['sync-outbox', syncState],
    queryFn: () => listAllOutboxOperations(db),
  });

  const syncGateway = useMemo(
    () => getExternalIntegrationStatuses().find((g) => g.key === 'cloud_sync'),
    []
  );

  const conflictRows = useMemo(
    () => outbox.filter((o) => o.status === 'CONFLICT'),
    [outbox]
  );

  const currentMeta = ALL_SYNC_STATES.find((s) => s.key === syncState) ?? ALL_SYNC_STATES[1];

  const handleAttemptSync = async () => {
    if (!syncGateway?.connected) {
      const nextFallback: SyncState =
        (snapshot?.conflictCount ?? 0) > 0
          ? 'conflict'
          : (snapshot?.pendingCount ?? 0) > 0
          ? 'pending'
          : 'local';
      setSyncState(nextFallback);
      setNotice(
        syncGateway?.blockerBn ??
          'ক্লাউড সিঙ্ক এন্ডপয়েন্ট সংযুক্ত নয়। আপনার সমস্ত পরিবর্তন নিরাপদে লোকাল SQLite আউটবক্সে জমা আছে।'
      );
      return;
    }
    setSyncState('syncing');
    setNotice('সিঙ্ক শুরু হয়েছে...');
  };

  const handleResolveRealConflict = async (
    row: SyncOutboxRow,
    strategy: 'KEEP_LOCAL' | 'ACCEPT_SERVER'
  ) => {
    await resolveSyncConflict(db, {
      operationId: row.id,
      farmId: selectedFarmId,
      strategy,
      actorId: `role-${profile.id}`,
      actorNameBn: profile.nameBn,
      reasonBn:
        strategy === 'KEEP_LOCAL'
          ? 'সিঙ্ক কেন্দ্র থেকে ডিভাইসের রেকর্ড রাখা হয়েছে'
          : 'সার্ভারের রেকর্ড গ্রহণ করা হয়েছে',
    });
    await queryClient.invalidateQueries({ queryKey: ['sync-outbox'] });
    await queryClient.invalidateQueries({ queryKey: ['sync-snapshot'] });
    await queryClient.invalidateQueries({ queryKey: ['activity-history'] });
    setSyncState('pending');
    setNotice('কনফ্লিক্ট সমাধান অডিট ট্রেইলসহ সংরক্ষিত হয়েছে।');
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await resetLocalDemoDatabase(db);
      await queryClient.invalidateQueries();
      setSyncState('local');
      setNotice('নমুনা তথ্য ও লোকাল ডেটাবেস পুনরায় প্রাথমিক অবস্থায় সেট করা হয়েছে।');
      setResetModalOpen(false);
    } finally {
      setResetting(false);
    }
  };

  const showConflictSection =
    (syncState === 'conflict' && !previewConflictResolved) || conflictRows.length > 0;

  return (
    <PermissionGate routeKey="sync">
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
            {locale === 'en' ? 'Sync & Offline Center' : 'সিঙ্ক ও অফলাইন কেন্দ্র'}
          </AppHeading>
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          {/* Honest Integration Status Notice */}
          {syncGateway && !syncGateway.connected ? (
            <AppAlert
              variant="info"
              icon="shield"
              title="ক্লাউড সার্ভার সংযুক্ত নয় (অফলাইন-ফার্স্ট)"
              body={`${syncGateway.blockerBn} ${syncGateway.localFallbackBn}`}
            />
          ) : null}

          {notice ? <AppAlert variant="info" title="সিঙ্ক তথ্য" body={notice} /> : null}

          {/* Current Sync Status Summary */}
          <AppCard style={styles.card}>
            <View style={styles.cardTop}>
              <AppHeading level="h3">বর্তমান সিঙ্ক অবস্থা</AppHeading>
              <StatusIndicator mode="sync" syncState={syncState} />
            </View>
            <AppText variant="bodySm" color={Colours.textSecondary}>
              {locale === 'en' ? currentMeta.descEn : currentMeta.descBn}
            </AppText>

            <View style={styles.statsStrip}>
              <View style={styles.statBox}>
                <AppText variant="micro" color={Colours.textSecondary}>অপেক্ষমাণ</AppText>
                <AppText variant="bodySm" weight="bold">
                  {formatNum(locale, snapshot?.pendingCount ?? outbox.length)}টি
                </AppText>
              </View>
              <View style={styles.statBox}>
                <AppText variant="micro" color={Colours.textSecondary}>ব্যর্থ</AppText>
                <AppText variant="bodySm" weight="bold" color={Colours.error}>
                  {formatNum(locale, snapshot?.failedCount ?? 0)}টি
                </AppText>
              </View>
              <View style={styles.statBox}>
                <AppText variant="micro" color={Colours.textSecondary}>কনফ্লিক্ট</AppText>
                <AppText variant="bodySm" weight="bold" color="#9B6A12">
                  {formatNum(locale, snapshot?.conflictCount ?? 0)}টি
                </AppText>
              </View>
            </View>

            <AppText variant="micro" latinOnly color={Colours.textMuted}>
              Device ID: {syncMeta?.deviceId ?? 'device-local-1'} · Last Sync:{' '}
              {syncMeta?.lastSyncedAt ?? 'Not yet synced remotely'}
            </AppText>

            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <PrimaryButton
                  size="sm"
                  fullWidth
                  leftIcon="sync"
                  title="এখনই সিঙ্ক চেষ্টা"
                  onPress={() => {
                    void handleAttemptSync();
                  }}
                />
              </View>
              <View style={styles.colHalf}>
                <SecondaryButton
                  size="sm"
                  fullWidth
                  leftIcon="cloudOff"
                  title="অফলাইন পরীক্ষা"
                  onPress={() => {
                    setSyncState('offline');
                    setNotice('অফলাইন অবস্থা পরীক্ষা চালু হয়েছে — সমস্ত এন্ট্রি ফোনেই জমা হবে।');
                  }}
                />
              </View>
            </View>
          </AppCard>

          {/* Conflict Review Panel (Real SQLite conflict OR preview simulation) */}
          {showConflictSection ? (
            <AppCard style={styles.conflictCard}>
              <AppText variant="bodySm" weight="bold" color={Colours.error}>
                কনফ্লিক্ট সমাধান প্রয়োজন
              </AppText>
              {conflictRows.length > 0 ? (
                conflictRows.map((c) => (
                  <View key={c.id} style={styles.conflictItem}>
                    <AppText variant="caption" weight="bold">
                      {c.entityType} · {c.entityId}
                    </AppText>
                    <AppText variant="caption" color={Colours.textSecondary}>
                      {c.lastError || 'সার্ভার ও লোকাল তথ্যের মধ্যে পার্থক্য পাওয়া গেছে।'}
                    </AppText>
                    <View style={styles.twoCol}>
                      <View style={styles.colHalf}>
                        <PrimaryButton
                          size="sm"
                          fullWidth
                          title="লোকাল রাখুন"
                          onPress={() => {
                            void handleResolveRealConflict(c, 'KEEP_LOCAL');
                          }}
                        />
                      </View>
                      <View style={styles.colHalf}>
                        <SecondaryButton
                          size="sm"
                          fullWidth
                          title="সার্ভার গ্রহণ"
                          onPress={() => {
                            void handleResolveRealConflict(c, 'ACCEPT_SERVER');
                          }}
                        />
                      </View>
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.conflictItem}>
                  <AppText variant="caption" weight="bold">
                    পুকুর ০১ খাদ্য (কনফ্লিক্ট প্রিভিউ)
                  </AppText>
                  <AppText variant="caption" color={Colours.textSecondary}>
                    আপনার ফোন: ২০ কেজি (১০:৩০) · ম্যানেজার: ২২ কেজি (১০:৩২)। কোনটি সঠিক?
                  </AppText>
                  <View style={styles.twoCol}>
                    <View style={styles.colHalf}>
                      <PrimaryButton
                        size="sm"
                        fullWidth
                        title="২০ কেজি রাখুন"
                        onPress={() => {
                          setPreviewConflictResolved(true);
                          setSyncState('local');
                          setNotice('লোকাল ২০ কেজি রেকর্ড নির্বাচন করা হয়েছে (প্রিভিউ সম্পন্ন)।');
                        }}
                      />
                    </View>
                    <View style={styles.colHalf}>
                      <SecondaryButton
                        size="sm"
                        fullWidth
                        title="২২ কেজি রাখুন"
                        onPress={() => {
                          setPreviewConflictResolved(true);
                          setSyncState('local');
                          setNotice('ম্যানেজারের ২২ কেজি রেকর্ড গ্রহণ করা হয়েছে (প্রিভিউ সম্পন্ন)।');
                        }}
                      />
                    </View>
                  </View>
                </View>
              )}
            </AppCard>
          ) : null}

          {/* Inspect All 7 Sync States */}
          <AppHeading level="h3">সব ৭টি সিঙ্ক অবস্থার প্রিভিউ</AppHeading>
          <AppCard>
            <View style={styles.stateWrap}>
              {ALL_SYNC_STATES.map((s) => (
                <FilterChip
                  key={s.key}
                  label={
                    s.key === 'pending' && outbox.length > 0
                      ? `${s.bn} (${formatNum(locale, outbox.length)})`
                      : locale === 'en'
                      ? s.en
                      : s.bn
                  }
                  selected={syncState === s.key}
                  onPress={() => {
                    if (s.key === 'conflict') setPreviewConflictResolved(false);
                    setSyncState(s.key);
                  }}
                />
              ))}
            </View>
          </AppCard>

          {/* Pending Local Outbox Queue */}
          <AppCard variant="soft">
            <AppLabel compact>
              স্থানীয় আউটবক্স কিউ ({formatNum(locale, outbox.length)})
            </AppLabel>
            {outbox.length === 0 ? (
              <AppText variant="caption" color={Colours.textSecondary}>
                বর্তমানে আউটবক্সে কোনো অপেক্ষমাণ পরিবর্তন নেই। নতুন কোনো রেকর্ড সংরক্ষণ করলে এখানে দেখা যাবে।
              </AppText>
            ) : (
              outbox.slice(0, 8).map((op) => (
                <View key={op.id} style={styles.outboxRow}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="caption" weight="bold">
                      {op.entityType} · {op.operation}
                    </AppText>
                    <AppText variant="micro" latinOnly color={Colours.textMuted}>
                      {op.entityId} · attempts: {op.attempts}
                    </AppText>
                  </View>
                  <StatusIndicator
                    mode="badge"
                    tone={
                      op.status === 'CONFLICT' || op.status === 'FAILED'
                        ? 'danger'
                        : 'warning'
                    }
                    label={op.status}
                  />
                </View>
              ))
            )}
          </AppCard>

          {role !== 'worker' ? (
            <SecondaryButton
              title="নমুনা তথ্য পূর্বাবস্থায় ফেরান (Reset Demo)"
              onPress={() => setResetModalOpen(true)}
            />
          ) : null}
        </ScrollView>

        <AppModal
          visible={resetModalOpen}
          onClose={() => setResetModalOpen(false)}
          title="নমুনা তথ্য রিসেট নিশ্চিতকরণ"
          subtitle="সমস্ত লোকাল টেবিল পুনরায় প্রাথমিক ডেমো তথ্যে ফিরে যাবে"
          footer={
            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <SecondaryButton title="বাতিল" onPress={() => setResetModalOpen(false)} />
              </View>
              <View style={styles.colHalf}>
                <PrimaryButton
                  title="রিসেট করুন"
                  loading={resetting}
                  onPress={() => {
                    void handleResetDemo();
                  }}
                />
              </View>
            </View>
          }
        >
          <AppText variant="bodySm" color={Colours.textSecondary}>
            লোকালি যোগ করা পরীক্ষামূলক এন্ট্রি মুছে গিয়ে পুকুরবন্ধুর মূল নমুনা ডেটা পুনঃস্থাপিত হবে।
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
  card: {
    gap: Spacing.sm,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  statsStrip: {
    flexDirection: 'row',
    gap: Spacing.sm,
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.md,
    padding: Spacing.sm,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  colHalf: {
    flex: 1,
    minWidth: 0,
  },
  conflictCard: {
    borderColor: '#E5B4AE',
    backgroundColor: Colours.errorSoft,
    gap: Spacing.sm,
  },
  conflictItem: {
    gap: Spacing.xs,
  },
  stateWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  outboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colours.border,
  },
});
