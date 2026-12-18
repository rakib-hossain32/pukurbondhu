import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { ZodError } from 'zod';
import { Colours, ComponentSizes, IconSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { calcInitialBiomassKg } from '@/domain/aquaculture';
import {
  listCyclesByPond,
  listPondsByFarm,
  listSpecies,
} from '@/repositories/pond-repository';
import {
  listFishTransfersByFarm,
  listStockingEventsByCycle,
  recordFishTransfer,
  recordStockingEvent,
} from '@/repositories/stocking-repository';
import { formatNum } from '@/utils/formatters';
import type { WeightUnit } from '@/types/domain';
import {
  AppAlert,
  AppCard,
  AppCurrency,
  AppHeading,
  AppIcon,
  AppInput,
  AppLabel,
  AppTabs,
  AppText,
  ContextLockBar,
  DateInput,
  EmptyState,
  IconButton,
  NumericInput,
  PermissionGate,
  PrimaryButton,
  SelectInput,
  StatusIndicator,
  type SelectOption,
} from '@/components';

export default function PondStockingRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ pondId?: string }>();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { role, locale, selectedFarmId, selectedPondId } = useAppContext();

  const targetPondId =
    typeof params.pondId === 'string' && params.pondId ? params.pondId : selectedPondId;

  const [mode, setMode] = useState<'stocking' | 'transfer'>('stocking');

  // Stocking form state
  const [speciesBn, setSpeciesBn] = useState('পাঙ্গাস');
  const [fingerlingCountText, setFingerlingCountText] = useState('2500');
  const [avgWeightText, setAvgWeightText] = useState('18');
  const [weightUnit, setWeightUnit] = useState<WeightUnit>('g');
  const [unitPriceText, setUnitPriceText] = useState('7.5');
  const [hatcheryBn, setHatcheryBn] = useState('ব্রহ্মপুত্র হ্যাচারি');
  const [stockingDate, setStockingDate] = useState('2026-12-17');
  const [notesBn, setNotesBn] = useState('');
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [showOptional, setShowOptional] = useState(false);

  // Transfer form state
  const [toPondId, setToPondId] = useState('');
  const [transferSpeciesBn, setTransferSpeciesBn] = useState('রুই');
  const [transferCountText, setTransferCountText] = useState('300');
  const [transferWeightText, setTransferWeightText] = useState('22');
  const [transferDate, setTransferDate] = useState('2026-12-17');
  const [transferNotes, setTransferNotes] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: speciesCatalog = [] } = useQuery({
    queryKey: ['species-catalog'],
    queryFn: () => listSpecies(db),
  });

  const { data: ponds = [] } = useQuery({
    queryKey: ['ponds', selectedFarmId, role],
    queryFn: () => listPondsByFarm(db, selectedFarmId, role),
  });

  const { data: cycles = [] } = useQuery({
    queryKey: ['cycles', targetPondId],
    enabled: Boolean(targetPondId),
    queryFn: () => listCyclesByPond(db, targetPondId),
  });

  const activeCycle = useMemo(
    () => cycles.find((c) => c.status === 'ACTIVE') ?? cycles[0] ?? null,
    [cycles]
  );

  const { data: stockingEvents = [] } = useQuery({
    queryKey: ['stocking', activeCycle?.id ?? ''],
    enabled: Boolean(activeCycle?.id),
    queryFn: () => listStockingEventsByCycle(db, activeCycle!.id),
  });

  const { data: farmTransfers = [] } = useQuery({
    queryKey: ['transfers', selectedFarmId],
    queryFn: () => listFishTransfersByFarm(db, selectedFarmId),
  });

  const speciesOptions: SelectOption<string>[] = speciesCatalog.map((s) => ({
    value: s.nameBn,
    label: locale === 'en' ? `${s.nameBn} (${s.nameEn})` : s.nameBn,
  }));

  const destinationPonds = ponds.filter((p) => p.id !== targetPondId);
  const destinationOptions: SelectOption<string>[] = destinationPonds.map((p) => ({
    value: p.id,
    label: locale === 'en' ? p.nameEn : p.nameBn,
  }));
  const resolvedToPondId = toPondId || destinationPonds[0]?.id || '';

  const fingerlingCount = Number(fingerlingCountText) || 0;
  const avgWeight = Number(avgWeightText) || 0;
  const unitPrice = Number(unitPriceText) || 0;
  const previewBiomassKg = calcInitialBiomassKg(fingerlingCount, avgWeight, weightUnit);
  const previewCost = Math.round(fingerlingCount * unitPrice);

  const handleSaveStocking = async () => {
    setFieldErrors({});
    setSubmitError('');
    if (!activeCycle) {
      setSubmitError('পোনা মজুদের আগে এই পুকুরে একটি চাষ চক্র চালু করুন।');
      return;
    }
    setSaving(true);
    try {
      const matchedSpecies = speciesCatalog.find((s) => s.nameBn === speciesBn);
      await recordStockingEvent(db, {
        farmId: selectedFarmId,
        pondId: targetPondId,
        cycleId: activeCycle.id,
        speciesId: matchedSpecies?.id ?? null,
        speciesBn,
        hatcheryBn: hatcheryBn.trim(),
        stockingDate,
        fingerlingCount: Math.trunc(Number(fingerlingCountText) || 0),
        avgInitialWeight: Number(avgWeightText) || 0,
        weightUnit,
        unitPrice: Number(unitPriceText) || 0,
        receiptUri,
        notesBn: notesBn.trim(),
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['stocking', activeCycle.id] }),
        queryClient.invalidateQueries({ queryKey: ['pond-entries'] }),
      ]);
      setNotesBn('');
      setReceiptUri(null);
    } catch (err) {
      if (err instanceof ZodError) {
        const next: Record<string, string> = {};
        for (const issue of err.issues) {
          const key = String(issue.path[0] ?? 'form');
          next[key] = issue.message;
        }
        setFieldErrors(next);
      } else {
        setSubmitError(err instanceof Error ? err.message : 'মজুদ সংরক্ষণে সমস্যা হয়েছে');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTransfer = async () => {
    setFieldErrors({});
    setSubmitError('');
    if (!activeCycle) {
      setSubmitError('স্থানান্তরের আগে উৎস পুকুরে সক্রিয় চাষ চক্র থাকা প্রয়োজন।');
      return;
    }
    if (!resolvedToPondId) {
      setFieldErrors({ toPondId: 'গন্তব্য পুকুর নির্বাচন করুন' });
      return;
    }
    setSaving(true);
    try {
      const toPondCycles = await listCyclesByPond(db, resolvedToPondId);
      const destCycleId =
        toPondCycles.find((c) => c.status === 'ACTIVE')?.id ??
        toPondCycles[0]?.id ??
        activeCycle.id;

      await recordFishTransfer(db, {
        farmId: selectedFarmId,
        fromPondId: targetPondId,
        toPondId: resolvedToPondId,
        fromCycleId: activeCycle.id,
        toCycleId: destCycleId,
        speciesBn: transferSpeciesBn.trim(),
        transferDate,
        fishCount: Math.trunc(Number(transferCountText) || 0),
        estimatedWeightKg: Number(transferWeightText) || 0,
        actorNameBn: role === 'owner' ? 'আতিকুর রহমান' : 'করিম উদ্দিন',
        notesBn: transferNotes.trim(),
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transfers', selectedFarmId] }),
        queryClient.invalidateQueries({ queryKey: ['pond-entries'] }),
      ]);
      setTransferNotes('');
    } catch (err) {
      if (err instanceof ZodError) {
        const next: Record<string, string> = {};
        for (const issue of err.issues) {
          const key = String(issue.path[0] ?? 'form');
          next[key] = issue.message;
        }
        setFieldErrors(next);
      } else {
        setSubmitError(err instanceof Error ? err.message : 'স্থানান্তর সংরক্ষণে সমস্যা হয়েছে');
      }
    } finally {
      setSaving(false);
    }
  };

  const pondNameById = new Map(ponds.map((p) => [p.id, p.nameBn]));

  return (
    <PermissionGate routeKey="ponds/stocking">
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
            {locale === 'en' ? 'Fish Stocking & Transfers' : 'পোনা মজুদ ও স্থানান্তর'}
          </AppHeading>
          <StatusIndicator mode="sync" style={styles.topbarSync} />
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          <ContextLockBar />

          {!activeCycle ? (
            <AppAlert
              variant="warning"
              mode="tiered"
              title="এই পুকুরে সক্রিয় চাষ চক্র নেই"
              body="পোনা মজুদ বা স্থানান্তর করার আগে একটি চাষ চক্র চালু করুন।"
              ctaLabel="চাষ চক্র সেটআপ করুন"
              onPress={() => router.push(`/cycles/setup?pondId=${targetPondId}`)}
            />
          ) : null}

          <AppTabs
            tabs={[
              { id: 'stocking', label: 'পোনা মজুদ' },
              { id: 'transfer', label: 'পুকুর স্থানান্তর' },
            ]}
            activeTab={mode}
            onChange={(id) => {
              setFieldErrors({});
              setSubmitError('');
              setMode(id as 'stocking' | 'transfer');
            }}
          />

          {submitError ? (
            <AppAlert variant="danger" title="ত্রুটি" body={submitError} />
          ) : null}

          {mode === 'stocking' ? (
            <>
              <AppCard style={styles.formCard}>
                <SelectInput
                  label="মাছের প্রজাতি"
                  required
                  value={speciesBn}
                  options={speciesOptions}
                  onSelect={setSpeciesBn}
                  errorText={fieldErrors.speciesBn}
                />

                <View style={styles.twoCol}>
                  <View style={styles.colHalf}>
                    <NumericInput
                      label="পোনা সংখ্যা"
                      required
                      allowDecimal={false}
                      value={fingerlingCountText}
                      onChangeText={(t) => {
                        setFingerlingCountText(t);
                        if (fieldErrors.fingerlingCount)
                          setFieldErrors((p) => ({ ...p, fingerlingCount: '' }));
                      }}
                      unit="টি"
                      errorText={fieldErrors.fingerlingCount}
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <NumericInput
                      label="গড় ওজন"
                      required
                      value={avgWeightText}
                      onChangeText={(t) => {
                        setAvgWeightText(t);
                        if (fieldErrors.avgInitialWeight)
                          setFieldErrors((p) => ({ ...p, avgInitialWeight: '' }));
                      }}
                      rightLabelSlot={
                        <Pressable
                          onPress={() => setWeightUnit((u) => (u === 'g' ? 'kg' : 'g'))}
                          hitSlop={8}
                          style={styles.unitToggle}
                        >
                          <AppText variant="micro" weight="bold" color={Colours.deepTeal}>
                            {weightUnit === 'g' ? 'গ্রাম ↔' : 'কেজি ↔'}
                          </AppText>
                        </Pressable>
                      }
                      unit={weightUnit === 'g' ? 'গ্রাম' : 'কেজি'}
                      errorText={fieldErrors.avgInitialWeight}
                    />
                  </View>
                </View>

                <View style={styles.calcStrip}>
                  <AppText variant="caption" weight="semibold" color={Colours.deepTeal}>
                    প্রাথমিক বায়োমাস: ≈ {formatNum(locale, previewBiomassKg)} কেজি · মোট মূল্য:{' '}
                    ৳{formatNum(locale, previewCost)}
                  </AppText>
                </View>

                <View style={styles.twoCol}>
                  <View style={styles.colHalf}>
                    <NumericInput
                      label="প্রতি পিস দর (৳)"
                      value={unitPriceText}
                      onChangeText={setUnitPriceText}
                      placeholder="7.5"
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <AppInput
                      label="হ্যাচারি / উৎস"
                      required
                      value={hatcheryBn}
                      onChangeText={(t) => {
                        setHatcheryBn(t);
                        if (fieldErrors.hatcheryBn)
                          setFieldErrors((p) => ({ ...p, hatcheryBn: '' }));
                      }}
                      placeholder="ব্রহ্মপুত্র হ্যাচারি"
                      errorText={fieldErrors.hatcheryBn}
                    />
                  </View>
                </View>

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
                    <DateInput
                      label="মজুদের তারিখ"
                      value={stockingDate}
                      onChange={setStockingDate}
                    />
                    <AppInput
                      label="মন্তব্য / পোনার মান নোট"
                      value={notesBn}
                      onChangeText={setNotesBn}
                      placeholder="যেমন: পোনা সুস্থ ও পরিবহন ক্ষতি নেই"
                    />
                    <View style={styles.fieldGroup}>
                      <AppLabel>রসিদ / মেমো (ঐচ্ছিক)</AppLabel>
                      <Pressable
                        onPress={() =>
                          setReceiptUri((prev) =>
                            prev ? null : 'local://hatchery-memo.jpg'
                          )
                        }
                        style={[
                          styles.uploadBox,
                          Boolean(receiptUri) && styles.uploadBoxActive,
                        ]}
                      >
                        <AppIcon
                          name={receiptUri ? 'check' : 'camera'}
                          size={IconSizes.md}
                          color={Colours.deepTeal}
                        />
                        <AppText variant="bodySm" weight="semibold" color={Colours.forestText}>
                          {receiptUri ? 'মেমো সংযুক্ত হয়েছে' : 'হ্যাচারি মেমোর ছবি যোগ করুন'}
                        </AppText>
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                <PrimaryButton
                  title="পোনা মজুদ সংরক্ষণ করুন"
                  leftIcon="check"
                  loading={saving}
                  onPress={() => {
                    void handleSaveStocking();
                  }}
                />
              </AppCard>

              <AppHeading level="h3">
                এই চক্রের পোনা মজুদ ইতিহাস ({formatNum(locale, stockingEvents.length)})
              </AppHeading>
              {stockingEvents.length === 0 ? (
                <EmptyState
                  artwork="pond"
                  title="এখনো পোনা মজুদ রেকর্ড করা হয়নি"
                  description="উপরের ফর্ম ব্যবহার করে প্রথম বা একাধিক ধাপের পোনা মজুদ যোগ করুন।"
                />
              ) : (
                stockingEvents.map((ev) => (
                  <AppCard key={ev.id}>
                    <View style={styles.historyRow}>
                      <View style={styles.historyLeft}>
                        <AppText variant="bodySm" weight="bold">
                          {formatNum(locale, ev.fingerlingCount)} পিস {ev.speciesBn} ·{' '}
                          {ev.hatcheryBn}
                        </AppText>
                        <AppText variant="caption" color={Colours.textSecondary}>
                          {formatNum(locale, ev.stockingDate)} · গড়{' '}
                          {formatNum(locale, ev.avgInitialWeight)}{' '}
                          {ev.weightUnit === 'g' ? 'গ্রাম' : 'কেজি'} · বায়োমাস ~
                          {formatNum(locale, ev.initialBiomassKg)} কেজি
                        </AppText>
                      </View>
                      <AppCurrency amount={ev.totalCost} variant="h3" weight="bold" />
                    </View>
                  </AppCard>
                ))
              )}
            </>
          ) : (
            <>
              <AppCard style={styles.formCard}>
                {destinationOptions.length === 0 ? (
                  <AppAlert
                    variant="info"
                    title="অন্য পুকুর পাওয়া যায়নি"
                    body="এক পুকুর থেকে অন্য পুকুরে মাছ স্থানান্তরের জন্য খামারে কমপক্ষে ২টি সক্রিয় পুকুর থাকতে হবে।"
                  />
                ) : (
                  <>
                    <SelectInput
                      label="গন্তব্য পুকুর (যে পুকুরে নেওয়া হবে)"
                      required
                      value={resolvedToPondId}
                      options={destinationOptions}
                      onSelect={setToPondId}
                      errorText={fieldErrors.toPondId}
                    />
                    <SelectInput
                      label="মাছের প্রজাতি"
                      required
                      value={transferSpeciesBn}
                      options={speciesOptions}
                      onSelect={setTransferSpeciesBn}
                      errorText={fieldErrors.speciesBn}
                    />
                    <View style={styles.twoCol}>
                      <View style={styles.colHalf}>
                        <NumericInput
                          label="মাছের সংখ্যা"
                          required
                          allowDecimal={false}
                          value={transferCountText}
                          onChangeText={setTransferCountText}
                          unit="টি"
                          errorText={fieldErrors.fishCount}
                        />
                      </View>
                      <View style={styles.colHalf}>
                        <NumericInput
                          label="আনুমানিক ওজন"
                          required
                          value={transferWeightText}
                          onChangeText={setTransferWeightText}
                          unit="কেজি"
                          errorText={fieldErrors.estimatedWeightKg}
                        />
                      </View>
                    </View>
                    <DateInput
                      label="স্থানান্তরের তারিখ"
                      value={transferDate}
                      onChange={setTransferDate}
                    />
                    <AppInput
                      label="স্থানান্তরের কারণ / নোট"
                      value={transferNotes}
                      onChangeText={setTransferNotes}
                      placeholder="যেমন: নার্সারি পুকুর থেকে বড় পুকুরে স্থানান্তর"
                    />
                    <PrimaryButton
                      title="স্থানান্তর সংরক্ষণ করুন"
                      leftIcon="check"
                      loading={saving}
                      onPress={() => {
                        void handleSaveTransfer();
                      }}
                    />
                  </>
                )}
              </AppCard>

              <AppHeading level="h3">
                সাম্প্রতিক পোনা স্থানান্তর ({formatNum(locale, farmTransfers.length)})
              </AppHeading>
              {farmTransfers.length === 0 ? (
                <EmptyState
                  artwork="pond"
                  title="কোনো পোনা স্থানান্তর হয়নি"
                  description="নার্সারি থেকে বড় পুকুরে মাছ সরানো হলে এখানে রেকর্ড দেখা যাবে।"
                />
              ) : (
                farmTransfers.map((tr) => (
                  <AppCard key={tr.id}>
                    <View style={styles.historyRow}>
                      <View style={styles.historyLeft}>
                        <AppText variant="bodySm" weight="bold">
                          {pondNameById.get(tr.fromPondId) ?? tr.fromPondId} →{' '}
                          {pondNameById.get(tr.toPondId) ?? tr.toPondId}
                        </AppText>
                        <AppText variant="caption" color={Colours.textSecondary}>
                          {formatNum(locale, tr.fishCount)}টি {tr.speciesBn} (~
                          {formatNum(locale, tr.estimatedWeightKg)} কেজি) ·{' '}
                          {formatNum(locale, tr.transferDate)}
                        </AppText>
                        {tr.notesBn ? (
                          <AppText variant="caption" color={Colours.textMuted}>
                            {tr.notesBn}
                          </AppText>
                        ) : null}
                      </View>
                      <StatusIndicator mode="badge" tone="positive" label="স্থানান্তর" />
                    </View>
                  </AppCard>
                ))
              )}
            </>
          )}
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
  },
  topbarSync: {
    alignSelf: 'center',
  },
  body: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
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
  unitToggle: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.sm,
    backgroundColor: Colours.paleGreen,
  },
  calcStrip: {
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.sm,
    padding: Spacing.sm,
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
  fieldGroup: {
    gap: 6,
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
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  historyLeft: {
    flex: 1,
    gap: 2,
  },
});
