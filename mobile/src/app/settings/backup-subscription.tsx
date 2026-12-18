import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { type LocalBackupSnapshot } from '@/database/client';
import {
  generateVerifiedLocalBackup,
  getExternalIntegrationStatuses,
  restoreVerifiedLocalBackup,
} from '@/services/integrations';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppModal,
  AppText,
  IconButton,
  PermissionGate,
  PrimaryButton,
  SecondaryButton,
  StatusIndicator,
  TertiaryButton,
} from '@/components';

const PLAN_TIERS = [
  {
    id: 'free-local',
    nameBn: 'ফ্রি লোকাল মোড',
    priceBn: '৳০ / মাস',
    active: true,
    descBn: 'অফলাইন SQLite সংরক্ষণ, ২টি খামার, পূর্ণ হিসাব ও CSV এক্সপোর্ট। কোনো অর্থপ্রদানের প্রয়োজন নেই।',
  },
  {
    id: 'farm-pro',
    nameBn: 'খামার প্রো (ভবিষ্যৎ ক্লাউড প্ল্যান)',
    priceBn: 'বিলিং সংযুক্ত নয়',
    active: false,
    descBn: 'একাধিক ডিভাইস রিয়েল-টাইম সিঙ্ক ও স্বয়ংক্রিয় ক্লাউড ব্যাকআপ (সার্ভার বিলিং চালুর পর)।',
  },
];

