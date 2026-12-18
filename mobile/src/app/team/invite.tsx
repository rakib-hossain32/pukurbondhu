import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { ZodError } from 'zod';
import { Colours, ComponentSizes, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { inviteFarmMember, listFarmTeamMembers } from '@/repositories/team-repository';
import { listPondsByFarm } from '@/repositories/pond-repository';
import { getExternalIntegrationStatuses } from '@/services/integrations';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppInput,
  AppLabel,
  AppText,
  FilterChip,
  FilterChipRow,
  IconButton,
  PermissionGate,
  PrimaryButton,
  StatusIndicator,
} from '@/components';

type InvitableRole = 'manager' | 'worker' | 'accountant';

const ROLE_OPTIONS: { id: InvitableRole; labelBn: string; noteBn: string }[] = [
  {
    id: 'manager',
    labelBn: 'ম্যানেজার',
    noteBn: 'ম্যানেজার দৈনিক খাদ্য, পানি পরীক্ষা, স্বাস্থ্য ও কাজ পরিচালনা করতে পারবেন (মুনাফা দেখবেন না)।',
  },
  {
    id: 'worker',
    labelBn: 'পুকুর কর্মী',
    noteBn: 'পুকুর কর্মী কেবল নির্ধারিত পুকুরের খাদ্য ও মৃত্যুহার লিখতে পারবেন—আর্থিক হিসাব দেখবেন না।',
  },
  {
    id: 'accountant',
    labelBn: 'হিসাবরক্ষক',
    noteBn: 'হিসাবরক্ষক খরচ, বিক্রি, বকেয়া ও আর্থিক রিপোর্ট দেখতে ও লিখতে পারবেন।',
  },
];

