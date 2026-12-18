import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { ZodError } from 'zod';
import { Colours, ComponentSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import {
  listPaymentsBySale,
  listSalesByFarm,
  recordSalePayment,
} from '@/repositories/finance-repository';
import { formatNum } from '@/utils/formatters';
import type { PaymentMethod } from '@/types/domain';
import {
  AppAlert,
  AppCard,
  AppCurrency,
  AppHeading,
  AppInput,
  AppLabel,
  AppText,
  DateInput,
  EmptyState,
  FarmSelector,
  FilterChip,
  FilterChipRow,
  IconButton,
  LoadingState,
  NumericInput,
  PermissionGate,
  PrimaryButton,
  SelectInput,
  StatusIndicator,
  type SelectOption,
} from '@/components';

const METHOD_OPTIONS: SelectOption<PaymentMethod>[] = [
  { value: 'cash', label: 'নগদ (Cash)' },
  { value: 'bkash', label: 'বিকাশ (bKash)' },
  { value: 'nagad', label: 'নগদ (Nagad)' },
  { value: 'bank', label: 'ব্যাংক ট্রান্সফার' },
  { value: 'other', label: 'অন্যান্য' },
];

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'নগদ',
  bkash: 'বিকাশ',
  nagad: 'নগদ (Nagad)',
  bank: 'ব্যাংক',
  other: 'অন্যান্য',
};