export default function BackupSubscriptionRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { locale, role } = useAppContext();

  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [snapshot, setSnapshot] = useState<LocalBackupSnapshot | null>(null);
  const [totalRecords, setTotalRecords] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const integrations = useMemo(() => getExternalIntegrationStatuses(), []);
  const backupGateway = integrations.find((g) => g.key === 'cloud_backup');
  const billingGateway = integrations.find((g) => g.key === 'billing');

  const handleExportLocalBackup = async () => {
    setErrorMsg('');
    setExporting(true);
    try {
      const res = await generateVerifiedLocalBackup(db);
      setSnapshot(res.snapshot);
      setTotalRecords(res.totalRecords);
      setPreviewOpen(true);
      setNotice(
        `লোকাল SQLite ব্যাকআপ তৈরি সম্পন্ন হয়েছে (${formatNum(locale, res.totalRecords)}টি রেকর্ড, স্কিমা v${res.snapshot.schemaVersion})।`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ব্যাকআপ তৈরিতে ত্রুটি হয়েছে');
    } finally {
      setExporting(false);
    }
  };

  const handleVerifyRestore = async () => {
    if (!snapshot) return;
    setRestoring(true);
    try {
      const res = await restoreVerifiedLocalBackup(db, snapshot);
      await queryClient.invalidateQueries();
      setPreviewOpen(false);
      setNotice(`ব্যাকআপ স্ন্যাপশট থেকে ${formatNum(locale, res.restoredRows)}টি রেকর্ড সফলভাবে যাচাই ও পুনরুদ্ধার করা হয়েছে।`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'পুনরুদ্ধার ব্যর্থ হয়েছে');
    } finally {
      setRestoring(false);
    }
  };

  const jsonPreviewText = useMemo(() => {
    if (!snapshot) return '';
    return JSON.stringify(
      {
        format: snapshot.format,
        schemaVersion: snapshot.schemaVersion,
        exportedAt: snapshot.exportedAt,
        tableCounts: snapshot.tableCounts,
      },
      null,
      2
    );
  }, [snapshot]);

  return (
    <PermissionGate routeKey="settings/backup-subscription">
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
            {locale === 'en' ? 'Backup & Subscription' : 'ব্যাকআপ ও সাবস্ক্রিপশন'}
          </AppHeading>
          <StatusIndicator mode="sync" onPress={() => router.push('/sync')} />
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          {notice ? <AppAlert variant="info" title="ব্যাকআপ তথ্য" body={notice} /> : null}
          {errorMsg ? <AppAlert variant="danger" title="ত্রুটি" body={errorMsg} /> : null}

          {/* Local & Cloud Backup Card */}
          <AppCard style={styles.card}>
            <View style={styles.cardHead}>
              <AppHeading level="h3">স্থানীয় ও ক্লাউড ব্যাকআপ</AppHeading>
              <StatusIndicator
                mode="badge"
                tone={backupGateway?.connected ? 'positive' : 'neutral'}
                label={backupGateway?.connected ? 'ক্লাউড সক্রিয়' : 'লোকাল সুরক্ষিত'}
              />
            </View>
            <AppText variant="bodySm" color={Colours.textSecondary}>
              {snapshot
                ? `সর্বশেষ লোকাল ব্যাকআপ: ${snapshot.exportedAt.slice(0, 16).replace('T', ' ')} · ${formatNum(
                    locale,
                    totalRecords
                  )} রেকর্ড`
                : 'আপনার সম্পূর্ণ খামারের ডেটা অফলাইন SQLite থেকে JSON ব্যাকআপ স্ন্যাপশট হিসেবে সংরক্ষণ করুন।'}
            </AppText>

            <TertiaryButton
              appearance="soft"
              leftIcon="download"
              title="এখনই লোকাল ব্যাকআপ তৈরি করুন"
              loading={exporting}
              onPress={() => {
                void handleExportLocalBackup();
              }}
            />

            {backupGateway && !backupGateway.connected ? (
              <AppAlert
                variant="warning"
                icon="cloudOff"
                title="ক্লাউড স্টোরেজ এখনো সংযুক্ত নয়"
                body={`${backupGateway.blockerBn} (${backupGateway.requiredConfigBn})`}
              />
            ) : null}
          </AppCard>

          {/* Subscription Plans Interface (Honest State — No Fake Billing) */}
          <AppHeading level="h3">সাবস্ক্রিপশন ও প্ল্যান ইন্টারফেস</AppHeading>

          {billingGateway && !billingGateway.connected ? (
            <AppAlert
              variant="info"
              icon="shield"
              title="গুগল প্লে বিলিং এখনো সংযুক্ত নয়"
              body={`${billingGateway.blockerBn} আপনি কোনো অর্থপ্রদান ছাড়াই '${PLAN_TIERS[0].nameBn}' ব্যবহার করছেন।`}
            />
          ) : null}

          {PLAN_TIERS.map((tier) => (
            <AppCard
              key={tier.id}
              variant={tier.active ? 'soft' : 'default'}
              style={styles.card}
            >
              <View style={styles.cardHead}>
                <View style={{ flex: 1 }}>
                  <AppText variant="caption" color={Colours.textSecondary}>
                    {tier.active ? 'বর্তমান সক্রিয় প্ল্যান' : 'ক্লাউড রিলিজের পর'}
                  </AppText>
                  <AppHeading level="h3">{tier.nameBn}</AppHeading>
                </View>
                <StatusIndicator
                  mode="badge"
                  tone={tier.active ? 'positive' : 'warning'}
                  label={tier.active ? 'সক্রিয়' : tier.priceBn}
                />
              </View>
              <AppText variant="bodySm" color={Colours.textSecondary}>
                {tier.descBn}
              </AppText>
              {!tier.active && role === 'owner' ? (
                <SecondaryButton
                  size="sm"
                  disabled
                  title="পেমেন্ট ইন্টিগ্রেশন অপেক্ষমাণ"
                />
              ) : null}
            </AppCard>
          ))}
        </ScrollView>

        <AppModal
          visible={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title="ব্যাকআপ স্ন্যাপশট (SQLite v1)"
          subtitle="পূর্ণ স্থানীয় ডেটাবেস ব্যাকআপ সারাংশ"
          footer={
            <View style={styles.modalFooter}>
              <View style={styles.halfCol}>
                <SecondaryButton
                  title="পুনরুদ্ধার পরীক্ষা"
                  loading={restoring}
                  onPress={() => {
                    void handleVerifyRestore();
                  }}
                />
              </View>
              <View style={styles.halfCol}>
                <PrimaryButton title="ঠিক আছে" onPress={() => setPreviewOpen(false)} />
              </View>
            </View>
          }
        >
          <View style={styles.jsonBox}>
            <AppText variant="micro" latinOnly color={Colours.forestText}>
              {jsonPreviewText}
            </AppText>
          </View>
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
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  jsonBox: {
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colours.border,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  halfCol: {
    flex: 1,
    minWidth: 0,
  },
});
