import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { ZodError } from 'zod';
import { Colours, ComponentSizes, IconSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import {
  listExpensesByFarm,
  recordExpense,
  updateExpense,
  voidExpense,
} from '@/repositories/finance-repository';
import { listPondsByFarm } from '@/repositories/pond-repository';
import { listAuditEventsByFarm } from '@/repositories/operations-repository';
import { formatNum } from '@/utils/formatters';
import type { Expense, PaymentStatus } from '@/types/domain';
import {
  AppAlert,
  AppCard,
  AppCurrency,
  AppHeading,
  AppIcon,
  AppInput,
  AppLabel,
  AppModal,
  AppText,
  ContextLockBar,
  DateInput,
  DestructiveButton,
  EmptyState,
  FilterChip,
  FilterChipRow,
  IconButton,
  LoadingState,
  NumericInput,
  PermissionGate,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  StatusIndicator,
  TertiaryButton,
  type SelectOption,
} from '@/components';

const EXPENSE_CATEGORIES: SelectOption<string>[] = [
  { value: 'চুন ও পানি পরিচর্যা', label: 'চুন ও পানি পরিচর্যা' },
  { value: 'পোনা ক্রয়', label: 'পোনা ক্রয়' },
  { value: 'বিদ্যুৎ ও এরেশন', label: 'বিদ্যুৎ ও এরেশন' },
  { value: 'শ্রমিক মজুরি', label: 'শ্রমিক মজুরি' },
  { value: 'চুন ও ওষুধ', label: 'চুন ও ওষুধ' },
  { value: 'যন্ত্রপাতি ও জাল মেরামত', label: 'যন্ত্রপাতি ও জাল মেরামত' },
  { value: 'পরিবহন ও বাজার খরচ', label: 'পরিবহন ও বাজার খরচ' },
  { value: 'অন্যান্য খামার খরচ', label: 'অন্যান্য খামার খরচ' },
];

const PAYMENT_STATUS_OPTIONS: SelectOption<PaymentStatus>[] = [
  { value: 'paid', label: 'নগদ পরিশোধিত' },
  { value: 'partial', label: 'আংশিক পরিশোধ' },
  { value: 'due', label: 'বাকি আছে (Due)' },
];

type LedgerViewTab = 'all' | 'active' | 'voided' | 'audit';

export default function ExpensesRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const {
    role,
    locale,
    profile,
    selectedFarmId,
    selectedPondId,
    selectedCycleId,
  } = useAppContext();

  const [scopeMode, setScopeMode] = useState<'pond' | 'farm'>('pond');
  const [categoryBn, setCategoryBn] = useState('চুন ও পানি পরিচর্যা');
  const [amountText, setAmountText] = useState('4500');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [expenseDate, setExpenseDate] = useState('2026-12-17');
  const [paymentDate, setPaymentDate] = useState('2026-12-17');
  const [supplierBn, setSupplierBn] = useState('');
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [notesBn, setNotesBn] = useState('');
  const [correctionReasonBn, setCorrectionReasonBn] = useState('');
  const [showOptional, setShowOptional] = useState(false);

  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [voidTarget, setVoidTarget] = useState<Expense | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState('');

  const [ledgerTab, setLedgerTab] = useState<LedgerViewTab>('all');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ['expenses', selectedFarmId, role],
    enabled: profile.canSeeFinance,
    queryFn: () => listExpensesByFarm(db, selectedFarmId, role),
  });

  const { data: ponds = [] } = useQuery({
    queryKey: ['ponds', selectedFarmId, role],
    queryFn: () => listPondsByFarm(db, selectedFarmId, role),
  });

  const { data: auditEvents = [] } = useQuery({
    queryKey: ['audit-events', selectedFarmId],
    enabled: profile.canSeeFinance,
    queryFn: () => listAuditEventsByFarm(db, selectedFarmId),
  });

  const pondNameById = useMemo(
    () => new Map(ponds.map((p) => [p.id, p.nameBn])),
    [ponds]
  );

  const expenseAudits = useMemo(
    () => auditEvents.filter((a) => a.entityType === 'EXPENSE'),
    [auditEvents]
  );

  const filteredExpenses = useMemo(() => {
    if (ledgerTab === 'active') return expenses.filter((e) => !e.voided);
    if (ledgerTab === 'voided') return expenses.filter((e) => e.voided);
    return expenses;
  }, [expenses, ledgerTab]);

  const invalidateFinance = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['expenses'] }),
      queryClient.invalidateQueries({ queryKey: ['audit-events', selectedFarmId] }),
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] }),
      queryClient.invalidateQueries({ queryKey: ['pond-entries'] }),
    ]);
  };

  const resetForm = () => {
    setEditingExpense(null);
    setCategoryBn('চুন ও পানি পরিচর্যা');
    setAmountText('4500');
    setPaymentStatus('paid');
    setExpenseDate('2026-12-17');
    setPaymentDate('2026-12-17');
    setSupplierBn('');
    setReceiptUri(null);
    setNotesBn('');
    setCorrectionReasonBn('');
  };

  const startEdit = (ex: Expense) => {
    setErrorMsg('');
    setSavedNotice('');
    setEditingExpense(ex);
    setScopeMode(ex.pondId ? 'pond' : 'farm');
    setCategoryBn(ex.categoryBn);
    setAmountText(String(ex.amount));
    setPaymentStatus(ex.paymentStatus);
    setExpenseDate(ex.expenseDate);
    setPaymentDate(ex.paymentDate || ex.expenseDate);
    setSupplierBn(ex.supplierBn || '');
    setReceiptUri(ex.receiptUri);
    setNotesBn(ex.notesBn || '');
    setCorrectionReasonBn('');
    setShowOptional(true);
  };

  const handleSave = async () => {
    setErrorMsg('');
    setSavedNotice('');
    const amountNum = Number(amountText) || 0;
    if (amountNum <= 0) {
      setErrorMsg('টাকার পরিমাণ ০-এর বেশি হতে হবে।');
      return;
    }
    if (editingExpense && correctionReasonBn.trim().length < 3) {
      setErrorMsg('সংশোধনের সুনির্দিষ্ট কারণ লিখুন (কমপক্ষে ৩ অক্ষর)।');
      return;
    }

    const assocPondId =
      scopeMode === 'pond' ? editingExpense?.pondId ?? selectedPondId ?? null : null;
    const assocCycleId =
      scopeMode === 'pond' ? editingExpense?.cycleId ?? selectedCycleId ?? null : null;

    setSaving(true);
    try {
      if (editingExpense) {
        await updateExpense(db, role, editingExpense.id, {
          pondId: assocPondId,
          cycleId: assocCycleId,
          categoryBn,
          amount: amountNum,
          expenseDate,
          paymentDate: paymentStatus === 'paid' ? paymentDate || expenseDate : null,
          supplierBn: supplierBn.trim(),
          paymentStatus,
          receiptUri,
          notesBn: notesBn.trim(),
          correctionReasonBn: correctionReasonBn.trim(),
          actorId: `role-${profile.id}`,
          actorNameBn: profile.nameBn,
        });
        await invalidateFinance();
        resetForm();
        setSavedNotice('খরচ সংশোধন ও অডিট লগ সংরক্ষিত হয়েছে।');
      } else {
        await recordExpense(db, role, {
          farmId: selectedFarmId,
          pondId: assocPondId,
          cycleId: assocCycleId,
          categoryBn,
          amount: amountNum,
          expenseDate,
          paymentDate: paymentStatus === 'paid' ? paymentDate || expenseDate : null,
          supplierBn: supplierBn.trim(),
          paymentStatus,
          isInventoryPurchase: false,
          receiptUri,
          notesBn: notesBn.trim(),
          createdById: `role-${profile.id}`,
          createdByBn: profile.nameBn,
        });
        await invalidateFinance();
        setNotesBn('');
        setSupplierBn('');
        setReceiptUri(null);
        setSavedNotice('নতুন খরচ নিরাপদে সংরক্ষিত হয়েছে।');
      }
    } catch (err) {
      if (err instanceof ZodError) {
        setErrorMsg(err.issues[0]?.message ?? 'তথ্যের মান সঠিক নয়');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'সংরক্ষণে সমস্যা হয়েছে');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmVoid = async () => {
    if (!voidTarget) return;
    if (voidReason.trim().length < 3) {
      setVoidError('বাতিল (Void) করার সুনির্দিষ্ট কারণ লিখুন');
      return;
    }
    setVoidError('');
    setSaving(true);
    try {
      await voidExpense(db, role, {
        expenseId: voidTarget.id,
        actorId: `role-${profile.id}`,
        actorNameBn: profile.nameBn,
        reasonBn: voidReason.trim(),
      });
      await invalidateFinance();
      if (editingExpense?.id === voidTarget.id) {
        resetForm();
      }
      setVoidTarget(null);
      setVoidReason('');
      setSavedNotice('খরচটি অডিট কারণসহ বাতিল (Void) চিহ্নিত করা হয়েছে।');
    } catch (err) {
      setVoidError(err instanceof Error ? err.message : 'বাতিল করতে সমস্যা হয়েছে');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PermissionGate routeKey="finance/expenses">
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <View style={styles.topbar}>
          <IconButton
            icon="chevronLeft"
            variant="ghost"
            accessibilityLabel={locale === 'en' ? 'Back' : 'পিছনে যান'}
            onPress={() => router.back()}
          />
          <AppHeading level="h2" style={styles.topbarTitle}>
            {locale === 'en' ? 'Expense Management' : 'খরচ ব্যবস্থাপনা'}
          </AppHeading>
          <StatusIndicator mode="sync" style={styles.topbarSync} />
        </View>

        {isLoading ? (
          <LoadingState message="খরচের খাতা লোড হচ্ছে..." />
        ) : (
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            <ContextLockBar />

            {/* Farm vs Pond/Cycle Association Switch */}
            <View style={styles.scopeWrap}>
              <AppLabel compact>খরচের আওতা (খামার / পুকুর ও চক্র)</AppLabel>
              <FilterChipRow>
                <FilterChip
                  label={`নির্বাচিত পুকুর (${pondNameById.get(selectedPondId) ?? 'পুকুর'})`}
                  selected={scopeMode === 'pond'}
                  onPress={() => setScopeMode('pond')}
                />
                <FilterChip
                  label="সকল পুকুর (খামার সাধারণ)"
                  selected={scopeMode === 'farm'}
                  onPress={() => setScopeMode('farm')}
                />
              </FilterChipRow>
            </View>

            {editingExpense ? (
              <View style={styles.editBanner}>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodySm" weight="bold" color={Colours.forestText}>
                    সংশোধন মোড: {editingExpense.categoryBn}
                  </AppText>
                  <AppText variant="caption" color={Colours.textSecondary}>
                    পূর্বের তথ্য অডিট ইতিহাসে সংরক্ষিত থাকবে
                  </AppText>
                </View>
                <TertiaryButton appearance="soft" size="sm" title="বাতিল" onPress={resetForm} />
              </View>
            ) : null}

            {savedNotice ? (
              <AppAlert variant="info" title="সফল" body={savedNotice} />
            ) : null}
            {errorMsg ? (
              <AppAlert variant="danger" title="খরচ ত্রুটি" body={errorMsg} />
            ) : null}

            {/* Create / Edit Expense Form Card */}
            <AppCard style={styles.formCard}>
              <SelectInput
                label="খরচের খাত"
                required
                value={categoryBn}
                options={EXPENSE_CATEGORIES}
                onSelect={setCategoryBn}
                helperText="মজুদের খাদ্য (ফিড) ব্যাগ ক্রয় 'খাদ্য মজুদ (S10)' থেকে যোগ করুন যাতে দুইবার গণনা না হয়।"
              />

              <NumericInput
                label="টাকার পরিমাণ"
                required
                value={amountText}
                onChangeText={setAmountText}
                unit="৳ BDT"
              />

              <View style={styles.twoCol}>
                <View style={styles.colPayStatus}>
                  <SelectInput
                    label="পরিশোধের অবস্থা"
                    value={paymentStatus}
                    options={PAYMENT_STATUS_OPTIONS}
                    onSelect={setPaymentStatus}
                  />
                </View>
                <View style={styles.colDate}>
                  <DateInput
                    label="তারিখ"
                    value={expenseDate}
                    onChange={setExpenseDate}
                  />
                </View>
              </View>

              {editingExpense ? (
                <AppInput
                  label="সংশোধনের কারণ (অডিট নোট)"
                  required
                  value={correctionReasonBn}
                  onChangeText={setCorrectionReasonBn}
                  placeholder="যেমন: রশিদ অনুযায়ী প্রকৃত টাকার অঙ্ক সংশোধন"
                />
              ) : null}

              <Pressable
                onPress={() => setShowOptional((v) => !v)}
                style={styles.disclosureBtn}
                accessibilityRole="button"
              >
                <AppText variant="bodySm" weight="bold" color={Colours.deepTeal}>
                  {showOptional
                    ? 'ঐচ্ছিক তথ্য লুকান'
                    : 'আরও তথ্য যোগ করুন (ঐচ্ছিক)'}
                </AppText>
                <View style={showOptional ? { transform: [{ rotate: '180deg' }] } : undefined}>
                  <AppIcon
                    name="chevronDown"
                    size={IconSizes.md}
                    color={Colours.deepTeal}
                  />
                </View>
              </Pressable>

              {showOptional ? (
                <View style={styles.optionalSection}>
                  <AppInput
                    label="দোকান / সরবরাহকারী"
                    value={supplierBn}
                    onChangeText={setSupplierBn}
                    placeholder="যেমন: ত্রিশাল ফিশ কেয়ার"
                  />
                  {paymentStatus === 'paid' ? (
                    <DateInput
                      label="পরিশোধের তারিখ"
                      value={paymentDate}
                      onChange={setPaymentDate}
                    />
                  ) : null}
                  <Pressable
                    onPress={() =>
                      setReceiptUri((p) => (p ? null : 'local://expense-voucher.jpg'))
                    }
                    style={[styles.uploadBox, Boolean(receiptUri) && styles.uploadBoxActive]}
                  >
                    <AppIcon
                      name={receiptUri ? 'check' : 'camera'}
                      size={IconSizes.md}
                      color={Colours.deepTeal}
                    />
                    <AppText variant="bodySm" weight="semibold" color={Colours.forestText}>
                      {receiptUri
                        ? 'ভাউচার / রশিদ সংযুক্ত হয়েছে'
                        : 'ভাউচার / রশিদের ছবি দিন'}
                    </AppText>
                  </Pressable>
                  <AppInput
                    label="নোট"
                    value={notesBn}
                    onChangeText={setNotesBn}
                    placeholder="প্রয়োজনীয় বিবরণ লিখুন"
                  />
                </View>
              ) : null}

              <PrimaryButton
                title={editingExpense ? 'সংশোধন সংরক্ষণ করুন' : 'খরচ সংরক্ষণ করুন'}
                leftIcon="check"
                loading={saving}
                onPress={() => {
                  void handleSave();
                }}
              />
            </AppCard>

            {/* Immutable Audit-Safe Ledger Header */}
            <View style={styles.ledgerHead}>
              <View style={styles.ledgerTitleRow}>
                <AppHeading level="h3">খরচের খাতা (অডিট সুরক্ষিত)</AppHeading>
                <StatusIndicator mode="badge" tone="neutral" label="নীরবে মোছা যায় না" />
              </View>
              <FilterChipRow>
                <FilterChip
                  label={`সকল (${formatNum(locale, expenses.length)})`}
                  selected={ledgerTab === 'all'}
                  onPress={() => setLedgerTab('all')}
                />
                <FilterChip
                  label={`সক্রিয় (${formatNum(locale, expenses.filter((e) => !e.voided).length)})`}
                  selected={ledgerTab === 'active'}
                  onPress={() => setLedgerTab('active')}
                />
                <FilterChip
                  label={`বাতিল (${formatNum(locale, expenses.filter((e) => e.voided).length)})`}
                  selected={ledgerTab === 'voided'}
                  onPress={() => setLedgerTab('voided')}
                />
                <FilterChip
                  label={`অডিট ইতিহাস (${formatNum(locale, expenseAudits.length)})`}
                  selected={ledgerTab === 'audit'}
                  onPress={() => setLedgerTab('audit')}
                />
              </FilterChipRow>
            </View>

            {ledgerTab === 'audit' ? (
              expenseAudits.length === 0 ? (
                <EmptyState
                  artwork="ledger"
                  title="খরচের কোনো অডিট ইতিহাস নেই"
                  description="নতুন খরচ, সংশোধন বা বাতিল করলে সম্পূর্ণ অডিট ইতিহাস এখানে জমা হবে।"
                />
              ) : (
                expenseAudits.map((au) => (
                  <AppCard key={au.id}>
                    <View style={styles.auditRow}>
                      <AppText variant="bodySm" weight="bold">
                        {au.actionBn}
                      </AppText>
                      <AppText variant="caption" color={Colours.textSecondary}>
                        {formatNum(locale, au.createdAt.slice(0, 10))}
                      </AppText>
                    </View>
                    <AppText variant="caption" color={Colours.textSecondary}>
                      কারণ: {au.reasonBn} · সম্পাদনাকারী: {au.actorNameBn}
                    </AppText>
                  </AppCard>
                ))
              )
            ) : filteredExpenses.length === 0 ? (
              <EmptyState
                artwork="ledger"
                title="এই ফিল্টারে কোনো খরচ নেই"
                description="নতুন খরচ যোগ করুন অথবা অন্য ফিল্টার নির্বাচন করুন।"
              />
            ) : (
              filteredExpenses.map((ex) => {
                const pondLabel = ex.pondId
                  ? pondNameById.get(ex.pondId) ?? ex.pondId
                  : 'সকল পুকুর';
                return (
                  <AppCard
                    key={ex.id}
                    style={ex.voided ? styles.voidedCard : undefined}
                  >
                    <View style={styles.expRow}>
                      <View style={styles.expLeft}>
                        <AppText
                          variant="bodySm"
                          weight="bold"
                          style={ex.voided ? styles.strikeText : undefined}
                        >
                          {ex.categoryBn}
                        </AppText>
                        <AppText variant="caption" color={Colours.textSecondary}>
                          {formatNum(locale, ex.expenseDate)} · {pondLabel}
                          {ex.supplierBn ? ` · ${ex.supplierBn}` : ''}
                        </AppText>
                        {ex.receiptUri ? (
                          <AppText variant="micro" weight="semibold" color={Colours.deepTeal}>
                            রশিদ সংযুক্ত · v{ex.version}
                          </AppText>
                        ) : null}
                        {ex.voided && ex.voidReasonBn ? (
                          <AppText variant="caption" color={Colours.error}>
                            বাতিলের কারণ: {ex.voidReasonBn} ({ex.voidedByBn})
                          </AppText>
                        ) : null}
                      </View>
                      <View style={styles.expRight}>
                        <AppCurrency
                          amount={ex.amount}
                          variant="bodySm"
                          weight="bold"
                          color={ex.voided ? Colours.textSecondary : Colours.textPrimary}
                          style={ex.voided ? styles.strikeText : undefined}
                        />
                        {ex.voided ? (
                          <StatusIndicator mode="badge" tone="danger" label="বাতিলকৃত" />
                        ) : (
                          <View style={styles.expActionRow}>
                            <TertiaryButton
                              appearance="link"
                              size="sm"
                              title="সংশোধন"
                              onPress={() => startEdit(ex)}
                            />
                            <TertiaryButton
                              appearance="link"
                              size="sm"
                              title="বাতিল"
                              onPress={() => {
                                setVoidError('');
                                setVoidReason('');
                                setVoidTarget(ex);
                              }}
                            />
                          </View>
                        )}
                      </View>
                    </View>
                  </AppCard>
                );
              })
            )}
          </ScrollView>
        )}

        {/* Void Confirmation Modal */}
        <AppModal
          visible={Boolean(voidTarget)}
          onClose={() => setVoidTarget(null)}
          title="খরচ বাতিল (Void) নিশ্চিতকরণ"
          subtitle="অডিট নিয়ম অনুযায়ী কোনো আর্থিক খরচ মুছে ফেলা হয় না; এটি স্থায়ীভাবে বাতিলকৃত হিসেবে চিহ্নিত থাকবে।"
          footer={
            <View style={styles.twoCol}>
              <SecondaryButton
                title="ফিরে যান"
                onPress={() => setVoidTarget(null)}
                style={styles.colHalf}
              />
              <DestructiveButton
                title="বাতিল নিশ্চিত করুন"
                loading={saving}
                onPress={() => {
                  void handleConfirmVoid();
                }}
                style={styles.colHalf}
              />
            </View>
          }
        >
          <View style={{ gap: Spacing.md }}>
            {voidError ? <AppAlert variant="danger" title="ত্রুটি" body={voidError} /> : null}
            <AppText variant="bodySm" color={Colours.forestText}>
              {voidTarget?.categoryBn} — ৳{formatNum(locale, voidTarget?.amount ?? 0)}
            </AppText>
            <AppInput
              label="বাতিলের সুনির্দিষ্ট কারণ"
              required
              value={voidReason}
              onChangeText={setVoidReason}
              placeholder="যেমন: ভুলবশত দুইবার এন্ট্রি হয়েছে"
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
  },
  topbarSync: {
    alignSelf: 'center',
  },
  body: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  scopeWrap: {
    gap: Spacing.xs,
  },
  editBanner: {
    backgroundColor: Colours.paleGreen,
    borderWidth: 1,
    borderColor: '#C5E1D6',
    borderRadius: Radii.md,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  formCard: {
    gap: Spacing.md,
  },
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  colHalf: {
    flex: 1,
    minWidth: 0,
  },
  colPayStatus: {
    flex: 1.18,
    minWidth: 0,
  },
  colDate: {
    flex: 0.9,
    minWidth: 0,
  },
  disclosureBtn: {
    minHeight: 46,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colours.borderStrong,
    backgroundColor: Colours.softSurface,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionalSection: {
    gap: Spacing.md,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colours.border,
  },
  uploadBox: {
    minHeight: 48,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colours.borderStrong,
    borderRadius: Radii.md,
    backgroundColor: Colours.bgMain,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  uploadBoxActive: {
    borderColor: Colours.deepTeal,
    backgroundColor: Colours.paleGreen,
    borderStyle: 'solid',
  },
  ledgerHead: {
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  ledgerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  auditRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  voidedCard: {
    opacity: 0.68,
    backgroundColor: Colours.softSurface,
  },
  expRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  expLeft: {
    flex: 1,
    gap: 2,
  },
  expRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  expActionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  strikeText: {
    textDecorationLine: 'line-through',
  },
});
