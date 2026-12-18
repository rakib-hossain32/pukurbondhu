import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { ZodError } from 'zod';
import { Colours, ComponentSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { calcInventoryBalance } from '@/domain/inventory';
import {
  adjustFeedInventory,
  listFeedProducts,
  listFeedPurchasesByFarm,
  listInventoryMovementsByFarm,
  recordFeedPurchase,
} from '@/repositories/feeding-repository';
import { formatNum } from '@/utils/formatters';
import type { FeedProduct, PaymentStatus } from '@/types/domain';
import {
  AppAlert,
  AppCard,
  AppCurrency,
  AppHeading,
  AppInput,
  AppModal,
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
  SecondaryButton,
  SelectInput,
  StatusIndicator,
  TertiaryButton,
  type SelectOption,
} from '@/components';

const PAYMENT_STATUS_OPTIONS: SelectOption<PaymentStatus>[] = [
  { value: 'paid', label: 'নগদ পরিশোধিত (Paid)' },
  { value: 'partial', label: 'আংশিক পরিশোধ (Partial)' },
  { value: 'due', label: 'বাকি আছে (Due)' },
];

export default function FeedInventoryRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { role, locale, profile, selectedFarmId } = useAppContext();

  const [ledgerTab, setLedgerTab] = useState<'movements' | 'purchases'>('movements');
  const [purchaseTarget, setPurchaseTarget] = useState<FeedProduct | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<FeedProduct | null>(null);

  // Purchase modal fields
  const [supplierBn, setSupplierBn] = useState('ময়মনসিংহ অ্যাগ্রো ট্রেডার্স');
  const [buyQtyText, setBuyQtyText] = useState('150');
  const [unitCostText, setUnitCostText] = useState('68');
  const [buyDate, setBuyDate] = useState('2026-12-17');
  const [payStatus, setPayStatus] = useState<PaymentStatus>('paid');
  const [buyNotes, setBuyNotes] = useState('');

  // Adjustment modal fields
  const [adjSign, setAdjSign] = useState<'-' | '+'>('-');
  const [adjQtyText, setAdjQtyText] = useState('10');
  const [adjReasonBn, setAdjReasonBn] = useState('');
  const [adjDate, setAdjDate] = useState('2026-12-17');

  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const canManageStock = role !== 'worker';

  const { data: feeds = [], isLoading: loadingFeeds } = useQuery({
    queryKey: ['feeds', selectedFarmId],
    queryFn: () => listFeedProducts(db, selectedFarmId),
  });

  const { data: movements = [] } = useQuery({
    queryKey: ['inventory-movements', selectedFarmId],
    queryFn: () => listInventoryMovementsByFarm(db, selectedFarmId),
  });

  const { data: purchases = [] } = useQuery({
    queryKey: ['feed-purchases', selectedFarmId],
    queryFn: () => listFeedPurchasesByFarm(db, selectedFarmId),
  });

  const totals = useMemo(() => {
    const totalIn = feeds.reduce(
      (s, f) => s + Number(f.openingKg || 0) + Number(f.purchasedKg || 0),
      0
    );
    const totalConsumed = feeds.reduce((s, f) => s + Number(f.consumedKg || 0), 0);
    const totalRemaining = feeds.reduce((s, f) => s + Number(f.remainingKg || 0), 0);
    return {
      totalIn: Math.round(totalIn * 10) / 10,
      totalConsumed: Math.round(totalConsumed * 10) / 10,
      totalRemaining: Math.round(totalRemaining * 10) / 10,
    };
  }, [feeds]);

  const productNameById = useMemo(
    () => new Map(feeds.map((f) => [f.id, f.nameBn])),
    [feeds]
  );

  const openPurchaseModal = (prod: FeedProduct | null) => {
    const target = prod ?? feeds[0] ?? null;
    if (!target) return;
    setModalError('');
    setSupplierBn(target.supplierBn || 'ময়মনসিংহ অ্যাগ্রো ট্রেডার্স');
    setUnitCostText(String(target.pricePerKg || 68));
    setBuyQtyText('150');
    setBuyNotes('');
    setPurchaseTarget(target);
  };

  const openAdjustModal = (prod: FeedProduct) => {
    setModalError('');
    setAdjSign('-');
    setAdjQtyText('10');
    setAdjReasonBn('');
    setAdjustTarget(prod);
  };

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['feeds', selectedFarmId] }),
      queryClient.invalidateQueries({ queryKey: ['inventory-movements', selectedFarmId] }),
      queryClient.invalidateQueries({ queryKey: ['feed-purchases', selectedFarmId] }),
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] }),
      queryClient.invalidateQueries({ queryKey: ['expenses'] }),
    ]);
  };

  const handleSavePurchase = async () => {
    if (!purchaseTarget) return;
    setModalError('');
    setSubmitting(true);
    try {
      await recordFeedPurchase(db, {
        farmId: selectedFarmId,
        feedProductId: purchaseTarget.id,
        supplierBn: supplierBn.trim(),
        purchaseDate: buyDate,
        quantityKg: Number(buyQtyText) || 0,
        unitCost: Number(unitCostText) || 0,
        paymentStatus: payStatus,
        receiptUri: null,
        notesBn: buyNotes.trim(),
        actorId: `role-${profile.id}`,
        actorNameBn: profile.nameBn,
      });
      await invalidateAll();
      setPurchaseTarget(null);
    } catch (err) {
      if (err instanceof ZodError) {
        setModalError(err.issues[0]?.message ?? 'তথ্যের মান সঠিক নয়');
      } else {
        setModalError(err instanceof Error ? err.message : 'ক্রয় সংরক্ষণে সমস্যা হয়েছে');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAdjust = async () => {
    if (!adjustTarget) return;
    setModalError('');
    const qtyVal = Math.abs(Number(adjQtyText) || 0);
    if (qtyVal <= 0) {
      setModalError('সমন্বয় পরিমাণ ০-এর বেশি হতে হবে');
      return;
    }
    const delta = adjSign === '-' ? -qtyVal : qtyVal;
    setSubmitting(true);
    try {
      await adjustFeedInventory(db, {
        farmId: selectedFarmId,
        feedProductId: adjustTarget.id,
        quantityDeltaKg: delta,
        reasonBn: adjReasonBn.trim(),
        actorId: `role-${profile.id}`,
        actorNameBn: profile.nameBn,
        movementDate: adjDate,
      });
      await invalidateAll();
      setAdjustTarget(null);
    } catch (err) {
      if (err instanceof ZodError) {
        setModalError(err.issues[0]?.message ?? 'তথ্যের মান সঠিক নয়');
      } else {
        setModalError(err instanceof Error ? err.message : 'সমন্বয় সংরক্ষণে সমস্যা হয়েছে');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PermissionGate routeKey="operations/inventory">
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
            {locale === 'en' ? 'Feed Inventory' : 'খাদ্য মজুদ (ইনভেন্টরি)'}
          </AppHeading>
          {canManageStock && feeds.length > 0 ? (
            <TertiaryButton
              appearance="soft"
              size="sm"
              title="+ ক্রয়"
              onPress={() => openPurchaseModal(feeds[0])}
            />
          ) : (
            <StatusIndicator mode="sync" style={styles.topbarSync} />
          )}
        </View>

        {loadingFeeds ? (
          <LoadingState message="খাদ্য মজুদের তথ্য লোড হচ্ছে..." />
        ) : (
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {role !== 'worker' ? (
              <View style={styles.farmSyncRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <FarmSelector />
                </View>
                <StatusIndicator mode="sync" />
              </View>
            ) : null}

            {/* 3-Card Summary KPI Strip */}
            <View style={styles.kpiRow}>
              <View style={styles.kpiCard}>
                <AppText variant="micro" color={Colours.textSecondary}>
                  মোট জোগান
                </AppText>
                <AppText variant="h3" weight="bold" color={Colours.forestText}>
                  {formatNum(locale, totals.totalIn)}{' '}
                  <AppText variant="micro" color={Colours.textSecondary}>
                    কেজি
                  </AppText>
                </AppText>
              </View>
              <View style={styles.kpiCard}>
                <AppText variant="micro" color={Colours.textSecondary}>
                  মোট ব্যবহৃত
                </AppText>
                <AppText variant="h3" weight="bold" color={Colours.forestText}>
                  {formatNum(locale, totals.totalConsumed)}{' '}
                  <AppText variant="micro" color={Colours.textSecondary}>
                    কেজি
                  </AppText>
                </AppText>
              </View>
              <View style={[styles.kpiCard, styles.kpiHighlight]}>
                <AppText variant="micro" color={Colours.textSecondary}>
                  বর্তমান স্টক
                </AppText>
                <AppText variant="h3" weight="bold" color={Colours.deepTeal}>
                  {formatNum(locale, totals.totalRemaining)}{' '}
                  <AppText variant="micro" color={Colours.deepTeal}>
                    কেজি
                  </AppText>
                </AppText>
              </View>
            </View>

            {/* Product Stock Runway Cards */}
            {feeds.length === 0 ? (
              <EmptyState
                artwork="pond"
                title="এই খামারে কোনো খাদ্য মজুদ নেই"
                description="প্রাথমিক খাদ্য পণ্য বা ক্রয় যোগ করলে এখানে লাইভ স্টক হিসাব দেখা যাবে।"
              />
            ) : (
              feeds.map((f) => {
                const derivedBal = Math.max(
                  0,
                  calcInventoryBalance({
                    opening: f.openingKg,
                    purchased: f.purchasedKg,
                    consumed: f.consumedKg,
                    adjusted: f.adjustedKg,
                  })
                );
                const isLow = derivedBal < f.minAlertKg;
                const totalCap = Math.max((f.openingKg || 0) + f.purchasedKg, 1);
                const pct = Math.min(100, Math.max(4, Math.round((derivedBal / totalCap) * 100)));

                return (
                  <AppCard key={f.id} style={styles.productCard}>
                    <View style={styles.prodTop}>
                      <View style={styles.prodTitleCol}>
                        <AppText variant="h3" weight="bold" color={Colours.forestText}>
                          {f.nameBn}
                        </AppText>
                        <AppText variant="caption" color={Colours.textSecondary}>
                          {f.brandBn} · {f.feedTypeBn} · {f.supplierBn}
                        </AppText>
                      </View>
                      <StatusIndicator
                        mode="badge"
                        tone={isLow ? 'warning' : 'positive'}
                        label={isLow ? 'কম স্টক' : 'পর্যাপ্ত'}
                      />
                    </View>

                    <View style={styles.track}>
                      <View
                        style={[
                          styles.fill,
                          {
                            width: `${pct}%`,
                            backgroundColor: isLow ? Colours.warmAccent : Colours.deepTeal,
                          },
                        ]}
                      />
                    </View>

                    <View style={styles.formulaRow}>
                      <AppText variant="caption" color={Colours.textSecondary} style={{ flex: 1 }}>
                        প্রারম্ভিক: {formatNum(locale, f.openingKg)} · ক্রয়:{' '}
                        {formatNum(locale, f.purchasedKg)} · খরচ:{' '}
                        {formatNum(locale, f.consumedKg)}
                        {f.adjustedKg !== 0
                          ? ` · সমন্বয়: ${formatNum(locale, f.adjustedKg)}`
                          : ''}
                      </AppText>
                      <AppText variant="bodySm" weight="bold" color={Colours.forestText}>
                        {formatNum(locale, derivedBal)} কেজি
                      </AppText>
                    </View>

                    {canManageStock ? (
                      <View style={styles.btnRow}>
                        <TertiaryButton
                          appearance="soft"
                          size="sm"
                          title="+ ক্রয় যোগ"
                          onPress={() => openPurchaseModal(f)}
                          style={styles.halfBtn}
                        />
                        <SecondaryButton
                          size="sm"
                          title="সমন্বয় (কারণসহ)"
                          onPress={() => openAdjustModal(f)}
                          style={styles.halfBtn}
                        />
                      </View>
                    ) : null}
                  </AppCard>
                );
              })
            )}

            {/* Ledger Section Switcher */}
            <View style={styles.ledgerHead}>
              <AppHeading level="h3">স্টক মুভমেন্ট ও ক্রয় খাতা</AppHeading>
              <FilterChipRow>
                <FilterChip
                  label={`মুভমেন্ট (${formatNum(locale, movements.length)})`}
                  selected={ledgerTab === 'movements'}
                  onPress={() => setLedgerTab('movements')}
                />
                {profile.canSeeFinance || role === 'manager' ? (
                  <FilterChip
                    label={`ক্রয় (${formatNum(locale, purchases.length)})`}
                    selected={ledgerTab === 'purchases'}
                    onPress={() => setLedgerTab('purchases')}
                  />
                ) : null}
              </FilterChipRow>
            </View>

            {ledgerTab === 'movements' ? (
              movements.length === 0 ? (
                <EmptyState
                  artwork="ledger"
                  title="কোনো স্টক মুভমেন্ট নেই"
                  description="খাদ্য ক্রয়, প্রয়োগ বা সমন্বয় করলে এখানে স্বচ্ছ লেজার জমা হবে।"
                />
              ) : (
                <AppCard style={styles.ledgerCard}>
                  {movements.slice(0, 12).map((mv, idx) => {
                    const pos = mv.quantityDeltaKg > 0;
                    return (
                      <View
                        key={mv.id}
                        style={[
                          styles.mvRow,
                          idx > 0 && styles.mvRowBorder,
                        ]}
                      >
                        <View style={styles.mvLeft}>
                          <AppText variant="bodySm" weight="semibold">
                            {mv.movementType} · {mv.reasonBn}
                          </AppText>
                          <AppText variant="caption" color={Colours.textSecondary}>
                            {productNameById.get(mv.feedProductId) ?? ''} ·{' '}
                            {formatNum(locale, mv.movementDate)} · {mv.actorNameBn}
                          </AppText>
                        </View>
                        <AppText
                          variant="bodySm"
                          weight="bold"
                          color={pos ? Colours.deepTeal : Colours.forestText}
                        >
                          {pos ? '+' : ''}
                          {formatNum(locale, mv.quantityDeltaKg)} কেজি
                        </AppText>
                      </View>
                    );
                  })}
                </AppCard>
              )
            ) : purchases.length === 0 ? (
              <EmptyState
                artwork="ledger"
                title="নতুন কোনো ফিড ক্রয় রেকর্ড নেই"
                description="উপরের '+ ক্রয় যোগ' বোতামে ট্যাপ করে নতুন ফিড ক্রয় লিখুন।"
              />
            ) : (
              <AppCard style={styles.ledgerCard}>
                {purchases.map((p, idx) => (
                  <View
                    key={p.id}
                    style={[styles.mvRow, idx > 0 && styles.mvRowBorder]}
                  >
                    <View style={styles.mvLeft}>
                      <AppText variant="bodySm" weight="semibold">
                        {productNameById.get(p.feedProductId) ?? p.feedProductId} ·{' '}
                        {formatNum(locale, p.quantityKg)} কেজি
                      </AppText>
                      <AppText variant="caption" color={Colours.textSecondary}>
                        {formatNum(locale, p.purchaseDate)} · {p.supplierBn}
                      </AppText>
                    </View>
                    {profile.canSeeFinance ? (
                      <AppCurrency amount={p.totalCost} variant="bodySm" weight="bold" />
                    ) : (
                      <StatusIndicator
                        mode="badge"
                        tone="positive"
                        label={p.paymentStatus === 'paid' ? 'পরিশোধিত' : 'বাকি'}
                      />
                    )}
                  </View>
                ))}
              </AppCard>
            )}
          </ScrollView>
        )}

        {/* Record Purchase Modal */}
        <AppModal
          visible={Boolean(purchaseTarget)}
          onClose={() => setPurchaseTarget(null)}
          title={`ক্রয় যোগ: ${purchaseTarget?.nameBn ?? ''}`}
          subtitle="ক্রয়ের তথ্য একই সাথে ক্যাশফ্লো খাতে সুরক্ষিতভাবে যুক্ত হবে (P&L ডাবল-কাউন্ট ছাড়া)।"
          footer={
            <View style={styles.btnRow}>
              <SecondaryButton
                title="বাতিল"
                onPress={() => setPurchaseTarget(null)}
                style={styles.halfBtn}
              />
              <PrimaryButton
                title="ক্রয় সংরক্ষণ"
                loading={submitting}
                onPress={() => {
                  void handleSavePurchase();
                }}
                style={styles.halfBtn}
              />
            </View>
          }
        >
          <View style={styles.modalBody}>
            {modalError ? <AppAlert variant="danger" title="ত্রুটি" body={modalError} /> : null}
            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <NumericInput
                  label="পরিমাণ (কেজি)"
                  required
                  value={buyQtyText}
                  onChangeText={setBuyQtyText}
                  unit="কেজি"
                />
              </View>
              <View style={styles.colHalf}>
                <NumericInput
                  label="প্রতি কেজি দর (৳)"
                  required
                  value={unitCostText}
                  onChangeText={setUnitCostText}
                />
              </View>
            </View>
            <AppInput
              label="সরবরাহকারী / দোকান"
              required
              value={supplierBn}
              onChangeText={setSupplierBn}
            />
            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <DateInput label="ক্রয়ের তারিখ" value={buyDate} onChange={setBuyDate} />
              </View>
              <View style={styles.colHalf}>
                <SelectInput
                  label="পরিশোধ"
                  value={payStatus}
                  options={PAYMENT_STATUS_OPTIONS}
                  onSelect={setPayStatus}
                />
              </View>
            </View>
            <AppInput
              label="মন্তব্য (ঐচ্ছিক)"
              value={buyNotes}
              onChangeText={setBuyNotes}
              placeholder="যেমন: ৫০ কেজির ৩ বস্তা"
            />
          </View>
        </AppModal>

        {/* Stock Adjustment Modal */}
        <AppModal
          visible={Boolean(adjustTarget)}
          onClose={() => setAdjustTarget(null)}
          title={`স্টক সমন্বয়: ${adjustTarget?.nameBn ?? ''}`}
          subtitle="নষ্ট হওয়া, ওজন কমবেশি বা রিটার্ন অবশ্যই কারণসহ অডিট লগে সংরক্ষিত হয়।"
          footer={
            <View style={styles.btnRow}>
              <SecondaryButton
                title="বাতিল"
                onPress={() => setAdjustTarget(null)}
                style={styles.halfBtn}
              />
              <PrimaryButton
                title="সমন্বয় সংরক্ষণ"
                loading={submitting}
                onPress={() => {
                  void handleSaveAdjust();
                }}
                style={styles.halfBtn}
              />
            </View>
          }
        >
          <View style={styles.modalBody}>
            {modalError ? <AppAlert variant="danger" title="ত্রুটি" body={modalError} /> : null}
            <View style={styles.signRow}>
              <Pressable
                onPress={() => setAdjSign('-')}
                style={[styles.signPill, adjSign === '-' && styles.signPillActive]}
              >
                <AppText
                  variant="bodySm"
                  weight="bold"
                  color={adjSign === '-' ? Colours.error : Colours.textSecondary}
                >
                  − কমানো (নষ্ট/ঘাটতি)
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => setAdjSign('+')}
                style={[styles.signPill, adjSign === '+' && styles.signPillPos]}
              >
                <AppText
                  variant="bodySm"
                  weight="bold"
                  color={adjSign === '+' ? Colours.deepTeal : Colours.textSecondary}
                >
                  + বাড়ানো (রিটার্ন/উদ্বৃত্ত)
                </AppText>
              </Pressable>
            </View>
            <NumericInput
              label="সমন্বয়ের পরিমাণ"
              required
              value={adjQtyText}
              onChangeText={setAdjQtyText}
              unit="কেজি"
            />
            <AppInput
              label="সমন্বয়ের সুনির্দিষ্ট কারণ"
              required
              value={adjReasonBn}
              onChangeText={setAdjReasonBn}
              placeholder="যেমন: বৃষ্টির পানিতে বস্তা ভিজে নষ্ট হয়েছে"
            />
            <DateInput label="তারিখ" value={adjDate} onChange={setAdjDate} />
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
  topbarSync: {
    alignSelf: 'center',
  },
  body: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  farmSyncRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.md,
    padding: Spacing.md,
    gap: 2,
  },
  kpiHighlight: {
    backgroundColor: Colours.paleGreen,
    borderColor: '#C5E1D6',
  },
  productCard: {
    gap: Spacing.sm,
  },
  prodTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  prodTitleCol: {
    flex: 1,
    gap: 2,
  },
  track: {
    height: 7,
    borderRadius: 999,
    backgroundColor: Colours.surfaceSubtle,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  formulaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  btnRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 2,
  },
  halfBtn: {
    flex: 1,
  },
  ledgerHead: {
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  ledgerCard: {
    gap: 0,
  },
  mvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  mvRowBorder: {
    borderTopWidth: 1,
    borderTopColor: Colours.border,
  },
  mvLeft: {
    flex: 1,
    gap: 2,
  },
  modalBody: {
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
  signRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  signPill: {
    flex: 1,
    minHeight: 42,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colours.border,
    backgroundColor: Colours.softSurface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
  },
  signPillActive: {
    borderColor: Colours.error,
    backgroundColor: '#FDF3F2',
  },
  signPillPos: {
    borderColor: Colours.deepTeal,
    backgroundColor: Colours.paleGreen,
  },
});