export default function InviteMemberRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { role, locale, profile, selectedFarmId } = useAppContext();

  const [nameBn, setNameBn] = useState('সোহেল রানা');
  const [phone, setPhone] = useState('01755-112233');
  const [inviteRole, setInviteRole] = useState<InvitableRole>('worker');
  const [selectedPondIds, setSelectedPondIds] = useState<string[]>(['pond-1', 'pond-3']);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const { data: ponds = [] } = useQuery({
    queryKey: ['ponds', selectedFarmId, role],
    queryFn: () => listPondsByFarm(db, selectedFarmId, role),
  });

  const { data: members = [] } = useQuery({
    queryKey: ['team-members', selectedFarmId, role],
    enabled: role === 'owner',
    queryFn: () => listFarmTeamMembers(db, selectedFarmId, role),
  });

  const smsGateway = useMemo(
    () => getExternalIntegrationStatuses().find((g) => g.key === 'team_sms'),
    []
  );

  const pendingInvites = useMemo(
    () => members.filter((m) => m.inviteStatus === 'PENDING'),
    [members]
  );

  const togglePond = (pondId: string) => {
    setSelectedPondIds((prev) =>
      prev.includes(pondId) ? prev.filter((id) => id !== pondId) : [...prev, pondId]
    );
  };

  const handleSendInvite = async () => {
    setErrorMsg('');
    setSavedNotice('');
    setSaving(true);
    try {
      const created = await inviteFarmMember(db, role, {
        farmId: selectedFarmId,
        nameBn: nameBn.trim(),
        phone: phone.trim(),
        role: inviteRole,
        assignedPondIds: inviteRole === 'worker' ? selectedPondIds : [],
        actorId: `role-${profile.id}`,
        actorNameBn: profile.nameBn,
      });

      await queryClient.invalidateQueries({ queryKey: ['team-members'] });
      await queryClient.invalidateQueries({ queryKey: ['activity-history'] });
      setNameBn('');
      setPhone('');
      setSavedNotice(
        `${created.nameBn}-এর আমন্ত্রণ লোকাল তালিকায় সংরক্ষিত হয়েছে (অবস্থা: অপেক্ষমাণ)। ব্যাকএন্ড SMS গেটওয়ে যুক্ত হলে সরাসরি SMS পাঠানো যাবে।`
      );
    } catch (err) {
      if (err instanceof ZodError) {
        setErrorMsg(err.issues[0]?.message ?? 'তথ্যের মান সঠিক নয়');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'আমন্ত্রণ সংরক্ষণে সমস্যা হয়েছে');
      }
    } finally {
      setSaving(false);
    }
  };

  const activeRoleInfo = ROLE_OPTIONS.find((r) => r.id === inviteRole)!;

  return (
    <PermissionGate routeKey="team/invite">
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
            {locale === 'en' ? 'Invite Team Member' : 'কর্মী ও ম্যানেজার আমন্ত্রণ'}
          </AppHeading>
          <StatusIndicator mode="sync" onPress={() => router.push('/sync')} />
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {smsGateway && !smsGateway.connected ? (
            <AppAlert
              variant="info"
              icon="shield"
              title="অফলাইন-প্রস্তুত আমন্ত্রণ মোড"
              body={smsGateway.blockerBn + ' ' + smsGateway.localFallbackBn}
            />
          ) : null}

          {savedNotice ? (
            <AppAlert variant="info" title="আমন্ত্রণ সংরক্ষিত" body={savedNotice} />
          ) : null}
          {errorMsg ? (
            <AppAlert variant="danger" title="ত্রুটি" body={errorMsg} />
          ) : null}

          <AppCard style={styles.formCard}>
            <AppInput
              label="কর্মীর নাম"
              required
              value={nameBn}
              onChangeText={setNameBn}
              placeholder="যেমন: সোহেল রানা"
            />

            <AppInput
              label="মোবাইল নম্বর"
              required
              latinOnly
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
              placeholder="01755-112233"
            />

            <View style={styles.sectionBlock}>
              <AppLabel compact>পদবি নির্বাচন করুন</AppLabel>
              <FilterChipRow>
                {ROLE_OPTIONS.map((opt) => (
                  <FilterChip
                    key={opt.id}
                    label={opt.labelBn}
                    selected={inviteRole === opt.id}
                    onPress={() => setInviteRole(opt.id)}
                  />
                ))}
              </FilterChipRow>
              <AppText variant="caption" color={Colours.textSecondary}>
                {activeRoleInfo.noteBn}
              </AppText>
            </View>

            {inviteRole === 'worker' ? (
              <View style={styles.sectionBlock}>
                <AppLabel compact>দায়িত্বপ্রাপ্ত পুকুর</AppLabel>
                <View style={styles.pondWrap}>
                  {ponds.map((p) => {
                    const shortLabel = p.nameBn.split(' ')[0] + ' ' + (p.nameBn.split(' ')[1] ?? '');
                    return (
                      <FilterChip
                        key={p.id}
                        label={shortLabel}
                        selected={selectedPondIds.includes(p.id)}
                        onPress={() => togglePond(p.id)}
                      />
                    );
                  })}
                </View>
              </View>
            ) : null}

            <PrimaryButton
              title="আমন্ত্রণ পাঠান"
              leftIcon="check"
              loading={saving}
              onPress={() => {
                void handleSendInvite();
              }}
            />
          </AppCard>

          {pendingInvites.length > 0 ? (
            <AppCard variant="soft">
              <AppHeading level="h3">অপেক্ষমাণ আমন্ত্রণ ({pendingInvites.length})</AppHeading>
              {pendingInvites.map((inv) => (
                <View key={inv.id} style={styles.pendingRow}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodySm" weight="bold">
                      {inv.nameBn}
                    </AppText>
                    <AppText variant="caption" latinOnly color={Colours.textSecondary}>
                      {inv.phone} · {inv.role}
                    </AppText>
                  </View>
                  <StatusIndicator mode="badge" tone="warning" label="অপেক্ষমাণ" />
                </View>
              ))}
            </AppCard>
          ) : null}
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
  formCard: {
    gap: Spacing.md,
  },
  sectionBlock: {
    gap: Spacing.xs,
  },
  pondWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  pendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colours.border,
  },
});
