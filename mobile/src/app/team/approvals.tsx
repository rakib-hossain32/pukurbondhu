import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import {
  createApprovalRequest,
  listApprovalsByFarm,
  resolveApprovalRequest,
} from '@/repositories/operations-repository';
import { formatNum } from '@/utils/formatters';
import type { Approval } from '@/types/domain';
import {
  AppAlert,
  AppCard,
  AppCurrency,
  AppHeading,
  AppInput,
  AppModal,
  AppText,
  DestructiveButton,
  EmptyState,
  FarmSelector,
  FilterChip,
  FilterChipRow,
  IconButton,
  LoadingState,
  NumericInput,
  PermissionGate,
  PrimaryButton,
  SecondaryButton,
  StatusIndicator,
  TertiaryButton,
} from '@/components';

type ApprovalFilter = 'all' | 'pending' | 'approved' | 'rejected';

export default function ApprovalsRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { role, locale, profile, selectedFarmId } = useAppContext();

  const [filter, setFilter] = useState<ApprovalFilter>('all');
  const [reqOpen, setReqOpen] = useState(false);
  const [newTitleBn, setNewTitleBn] = useState('');
  const [newAmountText, setNewAmountText] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const canView = role !== 'worker';

  const { data: approvals = [], isLoading } = useQuery({
    queryKey: ['approvals', selectedFarmId, role],
    enabled: canView,
    queryFn: () => listApprovalsByFarm(db, selectedFarmId, role),
  });

  const filtered = useMemo(() => {
    if (filter === 'all') return approvals;
    return approvals.filter((a) => a.status === filter);
  }, [approvals, filter]);

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['approvals'] }),
      queryClient.invalidateQueries({ queryKey: ['activity-history'] }),
      queryClient.invalidateQueries({ queryKey: ['audit-events'] }),
    ]);
  };

  const handleResolve = async (ap: Approval, decision: 'approved' | 'rejected') => {
    setErrorMsg('');
    setSavedNotice('');
    await resolveApprovalRequest(db, role, {
      farmId: selectedFarmId,
      approvalId: ap.id,
      status: decision,
      decisionReasonBn: decision === 'approved' ? 'মালিক/ম্যানেজার কর্তৃক অনুমোদিত' : 'প্রত্যাখ্যাত',
      actorId: `role-${profile.id}`,
      actorNameBn: profile.nameBn,
    });
    await invalidateAll();
    setSavedNotice(
      decision === 'approved'
        ? `'${ap.titleBn}' অনুমোদিত হয়েছে।`
        : `'${ap.titleBn}' প্রত্যাখ্যাত হয়েছে।`
    );
  };

  const handleCreateRequest = async () => {
    setErrorMsg('');
    if (newTitleBn.trim().length < 3) {
      setErrorMsg('অনুরোধের বিবরণ লিখুন');
      return;
    }
    setSaving(true);
    try {
      const parsedAmount = Number(newAmountText);
      await createApprovalRequest(db, role, {
        farmId: selectedFarmId,
        titleBn: newTitleBn.trim(),
        requesterMemberId: null,
        requesterNameBn: `${profile.nameBn} (${profile.roleBn})`,
        amount: parsedAmount > 0 ? parsedAmount : null,
        requestDate: '2026-12-17',
      });
      await invalidateAll();
      setNewTitleBn('');
      setNewAmountText('');
      setReqOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'অনুরোধ তৈরিতে ত্রুটি হয়েছে');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PermissionGate routeKey="team/approvals">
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
            {locale === 'en' ? 'Approval Requests' : 'অনুমোদন অনুরোধ'}
          </AppHeading>
          <TertiaryButton
            appearance="soft"
            size="sm"
            title="+ অনুরোধ"
            onPress={() => {
              setErrorMsg('');
              setReqOpen(true);
            }}
          />
        </View>

        {isLoading ? (
          <LoadingState message="অনুমোদন তালিকা লোড হচ্ছে..." />
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            <FarmSelector />

            {!profile.canSeeFinance ? (
              <AppAlert
                variant="info"
                icon="shield"
                title="আর্থিক অঙ্ক গোপন রাখা হয়েছে"
                body="ম্যানেজার ভূমিকায় কাজের বিবরণ ও অনুরোধ দেখা যায়, তবে টাকার পরিমাণ মালিক ও হিসাবরক্ষকের জন্য সংরক্ষিত।"
              />
            ) : null}

            {savedNotice ? <AppAlert variant="info" title="সিদ্ধান্ত সংরক্ষিত" body={savedNotice} /> : null}
            {errorMsg ? <AppAlert variant="danger" title="ত্রুটি" body={errorMsg} /> : null}

            <FilterChipRow>
              <FilterChip
                label={`সকল (${formatNum(locale, approvals.length)})`}
                selected={filter === 'all'}
                onPress={() => setFilter('all')}
              />
              <FilterChip
                label={`অপেক্ষমাণ (${formatNum(locale, approvals.filter((a) => a.status === 'pending').length)})`}
                selected={filter === 'pending'}
                onPress={() => setFilter('pending')}
              />
              <FilterChip
                label={`অনুমোদিত (${formatNum(locale, approvals.filter((a) => a.status === 'approved').length)})`}
                selected={filter === 'approved'}
                onPress={() => setFilter('approved')}
              />
              <FilterChip
                label={`বাতিল (${formatNum(locale, approvals.filter((a) => a.status === 'rejected').length)})`}
                selected={filter === 'rejected'}
                onPress={() => setFilter('rejected')}
              />
            </FilterChipRow>

            {filtered.length === 0 ? (
              <EmptyState
                artwork="ledger"
                title="এই বিভাগে কোনো অনুমোদন অনুরোধ নেই"
                description="কোনো কর্মী বা ম্যানেজার ক্রয় ও মেরামতের অনুরোধ পাঠালে এখানে দেখা যাবে।"
              />
            ) : (
              filtered.map((ap) => {
                const statusTone =
                  ap.status === 'approved' ? 'positive' : ap.status === 'rejected' ? 'danger' : 'warning';
                const statusLabel =
                  ap.status === 'approved' ? 'অনুমোদিত' : ap.status === 'rejected' ? 'বাতিল' : 'অপেক্ষমাণ';

                return (
                  <AppCard key={ap.id} style={styles.apCard}>
                    <View style={styles.apHead}>
                      <View style={styles.apTitleCol}>
                        <AppText variant="bodySm" weight="bold">
                          {ap.titleBn}
                        </AppText>
                        <AppText variant="caption" color={Colours.textSecondary}>
                          {ap.requesterNameBn} · {formatNum(locale, ap.requestDate)}
                        </AppText>
                      </View>
                      <StatusIndicator mode="badge" tone={statusTone} label={statusLabel} />
                    </View>

                    {profile.canSeeFinance && ap.amount !== null ? (
                      <AppCurrency amount={ap.amount} variant="h3" weight="bold" />
                    ) : null}

                    {ap.decidedByBn ? (
                      <AppText variant="caption" color={Colours.textMuted}>
                        সিদ্ধান্ত: {ap.decidedByBn} · {ap.decisionReasonBn || statusLabel}
                      </AppText>
                    ) : null}

                    {ap.status === 'pending' && profile.canApprove ? (
                      <View style={styles.actionRow}>
                        <View style={styles.halfBtn}>
                          <PrimaryButton
                            size="sm"
                            fullWidth
                            title="অনুমোদন দিন"
                            onPress={() => {
                              void handleResolve(ap, 'approved');
                            }}
                          />
                        </View>
                        <View style={styles.halfBtn}>
                          <DestructiveButton
                            size="sm"
                            fullWidth
                            title="প্রত্যাখ্যান"
                            onPress={() => {
                              void handleResolve(ap, 'rejected');
                            }}
                          />
                        </View>
                      </View>
                    ) : null}
                  </AppCard>
                );
              })
            )}
          </ScrollView>
        )}

        <AppModal
          visible={reqOpen}
          onClose={() => setReqOpen(false)}
          title="নতুন অনুমোদন অনুরোধ"
          subtitle="খরচ বা মেরামতের জন্য মালিকের অনুমোদন চান"
          footer={
            <View style={styles.actionRow}>
              <View style={styles.halfBtn}>
                <SecondaryButton title="বাতিল" onPress={() => setReqOpen(false)} />
              </View>
              <View style={styles.halfBtn}>
                <PrimaryButton
                  title="অনুরোধ পাঠান"
                  loading={saving}
                  onPress={() => {
                    void handleCreateRequest();
                  }}
                />
              </View>
            </View>
          }
        >
          <View style={styles.modalForm}>
            <AppInput
              label="অনুরোধের বিষয়"
              required
              value={newTitleBn}
              onChangeText={setNewTitleBn}
              placeholder="উদা: পুকুর ০১ বাঁধ মেরামত ও জাল ক্রয়"
            />
            <NumericInput
              label="আনুমানিক পরিমাণ (ঐচ্ছিক)"
              value={newAmountText}
              onChangeText={setNewAmountText}
              unit="৳"
            />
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
  apCard: {
    gap: Spacing.sm,
  },
  apHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  apTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  halfBtn: {
    flex: 1,
    minWidth: 0,
  },
  modalForm: {
    gap: Spacing.md,
  },
});