export default function PaymentsRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { role, locale, profile, selectedFarmId } = useAppContext();

  const [selectedSaleId, setSelectedSaleId] = useState<string>('');
  const [amountText, setAmountText] = useState<string>('12000');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [referenceNo, setReferenceNo] = useState<string>('রশিদ #৪১২');
  const [paymentDate, setPaymentDate] = useState<string>('2026-12-17');
  const [notesBn, setNotesBn] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const { data: allSales = [], isLoading: loadingSales } = useQuery({
    queryKey: ['sales', selectedFarmId, role],
    enabled: profile.canSeeFinance,
    queryFn: () => listSalesByFarm(db, selectedFarmId, role),
  });

  const activeSales = useMemo(
    () =>
      allSales
        .filter((s) => !s.voided)
        .sort((a, b) => Number(b.dueAmount > 0) - Number(a.dueAmount > 0)),
    [allSales]
  );

  const selectedSale = useMemo(
    () =>
      activeSales.find((s) => s.id === selectedSaleId) ?? activeSales[0] ?? null,
    [activeSales, selectedSaleId]
  );

  const { data: salePayments = [] } = useQuery({
    queryKey: ['payments', selectedSale?.id ?? '', role],
    enabled: Boolean(selectedSale?.id) && profile.canSeeFinance,
    queryFn: () => listPaymentsBySale(db, selectedSale!.id, role),
  });

  const totalFarmReceivables = useMemo(
    () => activeSales.reduce((s, x) => s + Number(x.dueAmount || 0), 0),
    [activeSales]
  );

  const handleSelectSale = (saleId: string) => {
    setSelectedSaleId(saleId);
    setErrorMsg('');
    setSavedNotice('');
    const target = activeSales.find((s) => s.id === saleId);
    if (target && target.dueAmount > 0) {
      setAmountText(String(target.dueAmount));
    }
  };

  const handleRecordPayment = async () => {
    if (!selectedSale) return;
    setErrorMsg('');
    setSavedNotice('');

    const payAmount = Number(amountText) || 0;
    if (payAmount <= 0) {
      setErrorMsg('পেমেন্টের পরিমাণ ০-এর বেশি হতে হবে।');
      return;
    }
    if (selectedSale.dueAmount <= 0) {
      setErrorMsg('এই বিক্রয়ের সম্পূর্ণ টাকা ইতিমধ্যেই পরিশোধিত হয়েছে।');
      return;
    }

    setSaving(true);
    try {
      const res = await recordSalePayment(db, role, {
        farmId: selectedFarmId,
        saleId: selectedSale.id,
        amount: payAmount,
        paymentDate,
        method,
        referenceNo: referenceNo.trim(),
        notesBn: notesBn.trim(),
        recordedById: `role-${profile.id}`,
        recordedByBn: profile.nameBn,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: ['payments'] }),
        queryClient.invalidateQueries({ queryKey: ['finance-summary'] }),
      ]);
      setNotesBn('');
      setAmountText(
        res.updatedSale.dueAmount > 0 ? String(res.updatedSale.dueAmount) : '0'
      );
      setSavedNotice(
        `পেমেন্ট ৳${formatNum(locale, res.payment.amount)} জমা হয়েছে — অবশিষ্ট বকেয়া: ৳${formatNum(
          locale,
          res.updatedSale.dueAmount
        )}`
      );
    } catch (err) {
      if (err instanceof ZodError) {
        setErrorMsg(err.issues[0]?.message ?? 'তথ্যের মান সঠিক নয়');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'পেমেন্ট সংরক্ষণে সমস্যা হয়েছে');
      }
    } finally {
      setSaving(false);
    }
  };

  const saleStatusLabel = selectedSale
    ? selectedSale.dueAmount <= 0
      ? 'পরিশোধিত'
      : selectedSale.receivedAmount > 0
      ? 'আংশিক আদায়'
      : 'সম্পূর্ণ বাকি'
    : '';

  return (
    <PermissionGate routeKey="finance/payments">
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
            {locale === 'en' ? 'Payments & Receivables' : 'পেমেন্ট ও বকেয়া হিসাব'}
          </AppHeading>
          <StatusIndicator mode="sync" style={styles.topbarSync} />
        </View>

        {loadingSales ? (
          <LoadingState message="ক্রেতা বকেয়া ও পেমেন্ট খাতা লোড হচ্ছে..." />
        ) : (
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            <FarmSelector />

            {activeSales.length === 0 ? (
              <EmptyState
                artwork="ledger"
                title="এই খামারে এখনো কোনো বিক্রয় নেই"
                description="প্রথমে 'মাছ আহরণ ও বিক্রি' স্ক্রিন থেকে একটি বিক্রয় যোগ করলে এখানে বকেয়া ও কিস্তি আদায় দেখা যাবে।"
                actionLabel="বিক্রি লিখুন"
                onAction={() => router.push('/finance/harvest')}
              />
            ) : (
              <>
                {/* Receivable Buyer Selector */}
                <View style={styles.buyerSelectorWrap}>
                  <View style={styles.buyerHeaderRow}>
                    <AppLabel compact>ক্রেতা / বিক্রয় হিসাব নির্বাচন করুন</AppLabel>
                    <AppText variant="caption" weight="bold" color="#9B6A12">
                      মোট খামারে বকেয়া: ৳{formatNum(locale, totalFarmReceivables)}
                    </AppText>
                  </View>
                  <FilterChipRow>
                    {activeSales.map((s) => (
                      <FilterChip
                        key={s.id}
                        label={`${s.buyerNameBn.split(',')[0]} (বকেয়া ৳${formatNum(
                          locale,
                          s.dueAmount
                        )})`}
                        selected={selectedSale?.id === s.id}
                        onPress={() => handleSelectSale(s.id)}
                      />
                    ))}
                  </FilterChipRow>
                </View>

                {/* Highlight Receivable Summary Card */}
                {selectedSale ? (
                  <View style={styles.heroCard}>
                    <View style={styles.heroTop}>
                      <View style={{ flex: 1 }}>
                        <AppText variant="caption" color="rgba(255,255,255,0.85)">
                          {selectedSale.buyerNameBn} · #{selectedSale.id.toUpperCase()}
                        </AppText>
                        <AppText variant="caption" color="rgba(255,255,255,0.75)">
                          {formatNum(locale, selectedSale.saleDate)} ·{' '}
                          {selectedSale.speciesBn} ({formatNum(locale, selectedSale.weightKg)}{' '}
                          কেজি)
                        </AppText>
                      </View>
                      <View style={styles.heroBadge}>
                        <AppText variant="micro" weight="bold" color="#FFFFFF">
                          {saleStatusLabel}
                        </AppText>
                      </View>
                    </View>

                    <View style={styles.heroDivider} />

                    <View style={styles.heroKpiRow}>
                      <View style={styles.heroCol}>
                        <AppText variant="micro" color="rgba(255,255,255,0.8)">
                          মোট বিক্রি
                        </AppText>
                        <AppText variant="h3" weight="bold" color="#FFFFFF">
                          ৳{formatNum(locale, selectedSale.netTotal)}
                        </AppText>
                      </View>
                      <View style={styles.heroCol}>
                        <AppText variant="micro" color="rgba(255,255,255,0.8)">
                          নগদ আদায়
                        </AppText>
                        <AppText variant="h3" weight="bold" color="#FFFFFF">
                          ৳{formatNum(locale, selectedSale.receivedAmount)}
                        </AppText>
                      </View>
                      <View style={styles.heroCol}>
                        <AppText variant="micro" color="#FBF4E6">
                          বকেয়া পাওনা
                        </AppText>
                        <AppText variant="h3" weight="bold" color="#FBF4E6">
                          ৳{formatNum(locale, selectedSale.dueAmount)}
                        </AppText>
                      </View>
                    </View>
                  </View>
                ) : null}

                {savedNotice ? (
                  <AppAlert variant="info" title="পেমেন্ট সংরক্ষিত" body={savedNotice} />
                ) : null}
                {errorMsg ? (
                  <AppAlert variant="danger" title="পেমেন্ট ত্রুটি" body={errorMsg} />
                ) : null}

                {/* Partial Payment Entry Card */}
                {selectedSale && selectedSale.dueAmount > 0 ? (
                  <AppCard style={styles.formCard}>
                    <View style={styles.cardHeadRow}>
                      <AppHeading level="h3">আংশিক পেমেন্ট গ্রহণ করুন</AppHeading>
                      <FilterChipRow>
                        <FilterChip
                          label="সম্পূর্ণ বকেয়া"
                          selected={Number(amountText) === selectedSale.dueAmount}
                          onPress={() => setAmountText(String(selectedSale.dueAmount))}
                        />
                        <FilterChip
                          label="অর্ধেক"
                          selected={
                            Number(amountText) ===
                            Math.round(selectedSale.dueAmount / 2)
                          }
                          onPress={() =>
                            setAmountText(String(Math.round(selectedSale.dueAmount / 2)))
                          }
                        />
                      </FilterChipRow>
                    </View>

                    <NumericInput
                      label="জমা টাকা"
                      required
                      value={amountText}
                      onChangeText={setAmountText}
                      unit="৳"
                    />

                    <View style={styles.twoCol}>
                      <View style={styles.colHalf}>
                        <SelectInput
                          label="পেমেন্ট মাধ্যম"
                          value={method}
                          options={METHOD_OPTIONS}
                          onSelect={setMethod}
                        />
                      </View>
                      <View style={styles.colHalf}>
                        <AppInput
                          label="রশিদ / রেফারেন্স"
                          value={referenceNo}
                          onChangeText={setReferenceNo}
                          placeholder="রশিদ #৪১২"
                        />
                      </View>
                    </View>

                    <View style={styles.twoCol}>
                      <View style={styles.colHalf}>
                        <DateInput
                          label="জমার তারিখ"
                          value={paymentDate}
                          onChange={setPaymentDate}
                        />
                      </View>
                      <View style={styles.colHalf}>
                        <AppInput
                          label="নোট (ঐচ্ছিক)"
                          value={notesBn}
                          onChangeText={setNotesBn}
                          placeholder="বকেয়া কিস্তি"
                        />
                      </View>
                    </View>

                    <PrimaryButton
                      title="পেমেন্ট জমা লিখুন"
                      leftIcon="check"
                      loading={saving}
                      onPress={() => {
                        void handleRecordPayment();
                      }}
                    />
                  </AppCard>
                ) : selectedSale ? (
                  <AppAlert
                    variant="info"
                    icon="check"
                    title="সম্পূর্ণ টাকা পরিশোধিত"
                    body={`${selectedSale.buyerNameBn}-এর কাছে আর কোনো বকেয়া পাওনা নেই।`}
                  />
                ) : null}

                {/* Payment Installment History */}
                <AppHeading level="h3">
                  আদায়কৃত কিস্তির ইতিহাস ({formatNum(locale, salePayments.length)})
                </AppHeading>
                {salePayments.length === 0 ? (
                  <EmptyState
                    artwork="ledger"
                    title="এই বিক্রয়ে এখনো কোনো কিস্তি জমা হয়নি"
                    description="উপরের ফর্ম থেকে নগদ, বিকাশ বা ব্যাংক জমা রেকর্ড করুন।"
                  />
                ) : (
                  <AppCard style={styles.historyCard}>
                    {salePayments.map((p, idx) => (
                      <View
                        key={p.id}
                        style={[styles.payRow, idx > 0 && styles.payRowBorder]}
                      >
                        <View style={styles.payLeft}>
                          <AppText variant="bodySm" weight="bold">
                            {formatNum(locale, p.paymentDate)} ·{' '}
                            {METHOD_LABELS[p.method] ?? p.method}
                          </AppText>
                          <AppText variant="caption" color={Colours.textSecondary}>
                            {p.referenceNo || 'রেফারেন্স নেই'}
                            {p.notesBn ? ` · ${p.notesBn}` : ''} · {p.recordedByBn}
                          </AppText>
                        </View>
                        <AppCurrency
                          amount={p.amount}
                          variant="bodySm"
                          weight="bold"
                          tone="profit"
                        />
                      </View>
                    ))}
                  </AppCard>
                )}
              </>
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
  },
  topbarSync: {
    alignSelf: 'center',
  },
  body: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  buyerSelectorWrap: {
    gap: Spacing.xs,
  },
  buyerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  heroCard: {
    backgroundColor: Colours.deepTeal,
    borderRadius: Radii.xl,
    borderCurve: 'continuous',
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  heroBadge: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  heroDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  heroKpiRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  heroCol: {
    flex: 1,
    gap: 2,
  },
  formCard: {
    gap: Spacing.md,
  },
  cardHeadRow: {
    gap: Spacing.xs,
  },
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  colHalf: {
    flex: 1,
    minWidth: 0,
  },
  historyCard: {
    gap: 0,
  },
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  payRowBorder: {
    borderTopWidth: 1,
    borderTopColor: Colours.border,
  },
  payLeft: {
    flex: 1,
    gap: 2,
  },
});
