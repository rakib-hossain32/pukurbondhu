import React, { useEffect, useMemo, useState } from 'react';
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
  listCyclesByPond,
  listSpecies,
} from '@/repositories/pond-repository';
import {
  listHarvestsByFarm,
  listSalesByFarm,
  recordHarvestAndSale,
} from '@/repositories/finance-repository';
import { formatNum } from '@/utils/formatters';
import type { HarvestType, PaymentMethod } from '@/types/domain';
import {
  AppAlert,
  AppCard,
  AppCurrency,
  AppHeading,
  AppIcon,
  AppInput,
  AppTabs,
  AppText,
  ContextLockBar,
  DateInput,
  EmptyState,
  IconButton,
  LoadingState,
  NumericInput,
  PermissionGate,
  PrimaryButton,
  SelectInput,
  StatusIndicator,
  TertiaryButton,
  type SelectOption,
} from '@/components';

const PAYMENT_METHOD_OPTIONS: SelectOption<PaymentMethod>[] = [
  { value: 'cash', label: 'নগদ (Cash)' },
  { value: 'bank', label: 'ব্যাংক ট্রান্সফার' },
  { value: 'bkash', label: 'বিকাশ (bKash)' },
  { value: 'nagad', label: 'নগদ (Nagad)' },
];

export default function HarvestRoute() {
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

  const [harvestType, setHarvestType] = useState<HarvestType>('PARTIAL');
  const [speciesBn, setSpeciesBn] = useState('পাঙ্গাস');
  const [weightKgText, setWeightKgText] = useState('980');
  const [pricePerKgText, setPricePerKgText] = useState('195');
  const [fishCountText, setFishCountText] = useState('820');
  const [deductionsText, setDeductionsText] = useState('6100');
  const [buyerNameBn, setBuyerNameBn] = useState('হাজী ফিশ আড়ৎ, ময়মনসিংহ');
  const [buyerPhone, setBuyerPhone] = useState('01711889900');
  const [harvestDate, setHarvestDate] = useState('2026-12-17');
  const [initialPaymentText, setInitialPaymentText] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [referenceNo, setReferenceNo] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-30');
  const [closeCycleOnFinal, setCloseCycleOnFinal] = useState(false);
  const [notesBn, setNotesBn] = useState('');
  const [showOptional, setShowOptional] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const { data: speciesCatalog = [] } = useQuery({
    queryKey: ['species-catalog'],
    queryFn: () => listSpecies(db),
  });

  const { data: cycles = [] } = useQuery({
    queryKey: ['cycles', selectedPondId],
    enabled: Boolean(selectedPondId),
    queryFn: () => listCyclesByPond(db, selectedPondId),
  });

  const activeCycle = useMemo(() => {
    const chosen = cycles.find((c) => c.id === selectedCycleId);
    if (chosen && chosen.status === 'ACTIVE') return chosen;
    return cycles.find((c) => c.status === 'ACTIVE') ?? cycles[0] ?? null;
  }, [cycles, selectedCycleId]);

  const effectiveCycleId = activeCycle?.id ?? '';

  useEffect(() => {
    if (activeCycle?.speciesBn) {
      setSpeciesBn(activeCycle.speciesBn);
    }
  }, [activeCycle?.speciesBn]);

  const { data: harvests = [], isLoading: loadingHarvests } = useQuery({
    queryKey: ['harvests-farm', selectedFarmId, role],
    enabled: profile.canSeeFinance,
    queryFn: () => listHarvestsByFarm(db, selectedFarmId, role),
  });

  const { data: sales = [] } = useQuery({
    queryKey: ['sales', selectedFarmId, role],
    enabled: profile.canSeeFinance,
    queryFn: () => listSalesByFarm(db, selectedFarmId, role),
  });

  const speciesOptions: SelectOption<string>[] = useMemo(() => {
    const base = speciesCatalog.map((s) => ({ value: s.nameBn, label: s.nameBn }));
    if (activeCycle?.speciesBn && !base.some((o) => o.value === activeCycle.speciesBn)) {
      return [{ value: activeCycle.speciesBn, label: activeCycle.speciesBn }, ...base];
    }
    return base;
  }, [speciesCatalog, activeCycle?.speciesBn]);

  const weightKg = Number(weightKgText) || 0;
  const pricePerKg = Number(pricePerKgText) || 0;
  const fishCount = Math.trunc(Number(fishCountText) || 0);
  const deductions = Math.max(0, Number(deductionsText) || 0);
  const grossAmount = Math.round(weightKg * pricePerKg * 100) / 100;
  const netRevenue = Math.max(0, Math.round((grossAmount - deductions) * 100) / 100);
  const avgFishG =
    fishCount > 0 && weightKg > 0
      ? Math.round(((weightKg * 1000) / fishCount) * 10) / 10
      : 0;

  const handleSaveHarvest = async () => {
    setErrorMsg('');
    setSavedNotice('');
    if (!effectiveCycleId) {
      setErrorMsg('আহরণ ও বিক্রি সংরক্ষণের আগে পুকুরে একটি সক্রিয় চাষ চক্র চালু করুন।');
      return;
    }
    if (weightKg <= 0 || pricePerKg <= 0 || fishCount <= 0) {
      setErrorMsg('ওজন, প্রতি কেজি দর এবং মাছের সংখ্যা ০-এর বেশি হতে হবে।');
      return;
    }
    if (deductions > grossAmount) {
      setErrorMsg('আড়ৎ ছাড় / কমিশন মোট বিক্রয় মূল্যের চেয়ে বেশি হতে পারবে না।');
      return;
    }

    setSaving(true);
    try {
      const initPay = Math.max(0, Number(initialPaymentText) || 0);
      const res = await recordHarvestAndSale(db, role, {
        farmId: selectedFarmId,
        pondId: selectedPondId,
        cycleId: effectiveCycleId,
        harvestType,
        harvestDate,
        speciesBn: speciesBn.trim() || 'পাঙ্গাস',
        fishCount,
        totalWeightKg: weightKg,
        pricePerKg,
        deductions,
        buyerNameBn: buyerNameBn.trim(),
        buyerPhone: buyerPhone.trim(),
        initialPaymentAmount: initPay,
        paymentMethod,
        referenceNo: referenceNo.trim(),
        dueDate: initPay < netRevenue ? dueDate : null,
        closeCycleOnFinal: harvestType === 'FINAL' && closeCycleOnFinal,
        notesBn: notesBn.trim(),
        recordedById: `role-${profile.id}`,
        recordedByBn: profile.nameBn,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['harvests-farm', selectedFarmId, role] }),
        queryClient.invalidateQueries({ queryKey: ['harvests'] }),
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: ['payments'] }),
        queryClient.invalidateQueries({ queryKey: ['finance-summary'] }),
        queryClient.invalidateQueries({ queryKey: ['cycles'] }),
        queryClient.invalidateQueries({ queryKey: ['pond-entries'] }),
      ]);

      setNotesBn('');
      setInitialPaymentText('0');
      setSavedNotice(
        `বিক্রয় সংরক্ষিত (নিট আয়: ৳${formatNum(locale, res.sale.netTotal)} · নগদ জমা: ৳${formatNum(
          locale,
          res.sale.receivedAmount
        )} · বকেয়া: ৳${formatNum(locale, res.sale.dueAmount)})`
      );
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

  return (
    <PermissionGate routeKey="finance/harvest">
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
            {locale === 'en' ? 'Harvest & Sales' : 'মাছ আহরণ ও বিক্রি'}
          </AppHeading>
          <StatusIndicator mode="sync" style={styles.topbarSync} />
        </View>

        {loadingHarvests ? (
          <LoadingState message="আহরণ ও বিক্রির তথ্য লোড হচ্ছে..." />
        ) : (
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            <ContextLockBar />

            {!activeCycle ? (
              <AppAlert
                variant="warning"
                mode="tiered"
                title="সক্রিয় চাষ চক্র পাওয়া যায়নি"
                body="আহরণ নথিভুক্ত করতে পুকুরে একটি সক্রিয় চাষ চক্র সেটআপ করুন।"
                ctaLabel="চক্র সেটআপ করুন"
                onPress={() => router.push(`/cycles/setup?pondId=${selectedPondId}`)}
              />
            ) : null}

            <AppTabs
              tabs={[
                { id: 'PARTIAL', label: 'আংশিক আহরণ' },
                { id: 'FINAL', label: 'চূড়ান্ত আহরণ' },
              ]}
              activeTab={harvestType}
              onChange={(id) => setHarvestType(id as HarvestType)}
            />

            {harvestType === 'FINAL' ? (
              <Pressable
                onPress={() => setCloseCycleOnFinal((v) => !v)}
                style={[styles.checkCard, closeCycleOnFinal && styles.checkCardActive]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: closeCycleOnFinal }}
              >
                <View style={[styles.checkbox, closeCycleOnFinal && styles.checkboxChecked]}>
                  {closeCycleOnFinal ? (
                    <AppIcon name="check" size={14} color="#FFFFFF" />
                  ) : null}
                </View>
                <AppText variant="bodySm" weight="semibold" color={Colours.forestText} style={{ flex: 1 }}>
                  চূড়ান্ত আহরণ সংরক্ষণের সাথে এই চাষ চক্র সমাপ্ত ঘোষণা করুন
                </AppText>
              </Pressable>
            ) : null}

            {savedNotice ? (
              <AppAlert
                variant="info"
                mode="tiered"
                title="বিক্রয় সংরক্ষিত হয়েছে"
                body={savedNotice}
                ctaLabel="পেমেন্ট ও বকেয়া খুলুন"
                onPress={() => router.push('/finance/payments')}
              />
            ) : null}
            {errorMsg ? (
              <AppAlert variant="danger" title="বিক্রয় ত্রুটি" body={errorMsg} />
            ) : null}

            <AppCard style={styles.formCard}>
              <SelectInput
                label="মাছের প্রজাতি"
                required
                value={speciesBn}
                options={speciesOptions}
                onSelect={setSpeciesBn}
              />

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <NumericInput
                    label="মোট ওজন (কেজি)"
                    required
                    value={weightKgText}
                    onChangeText={setWeightKgText}
                    unit="কেজি"
                  />
                </View>
                <View style={styles.colHalf}>
                  <NumericInput
                    label="দর (প্রতি কেজি)"
                    required
                    value={pricePerKgText}
                    onChangeText={setPricePerKgText}
                    unit="৳"
                  />
                </View>
              </View>

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <NumericInput
                    label="মাছের সংখ্যা"
                    required
                    allowDecimal={false}
                    value={fishCountText}
                    onChangeText={setFishCountText}
                    unit="টি"
                  />
                </View>
                <View style={styles.colHalf}>
                  <NumericInput
                    label="আড়ৎ ছাড় / কমিশন"
                    value={deductionsText}
                    onChangeText={setDeductionsText}
                    unit="৳"
                  />
                </View>
              </View>

              {/* Live Revenue Summary Strip */}
              <View style={styles.revStrip}>
                <View style={styles.revRow}>
                  <AppText variant="caption" color={Colours.textSecondary}>
                    মোট মূল্য: ৳{formatNum(locale, grossAmount)} · গড় ওজন: ~
                    {formatNum(locale, avgFishG)} গ্রাম
                  </AppText>
                  <AppText variant="caption" weight="bold" color={Colours.deepTeal}>
                    নিট আয়: ৳{formatNum(locale, netRevenue)}
                  </AppText>
                </View>
              </View>

              <AppInput
                label="ক্রেতা / আড়ৎ"
                required
                value={buyerNameBn}
                onChangeText={setBuyerNameBn}
                placeholder="যেমন: হাজী ফিশ আড়ৎ, ময়মনসিংহ"
              />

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
                  <View style={styles.twoCol}>
                    <View style={styles.colHalf}>
                      <DateInput
                        label="আহরণের তারিখ"
                        value={harvestDate}
                        onChange={setHarvestDate}
                      />
                    </View>
                    <View style={styles.colHalf}>
                      <AppInput
                        label="ক্রেতার মোবাইল"
                        latinOnly
                        keyboardType="phone-pad"
                        value={buyerPhone}
                        onChangeText={setBuyerPhone}
                      />
                    </View>
                  </View>
                  <View style={styles.twoCol}>
                    <View style={styles.colHalf}>
                      <NumericInput
                        label="তাৎক্ষণিক নগদ জমা (৳)"
                        value={initialPaymentText}
                        onChangeText={setInitialPaymentText}
                        unit="৳"
                      />
                    </View>
                    <View style={styles.colHalf}>
                      <SelectInput
                        label="পেমেন্ট মাধ্যম"
                        value={paymentMethod}
                        options={PAYMENT_METHOD_OPTIONS}
                        onSelect={setPaymentMethod}
                      />
                    </View>
                  </View>
                  <View style={styles.twoCol}>
                    <View style={styles.colHalf}>
                      <AppInput
                        label="রশিদ / রেফারেন্স"
                        value={referenceNo}
                        onChangeText={setReferenceNo}
                        placeholder="রশিদ নং"
                      />
                    </View>
                    <View style={styles.colHalf}>
                      <DateInput
                        label="বকেয়া জমার তারিখ"
                        value={dueDate}
                        onChange={setDueDate}
                      />
                    </View>
                  </View>
                  <AppInput
                    label="মন্তব্য / আহরণ নোট"
                    value={notesBn}
                    onChangeText={setNotesBn}
                    placeholder="মাছের গ্রেড ও বাজার বিবরণ"
                  />
                </View>
              ) : null}

              <View style={styles.actionRow}>
                <View style={styles.saveBtnFlex}>
                  <PrimaryButton
                    title="বিক্রি সংরক্ষণ করুন"
                    loading={saving}
                    onPress={() => {
                      void handleSaveHarvest();
                    }}
                  />
                </View>
                <View style={styles.payBtnFlex}>
                  <TertiaryButton
                    appearance="soft"
                    title="পেমেন্ট নিন"
                    onPress={() => router.push('/finance/payments')}
                  />
                </View>
              </View>
            </AppCard>

            {/* Farm Harvest & Sales History */}
            <AppHeading level="h3">
              আহরণ ও বিক্রি ইতিহাস ({formatNum(locale, sales.length)})
            </AppHeading>
            {sales.length === 0 ? (
              <EmptyState
                artwork="ledger"
                title="এখনো কোনো মাছ আহরণ বা বিক্রি নেই"
                description="উপরের ফর্ম দিয়ে আংশিক বা চূড়ান্ত আহরণ ও বিক্রয় লিখুন।"
              />
            ) : (
              sales.map((s) => {
                const matchedHarvest = harvests.find((h) => h.id === s.harvestId);
                return (
                  <AppCard key={s.id}>
                    <View style={styles.histRow}>
                      <View style={styles.histLeft}>
                        <AppText variant="bodySm" weight="bold">
                          {s.buyerNameBn}
                        </AppText>
                        <AppText variant="caption" color={Colours.textSecondary}>
                          {formatNum(locale, s.saleDate)} · {s.speciesBn} ·{' '}
                          {formatNum(locale, s.weightKg)} কেজি ({formatNum(locale, s.fishCount)}টি)
                        </AppText>
                        <AppText variant="caption" color={Colours.textMuted}>
                          আদায়: ৳{formatNum(locale, s.receivedAmount)} · বকেয়া: ৳
                          {formatNum(locale, s.dueAmount)}
                        </AppText>
                      </View>
                      <View style={styles.histRight}>
                        <AppCurrency amount={s.netTotal} variant="bodySm" weight="bold" />
                        <StatusIndicator
                          mode="badge"
                          tone={s.dueAmount === 0 ? 'positive' : 'warning'}
                          label={
                            matchedHarvest?.harvestType === 'FINAL'
                              ? 'চূড়ান্ত'
                              : s.dueAmount > 0
                              ? 'বকেয়া বাকি'
                              : 'আদায় সম্পন্ন'
                          }
                        />
                      </View>
                    </View>
                  </AppCard>
                );
              })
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
  checkCard: {
    minHeight: 48,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colours.border,
    backgroundColor: Colours.surfaceWhite,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  checkCardActive: {
    borderColor: '#C5E1D6',
    backgroundColor: Colours.paleGreen,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Colours.borderStrong,
    backgroundColor: Colours.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    borderColor: Colours.deepTeal,
    backgroundColor: Colours.deepTeal,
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
  revStrip: {
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.sm,
    padding: Spacing.sm,
  },
  revRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    flexWrap: 'wrap',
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
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  saveBtnFlex: {
    flex: 1.55,
    minWidth: 0,
  },
  payBtnFlex: {
    flex: 1,
    minWidth: 0,
  },
  histRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  histLeft: {
    flex: 1,
    gap: 2,
  },
  histRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
});
