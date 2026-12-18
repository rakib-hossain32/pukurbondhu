import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, IconSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { listActiveFarms, listFarmMembers } from '@/repositories/farm-repository';
import {
  listApprovalsByFarm,
  listNotificationsByFarm,
  listTasksByFarm,
} from '@/repositories/operations-repository';
import { formatNum } from '@/utils/formatters';
import type { AppIconName } from '@/components/common/AppIcon';
import type { UserRole } from '@/types/domain';
import {
  AppCard,
  AppHeading,
  AppIcon,
  AppLabel,
  AppText,
  DestructiveButton,
  FilterChip,
  FilterChipRow,
  StatusIndicator,
} from '@/components';

const ROLES: { id: UserRole; bn: string; en: string }[] = [
  { id: 'owner', bn: 'মালিক', en: 'Owner' },
  { id: 'manager', bn: 'ম্যানেজার', en: 'Manager' },
  { id: 'worker', bn: 'কর্মী', en: 'Worker' },
  { id: 'accountant', bn: 'হিসাবরক্ষক', en: 'Accountant' },
];

const SYNC_NAMES_BN: Record<string, string> = {
  synced: 'সিঙ্ক সম্পন্ন',
  local: 'লোকালি সংরক্ষিত',
  pending: 'সিঙ্কের অপেক্ষায়',
  syncing: 'সিঙ্ক হচ্ছে...',
  offline: 'অফলাইন',
  failed: 'সিঙ্ক ব্যর্থ',
  conflict: 'কনফ্লিক্ট পর্যালোচনা',
};

interface SettingsMenuRow {
  key: string;
  icon: AppIconName;
  titleBn: string;
  subBn: string;
  route: string;
}

