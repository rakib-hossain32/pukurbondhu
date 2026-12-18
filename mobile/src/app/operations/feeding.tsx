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
  InsufficientStockError,
  listFeedLogsByCycle,
  listFeedProducts,
  recordQuickFeeding,
  undoQuickFeeding,
} from '@/repositories/feeding-repository';
import { listCyclesByPond } from '@/repositories/pond-repository';
import { formatNum } from '@/utils/formatters';
import type { FeedingSession } from '@/types/domain';
import {
  AppAlert,
  AppCard,
  AppCurrency,
  AppHeading,
  AppIcon,
  AppInput,
  AppLabel,
  AppText,
  ContextLockBar,
  DateInput,
  FilterChip,
  FilterChipRow,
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

const PRESET_KG = [5, 10, 15, 20, 25, 40] as const;

const SESSION_OPTIONS: SelectOption<FeedingSession>[] = [
  { value: 'morning', label: 'সকাল (Morning)' },
  { value: 'noon', label: 'দুপুর (Noon)' },
  { value: 'afternoon', label: 'বিকাল (Afternoon)' },
  { value: 'evening', label: 'সন্ধ্যা (Evening)' },
];

export default function QuickFeedingRoute() {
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

  const [selectedFeedId, setSelectedFeedId] = useState<string>('');
  const [qtyText, setQtyText] = useState<string>('20');
  const [qtyUnit, setQtyUnit] = useState<'kg' | 'g'>('kg');
  const [feedingSession, setFeedingSession] = useState<FeedingSession>('morning');
  const [recordedByBn, setRecordedByBn] = useState<string>(profile.nameBn);
  const [feedDate, setFeedDate] = useState<string>('2026-12-17');
  const [feedTime, setFeedTime] = useState<string>('08:30');
  const [notesBn, setNotesBn] = useState<string>('');
  const [overrideReasonBn, setOverrideReasonBn] = useState<string>('');
  const [showOptional, setShowOptional] = useState<boolean>(false);

  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [lastSavedLog, setLastSavedLog] = useState<{
    id: string;
    qtyKg: number;
    feedName: string;
  } | null>(null);

  const { data: feeds = [], isLoading: loadingFeeds } = useQuery({
    queryKey: ['feeds', selectedFarmId],
    queryFn: () => listFeedProducts(db, selectedFarmId),
  });

  const { data: cycles = [] } = useQuery({
    queryKey: ['cycles', selectedPondId],
    enabled: Boolean(selectedPondId),
    queryFn: () => listCyclesByPond(db, selectedPondId),
  });

  const activeCycle = useMemo(() => {
    const bySelected = cycles.find((c) => c.id === selectedCycleId);
    if (bySelected && bySelected.status === 'ACTIVE') return bySelected;
    return cycles.find((c) => c.status === 'ACTIVE') ?? cycles[0] ?? null;
  }, [cycles, selectedCycleId]);

  const effectiveCycleId = activeCycle?.id ?? '';

  const { data: cycleFeedLogs = [] } = useQuery({
    queryKey: ['feed-logs', effectiveCycleId],
    enabled: Boolean(effectiveCycleId),
    queryFn: () => listFeedLogsByCycle(db, effectiveCycleId),
  });

  const selectedFeed = useMemo(
    () => feeds.find((f) => f.id === selectedFeedId) ?? feeds[0] ?? null,
    [feeds, selectedFeedId]
  );

  const lastLog = useMemo(
    () => cycleFeedLogs.find((l) => l.quantityKg < 500) ?? cycleFeedLogs[0] ?? null,
    [cycleFeedLogs]
  );

  const feedOptions: SelectOption<string>[] = feeds.map((f) => ({
    value: f.id,
    label: `${f.nameBn} (${locale === 'en' ? 'Stock:' : 'স্টক:'} ${formatNum(
      locale,
      f.remainingKg
    )} কেজি)`,
  }));

  const rawQtyNum = Number(qtyText) || 0;
  const qtyInKg = qtyUnit === 'g' ? Math.round((rawQtyNum / 1000) * 100) / 100 : rawQtyNum;
  const invalidQty = qtyInKg <= 0;
  const exceedsStock = Boolean(selectedFeed && qtyInKg > selectedFeed.remainingKg);
  const estCostSnapshot = selectedFeed
    ? Math.round(qtyInKg * selectedFeed.pricePerKg)
    : 0;

  const invalidateOpsQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['feeds', selectedFarmId] }),
      queryClient.invalidateQueries({ queryKey: ['feed-logs'] }),
      queryClient.invalidateQueries({ queryKey: ['pond-entries'] }),
      queryClient.invalidateQueries({ queryKey: ['inventory-movements', selectedFarmId] }),
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] }),
    ]);
  };

  const executeSave = async (overrideProductId?: string, overrideQtyKg?: number) => {
    setErrorMsg('');
    const targetFeed = overrideProductId
      ? feeds.find((f) => f.id === overrideProductId) ?? selectedFeed
      : selectedFeed;
    const finalQtyKg = overrideQtyKg ?? qtyInKg;

    if (!targetFeed) {
      setErrorMsg('এই খামারে এখনো কোনো খাদ্য পণ্য যোগ করা হয়নি।');
      return;
    }
    if (!effectiveCycleId) {
      setErrorMsg('খাদ্য এন্ট্রি দেওয়ার আগে এই পুকুরে একটি চাষ চক্র চালু করুন।');
      return;
    }
    if (finalQtyKg <= 0) {
      setErrorMsg('খাদ্যের পরিমাণ ০ কেজির বেশি হতে হবে।');
      return;
    }
    if (finalQtyKg > targetFeed.remainingKg && overrideReasonBn.trim().length < 3) {
      setErrorMsg(
        `স্টকে মাত্র ${formatNum(
          locale,
          targetFeed.remainingKg
        )} কেজি আছে! সীমা অতিক্রম করতে অনুগ্রহ করে নিচে কারণ লিখুন অথবা ইনভেন্টরি থেকে ক্রয় যোগ করুন।`
      );
      return;
    }

    setSaving(true);
    try {
      const res = await recordQuickFeeding(db, {
        farmId: selectedFarmId,
        pondId: selectedPondId,
        cycleId: effectiveCycleId,
        feedProductId: targetFeed.id,
        feedDate,
        feedTime: feedTime.trim() || '08:30',
        feedingSession,
        quantityKg: finalQtyKg,
        recordedById: profile.id === 'worker' ? 'm-3' : `role-${profile.id}`,
        recordedByBn: recordedByBn.trim() || profile.nameBn,
        overrideReasonBn:
          finalQtyKg > targetFeed.remainingKg ? overrideReasonBn.trim() : null,
        notesBn: notesBn.trim(),
      });

      await invalidateOpsQueries();
      setLastSavedLog({
        id: res.feedLog.id,
        qtyKg: res.feedLog.quantityKg,
        feedName: res.feedLog.feedNameSnapshotBn,
      });
      setNotesBn('');
      setOverrideReasonBn('');
    } catch (err) {
      if (err instanceof InsufficientStockError) {
        setErrorMsg(
          'অপর্যাপ্ত খাদ্য স্টক — স্টক হালনাগাদ করুন অথবা অনুমোদিত ওভাররাইড কারণ লিখুন।'
        );
      } else if (err instanceof ZodError) {
        setErrorMsg(err.issues[0]?.message ?? 'তথ্যের মান সঠিক নয়');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'সংরক্ষণে সমস্যা হয়েছে');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRepeatLast = async () => {
    if (!lastLog) return;
    setSelectedFeedId(lastLog.feedProductId);
    setQtyUnit('kg');
    setQtyText(String(lastLog.quantityKg));
    await executeSave(lastLog.feedProductId, lastLog.quantityKg);
  };

  const handleUndoLast = async () => {
    if (!lastSavedLog) return;
    setSaving(true);
    try {
      await undoQuickFeeding(
        db,
        lastSavedLog.id,
        profile.id === 'worker' ? 'm-3' : `role-${profile.id}`,
        profile.nameBn
      );
      await invalidateOpsQueries();
      setLastSavedLog(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'পূর্বাবস্থায় ফেরানো যায়নি');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PermissionGate routeKey="operations/feeding">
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
            {locale === 'en' ? 'Quick Feeding Entry' : 'দ্রুত খাদ্য এন্ট্রি'}
          </AppHeading>
          <StatusIndicator mode="sync" style={styles.topbarSync} />
        </View>

        {loadingFeeds ? (
          <LoadingState message="খাদ্য ও পুকুরের তথ্য লোড হচ্ছে..." />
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
                title="এই পুকুরে সক্রিয় চাষ চক্র নেই"
                body="খাদ্য এন্ট্রি দেওয়ার আগে একটি চাষ চক্র চালু করুন বা সক্রিয় পুকুর বদলান।"
                ctaLabel="চক্র সেটআপ করুন"
                onPress={() => router.push(`/cycles/setup?pondId=${selectedPondId}`)}
              />
            ) : null}

            {/* Undo Last Saved Feed Confirmation Strip */}
            {lastSavedLog ? (
              <View style={styles.undoBanner}>
                <View style={styles.undoTextCol}>
                  <AppText variant="bodySm" weight="bold" color={Colours.forestText}>
                    সংরক্ষিত: {formatNum(locale, lastSavedLog.qtyKg)} কেজি ({lastSavedLog.feedName})
                  </AppText>
                  <AppText variant="caption" color={Colours.textSecondary}>
                    স্টক থেকে স্বয়ংক্রিয়ভাবে বিয়োগ করা হয়েছে
                  </AppText>
                </View>
                <TertiaryButton
                  appearance="soft"
                  size="sm"
                  title="বাতিল (Undo)"
                  onPress={() => {
                    void handleUndoLast();
                  }}
                />
              </View>
            ) : null}

            {/* 1-Tap Repeat Last Feed */}
            {lastLog ? (
              <Pressable
                onPress={() => {
                  void handleRepeatLast();
                }}
                disabled={saving}
                style={({ pressed }) => [styles.repeatBtn, pressed && { opacity: 0.86 }]}
                accessibilityRole="button"
                accessibilityLabel="Repeat last feed in 1 tap"
              >
                <View style={styles.repeatLeft}>
                  <AppText variant="bodySm" weight="bold" color={Colours.deepTeal}>
                    গতকালের মতো দিন: {formatNum(locale, lastLog.quantityKg)} কেজি (
                    {lastLog.feedNameSnapshotBn})
                  </AppText>
                </View>
                <View style={styles.tapBadge}>
                  <AppText variant="micro" weight="bold" color={Colours.deepTeal}>
                    ১-ট্যাপ
                  </AppText>
                </View>
              </Pressable>
            ) : null}

            {errorMsg ? (
              <AppAlert variant="danger" title="খাদ্য এন্ট্রি সতর্কতা" body={errorMsg} />
            ) : null}

            <AppCard style={styles.formCard}>
              <SelectInput
                label="খাদ্যের ধরন নির্বাচন করুন"
                required
                value={selectedFeed?.id ?? null}
                options={feedOptions}
                onSelect={(id) => {
                  setSelectedFeedId(id);
                  setErrorMsg('');
                }}
                rightLabelSlot={
                  <TertiaryButton
                    appearance="link"
                    size="sm"
                    title="মজুদ দেখুন"
                    onPress={() => router.push('/operations/inventory')}
                  />
                }
                helperText={
                  selectedFeed
                    ? `${selectedFeed.brandBn} · ${selectedFeed.feedTypeBn}`
                    : 'ইনভেন্টরি থেকে খাদ্য যোগ করুন'
                }
              />

              <NumericInput
                label="খাদ্যের পরিমাণ"
                required
                value={qtyText}
                onChangeText={(val) => {
                  setQtyText(val);
                  if (errorMsg) setErrorMsg('');
                }}
                rightLabelSlot={
                  <View style={styles.qtyRightRow}>
                    <AppText variant="caption" color={Colours.textSecondary}>
                      দৈনিক গড়: ১৮–২২ কেজি
                    </AppText>
                    <Pressable
                      onPress={() => {
                        setQtyUnit((u) => (u === 'kg' ? 'g' : 'kg'));
                        setQtyText((v) =>
                          qtyUnit === 'kg'
                            ? String(Math.round((Number(v) || 0) * 1000))
                            : String(Math.round(((Number(v) || 0) / 1000) * 100) / 100)
                        );
                      }}
                      hitSlop={8}
                      style={styles.unitBtn}
                    >
                      <AppText variant="micro" weight="bold" color={Colours.deepTeal}>
                        {qtyUnit === 'kg' ? 'কেজি ↔' : 'গ্রাম ↔'}
                      </AppText>
                    </Pressable>
                  </View>
                }
                unit={qtyUnit === 'kg' ? 'কেজি' : 'গ্রাম'}
                errorText={invalidQty ? 'খাদ্যের পরিমাণ ০-এর বেশি হতে হবে।' : undefined}
                warningText={
                  !invalidQty && exceedsStock && selectedFeed
                    ? `সতর্কতা: স্টকে মাত্র ${formatNum(
                        locale,
                        selectedFeed.remainingKg
                      )} কেজি বাকি আছে।`
                    : undefined
                }
              />

              {/* Quick Preset Chips */}
              <FilterChipRow>
                {PRESET_KG.map((v) => (
                  <FilterChip
                    key={v}
                    label={`${formatNum(locale, v)} কেজি`}
                    selected={qtyUnit === 'kg' && Number(qtyText) === v}
                    onPress={() => {
                      setQtyUnit('kg');
                      setQtyText(String(v));
                      setErrorMsg('');
                    }}
                  />
                ))}
              </FilterChipRow>

              {/* Required Stock Guard Override Input if exceeding remaining stock */}
              {!invalidQty && exceedsStock ? (
                <AppInput
                  label="স্টক সীমা অতিক্রমের কারণ (অডিট নোট)"
                  required
                  value={overrideReasonBn}
                  onChangeText={setOverrideReasonBn}
                  placeholder="যেমন: নতুন ক্রয় রসিদ এখনো ইনভেন্টরিতে তোলা হয়নি"
                />
              ) : null}

              {/* Financial Feed Snapshot Strictly Gated by canSeeFinance (Hidden from Worker/Manager) */}
              {profile.canSeeFinance && selectedFeed ? (
                <View style={styles.costSnapRow}>
                  <AppText variant="caption" color={Colours.textSecondary}>
                    আনুমানিক খাদ্য মূল্য (স্ন্যাপশট)
                  </AppText>
                  <AppCurrency amount={estCostSnapshot} variant="bodySm" weight="bold" />
                </View>
              ) : null}

              {/* Progressive Disclosure for Session, Recorder, Date/Time & Notes */}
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
                      <SelectInput
                        label="খাবারের বেলা"
                        value={feedingSession}
                        options={SESSION_OPTIONS}
                        onSelect={setFeedingSession}
                      />
                    </View>
                    <View style={styles.colHalf}>
                      <AppInput
                        label="লিপিবদ্ধকারী"
                        value={recordedByBn}
                        onChangeText={setRecordedByBn}
                      />
                    </View>
                  </View>

                  <View style={styles.twoCol}>
                    <View style={styles.colHalf}>
                      <DateInput
                        label="তারিখ"
                        value={feedDate}
                        onChange={setFeedDate}
                      />
                    </View>
                    <View style={styles.colHalf}>
                      <AppInput
                        label="সময়"
                        latinOnly
                        value={feedTime}
                        onChangeText={setFeedTime}
                        placeholder="08:30"
                      />
                    </View>
                  </View>

                  <AppInput
                    label="মন্তব্য / পর্যবেক্ষণ"
                    value={notesBn}
                    onChangeText={setNotesBn}
                    placeholder="মাছ স্বাভাবিকভাবে খাবার খাচ্ছে"
                  />
                </View>
              ) : null}

              <PrimaryButton
                title="সংরক্ষণ করুন (অফলাইন প্রস্তুত)"
                leftIcon="check"
                loading={saving}
                onPress={() => {
                  void executeSave();
                }}
              />
            </AppCard>

            {/* Recent Cycle Feed History */}
            {cycleFeedLogs.length > 0 ? (
              <View style={styles.historyBlock}>
                <AppHeading level="h3">
                  সাম্প্রতিক খাদ্য প্রয়োগ ({formatNum(locale, cycleFeedLogs.length)})
                </AppHeading>
                {cycleFeedLogs.slice(0, 5).map((fl) => (
                  <AppCard key={fl.id}>
                    <View style={styles.logRow}>
                      <View style={styles.logLeft}>
                        <AppText variant="bodySm" weight="bold">
                          {fl.feedNameSnapshotBn}
                        </AppText>
                        <AppText variant="caption" color={Colours.textSecondary}>
                          {formatNum(locale, fl.feedDate)} · {fl.feedTime} · {fl.recordedByBn}
                        </AppText>
                      </View>
                      <StatusIndicator
                        mode="badge"
                        tone="positive"
                        label={`${formatNum(locale, fl.quantityKg)} কেজি`}
                      />
                    </View>
                  </AppCard>
                ))}
              </View>
            ) : null}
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
  undoBanner: {
    backgroundColor: Colours.paleGreen,
    borderWidth: 1,
    borderColor: '#C5E1D6',
    borderRadius: Radii.md,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  undoTextCol: {
    flex: 1,
    gap: 2,
  },
  repeatBtn: {
    minHeight: 48,
    backgroundColor: Colours.paleGreen,
    borderWidth: 1,
    borderColor: '#C5E1D6',
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  repeatLeft: {
    flex: 1,
  },
  tapBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colours.surfaceWhite,
  },
  formCard: {
    gap: Spacing.md,
  },
  qtyRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unitBtn: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.sm,
    backgroundColor: Colours.paleGreen,
  },
  costSnapRow: {
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  colHalf: {
    flex: 1,
    minWidth: 0,
  },
  historyBlock: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  logLeft: {
    flex: 1,
    gap: 2,
  },
});
