import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { listFarmTeamMembers, updateMemberInviteStatus } from '@/repositories/team-repository';
import { listPondsByFarm } from '@/repositories/pond-repository';
import { formatNum } from '@/utils/formatters';
import type { FarmMember, UserRole } from '@/types/domain';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppIcon,
  AppText,
  EmptyState,
  FarmSelector,
  IconButton,
  LoadingState,
  PermissionGate,
  PrimaryButton,
  SecondaryButton,
  StatusIndicator,
  TertiaryButton,
} from '@/components';

const ROLE_LABELS_BN: Record<UserRole, string> = {
  owner: 'খামার মালিক',
  manager: 'খামার ম্যানেজার',
  worker: 'পুকুর কর্মী',
  accountant: 'হিসাবরক্ষক',
};

export default function MembersRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { role, locale, profile, selectedFarmId } = useAppContext();

  const { data: members = [], isLoading } = useQuery({
    queryKey: ['team-members', selectedFarmId, role],
    enabled: role === 'owner' || role === 'manager',
    queryFn: () => listFarmTeamMembers(db, selectedFarmId, role),
  });

  const { data: ponds = [] } = useQuery({
    queryKey: ['ponds', selectedFarmId, role],
    queryFn: () => listPondsByFarm(db, selectedFarmId, role),
  });

  const pondNameById = new Map(ponds.map((p) => [p.id, p.nameBn.split(' ')[0] + ' ' + (p.nameBn.split(' ')[1] ?? '')]));

  const formatScope = (m: FarmMember): string => {
    if (m.role === 'owner') return 'সকল পুকুর ও পূর্ণ নিয়ন্ত্রণ';
    if (m.role === 'accountant') return 'আর্থিক হিসাব ও খাতা';
    if (m.assignedPondIds.length === 0) return 'সকল পুকুর (নির্ধারিত)';
    return m.assignedPondIds.map((id) => pondNameById.get(id) ?? id).join(', ');
  };

  const handleToggleInvite = async (m: FarmMember, nextStatus: 'ACCEPTED' | 'REVOKED') => {
    await updateMemberInviteStatus(db, role, {
      farmId: selectedFarmId,
      memberId: m.id,
      inviteStatus: nextStatus,
      actorId: `role-${profile.id}`,
      actorNameBn: profile.nameBn,
    });
    await queryClient.invalidateQueries({ queryKey: ['team-members'] });
  };

  return (
    <PermissionGate routeKey="team/members">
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
            {locale === 'en' ? 'Farm Members' : 'খামার সদস্য ব্যবস্থাপনা'}
          </AppHeading>
          {profile.canManageTeam ? (
            <TertiaryButton
              appearance="soft"
              size="sm"
              title="+ আমন্ত্রণ"
              onPress={() => router.push('/team/invite')}
            />
          ) : (
            <StatusIndicator mode="sync" onPress={() => router.push('/sync')} />
          )}
        </View>

        {isLoading ? (
          <LoadingState message="খামার সদস্যদের তালিকা লোড হচ্ছে..." />
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            <FarmSelector />

            <AppAlert
              variant="info"
              icon="shield"
              title={`মোট সক্রিয় ও আমন্ত্রিত সদস্য: ${formatNum(locale, members.length)} জন`}
              body={
                profile.canManageTeam
                  ? 'প্রতিটি কর্মীর পুকুরের সীমানা ও আর্থিক গোপনীয়তা এখান থেকে নিয়ন্ত্রণ করা যায়।'
                  : 'শুধুমাত্র খামার মালিক নতুন কর্মী আমন্ত্রণ ও পুকুর বরাদ্দ পরিবর্তন করতে পারেন।'
              }
            />

            {members.length === 0 ? (
              <EmptyState
                artwork="pond"
                title="এই খামারে এখনো কোনো সদস্য যোগ করা হয়নি"
                description="ম্যানেজার, পুকুর কর্মী বা হিসাবরক্ষক আমন্ত্রণ জানাতে নিচের বোতামে ট্যাপ করুন।"
                actionLabel={profile.canManageTeam ? 'নতুন কর্মী আমন্ত্রণ' : undefined}
                onAction={profile.canManageTeam ? () => router.push('/team/invite') : undefined}
              />
            ) : (
              <AppCard style={styles.listCard}>
                {members.map((m, idx) => {
                  const statusTone =
                    m.inviteStatus === 'ACCEPTED'
                      ? 'positive'
                      : m.inviteStatus === 'PENDING'
                      ? 'warning'
                      : 'danger';
                  const statusLabel =
                    m.inviteStatus === 'ACCEPTED'
                      ? 'সক্রিয়'
                      : m.inviteStatus === 'PENDING'
                      ? 'অপেক্ষমাণ'
                      : 'বাতিল';

                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => router.push('/team/roles')}
                      style={[styles.memberRow, idx === members.length - 1 && styles.memberRowLast]}
                    >
                      <View style={styles.memberLeft}>
                        <View style={styles.avatarBox}>
                          <AppIcon name="users" size={18} color={Colours.deepTeal} />
                        </View>
                        <View style={styles.memberMeta}>
                          <AppText variant="bodySm" weight="bold">
                            {m.nameBn}
                          </AppText>
                          <AppText variant="caption" color={Colours.textSecondary}>
                            {ROLE_LABELS_BN[m.role]} · {formatScope(m)}
                          </AppText>
                          {profile.canManageTeam && m.inviteStatus === 'PENDING' ? (
                            <View style={styles.pendingActions}>
                              <TertiaryButton
                                appearance="link"
                                size="sm"
                                title="সক্রিয় করুন"
                                onPress={() => {
                                  void handleToggleInvite(m, 'ACCEPTED');
                                }}
                              />
                              <TertiaryButton
                                appearance="link"
                                size="sm"
                                title="বাতিল"
                                onPress={() => {
                                  void handleToggleInvite(m, 'REVOKED');
                                }}
                              />
                            </View>
                          ) : null}
                        </View>
                      </View>
                      <View style={styles.memberRight}>
                        <StatusIndicator mode="badge" tone={statusTone} label={statusLabel} />
                        <AppText variant="micro" latinOnly color={Colours.textSecondary}>
                          {m.phone}
                        </AppText>
                      </View>
                    </Pressable>
                  );
                })}
              </AppCard>
            )}

            <View style={styles.bottomActions}>
              {profile.canManageTeam ? (
                <View style={styles.actionCol}>
                  <PrimaryButton
                    title="নতুন কর্মী আমন্ত্রণ"
                    onPress={() => router.push('/team/invite')}
                  />
                </View>
              ) : null}
              <View style={styles.actionCol}>
                <SecondaryButton
                  title="অনুমতি সেটিংস"
                  onPress={() => router.push('/team/roles')}
                />
              </View>
            </View>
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
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
  },
  memberRowLast: {
    borderBottomWidth: 0,
  },
  memberLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  avatarBox: {
    width: 40,
    height: 40,
    borderRadius: Radii.md,
    backgroundColor: Colours.softSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  pendingActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 2,
  },
  memberRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  bottomActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  actionCol: {
    flex: 1,
    minWidth: 0,
  },
});