export default function ProfileTabRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const {
    role,
    locale,
    syncState,
    areaUnitPref,
    weightUnitPref,
    profile,
    selectedFarmId,
    isLocalMode,
    switchRole,
    signOut,
  } = useAppContext();

  const { data: farms = [] } = useQuery({
    queryKey: ['farms'],
    queryFn: () => listActiveFarms(db),
  });

  const { data: members = [] } = useQuery({
    queryKey: ['farm-members-count', selectedFarmId],
    enabled: role === 'owner' || role === 'manager',
    queryFn: () => listFarmMembers(db, selectedFarmId),
  });

  const { data: approvals = [] } = useQuery({
    queryKey: ['approvals-count', selectedFarmId, role],
    enabled: role !== 'worker',
    queryFn: () => listApprovalsByFarm(db, selectedFarmId, role),
  });

  const { data: tasks = [] } = useQuery({
    queryKey: ['tasks-count', selectedFarmId, role],
    enabled: role !== 'accountant',
    queryFn: () => listTasksByFarm(db, selectedFarmId, role, profile.assignedPondIds),
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications-count', selectedFarmId, role],
    queryFn: () => listNotificationsByFarm(db, selectedFarmId, role),
  });

  const activeFarm = farms.find((f) => f.id === selectedFarmId) ?? farms[0];
  const pendingApprovalsCount = approvals.filter((a) => a.status === 'pending').length;
  const pendingTasksCount = tasks.filter((t) => !t.completed).length;
  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  const areaUnitLabel =
    areaUnitPref === 'bigha'
      ? 'বিঘা'
      : areaUnitPref === 'acre'
      ? 'একর'
      : areaUnitPref === 'hectare'
      ? 'হেক্টর'
      : 'শতাংশ';
  const weightUnitLabel = weightUnitPref === 'maund' ? 'মণ' : 'কেজি';

  const menuRows: SettingsMenuRow[] = [
    ...(role === 'owner' || role === 'manager'
      ? [
          {
            key: 'team',
            icon: 'users' as AppIconName,
            titleBn: 'খামার সদস্য ও অনুমতি',
            subBn: `${formatNum(locale, members.length || 4)} জন সক্রিয় সদস্য`,
            route: '/team/members',
          },
        ]
      : []),
    ...(role !== 'worker'
      ? [
          {
            key: 'approvals',
            icon: 'check' as AppIconName,
            titleBn: 'অনুমোদন অনুরোধ',
            subBn: `${formatNum(locale, pendingApprovalsCount)}টি অনুরোধ অপেক্ষমাণ`,
            route: '/team/approvals',
          },
        ]
      : []),
    ...(role !== 'accountant'
      ? [
          {
            key: 'tasks',
            icon: 'calendar' as AppIconName,
            titleBn: 'দৈনিক কাজ ও সম্পন্নকরণ',
            subBn: `${formatNum(locale, pendingTasksCount)}টি কাজ বাকি`,
            route: '/team/tasks',
          },
        ]
      : []),
    {
      key: 'activity',
      icon: 'table',
      titleBn: 'কার্যক্রমের ইতিহাস',
      subBn: profile.canSeeFinance ? 'অপারেশন ও অডিট লগ' : 'মাঠ পর্যায়ের কার্যক্রম',
      route: '/activity',
    },
    {
      key: 'notifications',
      icon: 'bell',
      titleBn: 'বিজ্ঞপ্তি কেন্দ্র',
      subBn:
        unreadNotificationsCount > 0
          ? `${formatNum(locale, unreadNotificationsCount)}টি নতুন সতর্কতা`
          : 'সব বিজ্ঞপ্তি পঠিত',
      route: '/notifications',
    },
    {
      key: 'sync',
      icon: 'sync',
      titleBn: 'সিঙ্ক ও অফলাইন কেন্দ্র',
      subBn: SYNC_NAMES_BN[syncState] ?? 'লোকালি সংরক্ষিত',
      route: '/sync',
    },
    {
      key: 'prefs',
      icon: 'settings',
      titleBn: 'ভাষা ও পরিমাপ একক',
      subBn: `${locale === 'en' ? 'English' : 'বাংলা'} · ${areaUnitLabel} · ${weightUnitLabel} · ৳`,
      route: '/settings/preferences',
    },
    ...(profile.canSeeFinance
      ? [
          {
            key: 'backup',
            icon: 'shield' as AppIconName,
            titleBn: 'ব্যাকআপ ও সাবস্ক্রিপশন',
            subBn: 'লোকাল ব্যাকআপ সুরক্ষিত · ফ্রি প্ল্যান',
            route: '/settings/backup-subscription',
          },
        ]
      : []),
    {
      key: 'support',
      icon: 'phone',
      titleBn: 'সহায়তা, গোপনীয়তা ও অ্যাকাউন্ট',
      subBn: 'তথ্য নীতি · অ্যাকাউন্ট অপসারণ',
      route: '/settings/support-privacy',
    },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="dark" />
      <View style={styles.topbar}>
        <AppHeading level="h2" style={styles.topbarTitle}>
          {locale === 'en' ? 'Profile & Settings' : 'প্রোফাইল ও সেটিংস'}
        </AppHeading>
        <StatusIndicator mode="sync" onPress={() => router.push('/sync')} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Persona Summary Card matching S26 */}
        <AppCard>
          <View style={styles.profileRow}>
            <View style={styles.avatarTile}>
              <AppText variant="h2" weight="bold" color={Colours.deepTeal}>
                {profile.nameBn.slice(0, 1)}
              </AppText>
            </View>
            <View style={styles.col}>
              <AppHeading level="h3">
                {locale === 'en' ? profile.nameEn : profile.nameBn}
              </AppHeading>
              <AppText variant="caption" color={Colours.textSecondary}>
                {locale === 'en' ? profile.roleEn : profile.roleBn} ·{' '}
                {activeFarm ? (locale === 'en' ? activeFarm.nameEn : activeFarm.nameBn) : 'রহমান ফিশ ফার্ম'}
              </AppText>
              <AppText variant="micro" color={Colours.textMuted}>
                {isLocalMode ? 'লোকাল অফলাইন মোড' : 'OTP যাচাইকৃত'}
              </AppText>
            </View>
            <StatusIndicator
              mode="badge"
              tone="positive"
              label={locale === 'en' ? profile.roleEn : profile.roleBn}
            />
          </View>

          <AppLabel compact>
            {locale === 'en'
              ? 'Switch Role Persona (Persisted across restarts)'
              : 'ভূমিকা পরিবর্তন করুন (অ্যাপ রিস্টার্টে সংরক্ষিত)'}
          </AppLabel>
          <FilterChipRow>
            {ROLES.map((r) => (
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
        </AppCard>

        {/* Clean Chevron Settings List matching S26 */}
        <AppCard style={styles.menuCard}>
          {menuRows.map((item, idx) => (
            <Pressable
              key={item.key}
              onPress={() => router.push(item.route as never)}
              style={({ pressed }) => [
                styles.menuRow,
                idx === menuRows.length - 1 && styles.menuRowLast,
                pressed && { opacity: 0.72 },
              ]}
            >
              <View style={styles.menuLeft}>
                <View style={styles.menuIconBox}>
                  <AppIcon name={item.icon} size={18} color={Colours.deepTeal} />
                </View>
                <View style={styles.col}>
                  <AppText variant="bodySm" weight="bold">
                    {item.titleBn}
                  </AppText>
                  <AppText variant="caption" color={Colours.textSecondary}>
                    {item.subBn}
                  </AppText>
                </View>
              </View>
              <AppIcon name="chevronRight" size={IconSizes.md} color={Colours.textMuted} />
            </Pressable>
          ))}
        </AppCard>

        <DestructiveButton
          title={locale === 'en' ? 'Sign Out / Switch Account' : 'সাইন আউট / লগইন স্ক্রিন'}
          leftIcon="lock"
          onPress={async () => {
            await signOut();
            router.replace('/(auth)/sign-in');
          }}
        />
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
    gap: Spacing.sm,
  },
  topbarTitle: {
    flex: 1,
  },
  scroll: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: ComponentSizes.bottomNavHeight + ComponentSizes.bottomScrollClearance,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  avatarTile: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: Colours.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  col: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  menuCard: {
    paddingVertical: Spacing.xs,
    gap: 0,
  },
  menuRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
  },
  menuRowLast: {
    borderBottomWidth: 0,
  },
  menuLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  menuIconBox: {
    width: 38,
    height: 38,
    borderRadius: Radii.md,
    backgroundColor: Colours.softSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
