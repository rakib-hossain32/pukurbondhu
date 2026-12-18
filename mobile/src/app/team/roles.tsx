import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { ROLE_PERMISSIONS } from '@/features/permissions/role-permissions';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppText,
  IconButton,
  PermissionGate,
  StatusIndicator,
} from '@/components';

interface PermissionMatrixRow {
  labelBn: string;
  owner: boolean;
  manager: boolean;
  worker: boolean;
  accountant: boolean;
}

const MATRIX_ROWS: PermissionMatrixRow[] = [
  {
    labelBn: 'দৈনিক খাদ্য ও মৃত্যুহার এন্ট্রি',
    owner: true,
    manager: true,
    worker: true,
    accountant: false,
  },
  {
    labelBn: 'পানির গুণমান ও বৃদ্ধি পরিমাপ',
    owner: true,
    manager: true,
    worker: true,
    accountant: false,
  },
  {
    labelBn: 'খরচ, বিক্রি ও বকেয়া হিসাব দেখা',
    owner: true,
    manager: false,
    worker: false,
    accountant: true,
  },
  {
    labelBn: 'কর্মী কাজ ও খরচ অনুমোদন',
    owner: true,
    manager: true,
    worker: false,
    accountant: false,
  },
  {
    labelBn: 'খামার ও সদস্য ব্যবস্থাপনা',
    owner: true,
    manager: false,
    worker: false,
    accountant: false,
  },
];

export default function RolesMatrixRoute() {
  const router = useRouter();
  const { locale } = useAppContext();

  const renderMark = (allowed: boolean) => (
    <AppText
      variant="bodySm"
      weight="bold"
      color={allowed ? Colours.deepTeal : Colours.textMuted}
      style={styles.cellCenter}
    >
      {allowed ? '✓' : '—'}
    </AppText>
  );

  return (
    <PermissionGate routeKey="team/roles">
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
            {locale === 'en' ? 'Roles & Permissions' : 'পদ ও অনুমতি ব্যবস্থাপনা'}
          </AppHeading>
          <StatusIndicator mode="sync" onPress={() => router.push('/sync')} />
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          <AppAlert
            variant="info"
            icon="shield"
            title="ডিফল্ট নিরাপত্তা ও গোপনীয়তা সক্রিয়"
            body="কর্মী ও ম্যানেজারের জন্য আর্থিক তথ্য, বিক্রয় আয় এবং পরিচালন মুনাফা গোপন রাখা হয়েছে।"
          />

          <AppCard style={styles.matrixCard}>
            <AppHeading level="h3">ভূমিকা অনুযায়ী অনুমতি ম্যাট্রিক্স</AppHeading>

            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                <AppText variant="caption" weight="bold" style={styles.colCapability}>
                  কার্যক্রম
                </AppText>
                <AppText variant="micro" weight="bold" style={styles.colRole}>
                  মালিক
                </AppText>
                <AppText variant="micro" weight="bold" style={styles.colRole}>
                  ম্যানেজার
                </AppText>
                <AppText variant="micro" weight="bold" style={styles.colRole}>
                  কর্মী
                </AppText>
                <AppText variant="micro" weight="bold" style={styles.colRole}>
                  হিসাব
                </AppText>
              </View>

              {MATRIX_ROWS.map((row, idx) => (
                <View
                  key={row.labelBn}
                  style={[styles.tableRow, idx === MATRIX_ROWS.length - 1 && styles.tableRowLast]}
                >
                  <AppText variant="caption" color={Colours.textPrimary} style={styles.colCapability}>
                    {row.labelBn}
                  </AppText>
                  <View style={styles.colRole}>{renderMark(row.owner)}</View>
                  <View style={styles.colRole}>{renderMark(row.manager)}</View>
                  <View style={styles.colRole}>{renderMark(row.worker)}</View>
                  <View style={styles.colRole}>{renderMark(row.accountant)}</View>
                </View>
              ))}
            </View>
          </AppCard>

          <AppHeading level="h3">চারটি ভূমিকার সারসংক্ষেপ</AppHeading>
          {Object.values(ROLE_PERMISSIONS).map((p) => (
            <AppCard key={p.id} variant="soft" style={styles.roleSummary}>
              <View style={styles.roleHead}>
                <AppText variant="bodySm" weight="bold">
                  {p.roleBn} ({p.roleEn})
                </AppText>
                <StatusIndicator
                  mode="badge"
                  tone={p.canSeeFinance ? 'positive' : 'neutral'}
                  label={p.canSeeFinance ? 'আর্থিক অনুমোদিত' : 'আর্থিক গোপন'}
                />
              </View>
              <AppText variant="caption" color={Colours.textSecondary}>
                {p.assignedPondIds
                  ? `পুকুর সীমা: নির্ধারিত ${p.assignedPondIds.length}টি পুকুর`
                  : 'পুকুর সীমা: খামারের সকল পুকুর'}
                {' · '}
                {p.canApprove ? 'কাজ/অনুরোধ অনুমোদন সক্রিয়' : 'শুধুমাত্র নির্ধারিত কার্যক্রম'}
              </AppText>
            </AppCard>
          ))}
        </ScrollView>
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
  matrixCard: {
    gap: Spacing.sm,
  },
  tableWrap: {
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.md,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colours.softSurface,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
    backgroundColor: Colours.surfaceWhite,
  },
  tableRowLast: {
    borderBottomWidth: 0,
  },
  colCapability: {
    flex: 2.2,
    paddingRight: Spacing.xs,
  },
  colRole: {
    flex: 1,
    alignItems: 'center',
    textAlign: 'center',
  },
  cellCenter: {
    textAlign: 'center',
  },
  roleSummary: {
    gap: 4,
  },
  roleHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
});
