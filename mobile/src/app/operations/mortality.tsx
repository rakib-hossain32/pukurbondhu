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
  listMortalityLogsByCycle,
  recordMortalityLog,
} from '@/repositories/monitoring-repository';
import { listCyclesByPond, listSpecies } from '@/repositories/pond-repository';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppIcon,
  AppInput,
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
  type SelectOption,
} from '@/components';

export default function MortalityRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { locale, profile, selectedFarmId, selectedPondId, selectedCycleId } =
    useAppContext();

  const [countText, setCountText] = useState('4');
  const [weightKgText, setWeightKgText] = useState('1.6');
  const [speciesBn, setSpeciesBn] = useState('পাঙ্গাস');
  const [symptomsBn, setSymptomsBn] = useState(
    'পানির উপর ভেসে থাকা ও দুর্বল সাঁতার'
  );
  const [behaviourBn, setBehaviourBn] = useState('');
  const [actionTakenBn, setActionTakenBn] = useState(
    'মৃত মাছ নিরাপদে মাটি চাপা দেওয়া হয়েছে ও বিশেষজ্ঞের পরামর্শ চাওয়া হয়েছে।'
  );
  const [historicInputNote, setHistoricInputNote] = useState('');
  const [recordedDate, setRecordedDate] = useState('2026-12-17');
  const [consultedOfficer, setConsultedOfficer] = useState(true);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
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
    const bySelected = cycles.find((c) => c.id === selectedCycleId);
    if (bySelected && bySelected.status === 'ACTIVE') return bySelected;
    return cycles.find((c) => c.status === 'ACTIVE') ?? cycles[0] ?? null;
  }, [cycles, selectedCycleId]);

  const effectiveCycleId = activeCycle?.id ?? '';

  useEffect(() => {
    if (activeCycle?.speciesBn) {
      setSpeciesBn(activeCycle.speciesBn);
    }
  }, [activeCycle?.speciesBn]);

  const { data: mortalityLogs = [], isLoading } = useQuery({
    queryKey: ['mortality-logs', effectiveCycleId],
    enabled: Boolean(effectiveCycleId),
    queryFn: () => listMortalityLogsByCycle(db, effectiveCycleId),
  });

  const speciesOptions: SelectOption<string>[] = useMemo(() => {
    const base = speciesCatalog.map((s) => ({ value: s.nameBn, label: s.nameBn }));
    if (activeCycle?.speciesBn && !base.some((o) => o.value === activeCycle.speciesBn)) {
      return [{ value: activeCycle.speciesBn, label: activeCycle.speciesBn }, ...base];
    }
    return base;
  }, [speciesCatalog, activeCycle?.speciesBn]);

  const handleSave = async () => {
    setErrorMsg('');
    setSavedNotice('');
    if (!effectiveCycleId) {
      setErrorMsg('মৃত্যুহার রেকর্ড করার আগে এই পুকুরে একটি চাষ চক্র চালু করুন।');
      return;
    }

    const deadCount = Math.trunc(Number(countText) || 0);
    if (deadCount <= 0) {
      setErrorMsg('মৃত মাছের সংখ্যা ০-এর বেশি হতে হবে।');
      return;
    }

    setSaving(true);
    try {
      const combinedAction = historicInputNote.trim()
        ? `${actionTakenBn.trim()} · নথিভুক্ত উপকরণ: ${historicInputNote.trim()}`
        : actionTakenBn.trim();

      await recordMortalityLog(db, {
        farmId: selectedFarmId,
        pondId: selectedPondId,
        cycleId: effectiveCycleId,
        recordedDate,
        recordedTime: '09:00',
        speciesBn: speciesBn.trim() || 'পাঙ্গাস',
        mortalityCount: deadCount,
        estimatedWeightKg: weightKgText.trim() ? Number(weightKgText) || 0 : null,
        symptomsBn: symptomsBn.trim(),
        fishBehaviourBn: behaviourBn.trim(),
        actionTakenBn: combinedAction,
        consultedOfficer,
        nonDiagnosticDisclaimerAccepted: true,
        photoUri,
        recordedByBn: profile.nameBn,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['mortality-logs', effectiveCycleId] }),
        queryClient.invalidateQueries({ queryKey: ['pond-entries'] }),
      ]);
      setHistoricInputNote('');
      setPhotoUri(null);
      setSavedNotice(
        'স্বাস্থ্য ও মৃত্যুহার লগ নিরাপদে সংরক্ষিত হয়েছে। প্রয়োজনে উপজেলা মৎস্য কর্মকর্তার সাথে যোগাযোগ করুন।'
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
    <PermissionGate routeKey="operations/mortality">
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
            {locale === 'en' ? 'Fish Health & Mortality' : 'মাছের স্বাস্থ্য ও মৃত্যুহার'}
          </AppHeading>
          <StatusIndicator mode="sync" style={styles.topbarSync} />
        </View>

        {isLoading ? (
          <LoadingState message="স্বাস্থ্য ও মৃত্যুহার রেকর্ড লোড হচ্ছে..." />
        ) : (
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            <ContextLockBar />

            {/* Mandatory Non-Diagnostic Guardrail Alert — Zero Auto-Prescriptions */}
            <AppAlert
              variant="info"
              icon="shield"
              title="দায়িত্বশীল নির্দেশিকা"
              body="সতর্কতা: অ্যাপটি স্বয়ংক্রিয়ভাবে কোনো অ্যান্টিবায়োটিক বা ওষুধের ডোজ নির্ধারণ করে না। লক্ষণ অনুযায়ী মৎস্য বিশেষজ্ঞের পরামর্শ নিন।"
            />

            {!activeCycle ? (
              <AppAlert
                variant="warning"
                mode="tiered"
                title="সক্রিয় চাষ চক্র পাওয়া যায়নি"
                body="স্বাস্থ্য লগ যুক্ত করতে পুকুরে একটি চাষ চক্র চালু করুন।"
                ctaLabel="চক্র সেটআপ করুন"
                onPress={() => router.push(`/cycles/setup?pondId=${selectedPondId}`)}
              />
            ) : null}

            {savedNotice ? (
              <AppAlert variant="info" title="লগ সংরক্ষিত" body={savedNotice} />
            ) : null}
            {errorMsg ? (
              <AppAlert variant="danger" title="এন্ট্রি ত্রুটি" body={errorMsg} />
            ) : null}

            <AppCard style={styles.formCard}>
              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <NumericInput
                    label="মৃত মাছের সংখ্যা"
                    required
                    allowDecimal={false}
                    value={countText}
                    onChangeText={setCountText}
                    unit="টি"
                  />
                </View>
                <View style={styles.colHalf}>
                  <NumericInput
                    label="আনুমানিক ওজন (কেজি)"
                    value={weightKgText}
                    onChangeText={setWeightKgText}
                    unit="কেজি"
                  />
                </View>
              </View>

              <SelectInput
                label="মাছের প্রজাতি"
                required
                value={speciesBn}
                options={speciesOptions}
                onSelect={setSpeciesBn}
              />

              <AppInput
                label="পর্যবেক্ষিত লক্ষণ ও আচরণ"
                value={symptomsBn}
                onChangeText={setSymptomsBn}
                placeholder="যেমন: পানির উপর ভেসে থাকা ও দুর্বল সাঁতার"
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
                  <DateInput
                    label="পর্যবেক্ষণের তারিখ"
                    value={recordedDate}
                    onChange={setRecordedDate}
                  />
                  <AppInput
                    label="মাছের আচরণ (ঐচ্ছিক)"
                    value={behaviourBn}
                    onChangeText={setBehaviourBn}
                    placeholder="যেমন: খাবারের প্রতি অনীহা বা কিনারায় ভিড়"
                  />
                  <AppInput
                    label="গৃহীত পদক্ষেপ / অপসারণ নোট"
                    value={actionTakenBn}
                    onChangeText={setActionTakenBn}
                  />
                  <AppInput
                    label="ব্যবহৃত উপকরণ রেকর্ড (ঐচ্ছিক — কেবল ঐতিহাসিক নথি)"
                    value={historicInputNote}
                    onChangeText={setHistoricInputNote}
                    placeholder="কোনো উপকরণ দিলে নাম ও পরামর্শদাতার নাম লিখুন"
                  />
                  <Pressable
                    onPress={() =>
                      setPhotoUri((p) => (p ? null : 'local://fish-observation.jpg'))
                    }
                    style={[styles.uploadBox, Boolean(photoUri) && styles.uploadBoxActive]}
                  >
                    <AppIcon
                      name={photoUri ? 'check' : 'camera'}
                      size={IconSizes.md}
                      color={Colours.deepTeal}
                    />
                    <AppText variant="bodySm" weight="semibold" color={Colours.forestText}>
                      {photoUri
                        ? 'ছবি লোকালি সংযুক্ত করা হয়েছে'
                        : 'মাছ বা পুকুরের ছবি যুক্ত করুন'}
                    </AppText>
                  </Pressable>
                  <Pressable
                    onPress={() => setConsultedOfficer((v) => !v)}
                    style={[
                      styles.consultRow,
                      consultedOfficer && styles.consultRowActive,
                    ]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: consultedOfficer }}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        consultedOfficer && styles.checkboxChecked,
                      ]}
                    >
                      {consultedOfficer ? (
                        <AppIcon name="check" size={14} color="#FFFFFF" />
                      ) : null}
                    </View>
                    <AppText variant="bodySm" weight="semibold" color={Colours.forestText} style={{ flex: 1 }}>
                      মৎস্য কর্মকর্তা / বিশেষজ্ঞের পরামর্শ চাওয়া হয়েছে
                    </AppText>
                  </Pressable>
                </View>
              ) : null}

              <PrimaryButton
                title="মৃত্যুহার সংরক্ষণ করুন"
                leftIcon="check"
                loading={saving}
                onPress={() => {
                  void handleSave();
                }}
              />
            </AppCard>

            {/* Consultation & Mortality History */}
            <AppHeading level="h3">
              স্বাস্থ্য ও পরামর্শ ইতিহাস ({formatNum(locale, mortalityLogs.length)})
            </AppHeading>
            {mortalityLogs.length === 0 ? (
              <EmptyState
                artwork="pond"
                title="কোনো মৃত্যুহার বা অসুস্থতা লগ নেই"
                description="মাছের কোনো অস্বাভাবিক মৃত্যু বা লক্ষণ দেখা গেলে এখানে রেকর্ড করুন।"
              />
            ) : (
              mortalityLogs.map((ml) => (
                <AppCard key={ml.id}>
                  <View style={styles.histTop}>
                    <AppText variant="bodySm" weight="bold">
                      {ml.speciesBn} · {formatNum(locale, ml.mortalityCount)}টি মাছ
                      {ml.estimatedWeightKg
                        ? ` (~${formatNum(locale, ml.estimatedWeightKg)} কেজি)`
                        : ''}
                    </AppText>
                    <StatusIndicator
                      mode="badge"
                      tone={ml.consultedOfficer ? 'positive' : 'warning'}
                      label={ml.consultedOfficer ? 'পরামর্শকৃত' : 'পর্যবেক্ষণ'}
                    />
                  </View>
                  <AppText variant="caption" color={Colours.textSecondary}>
                    {formatNum(locale, ml.recordedDate)} · লক্ষণ:{' '}
                    {ml.symptomsBn || 'উল্লেখ নেই'}
                  </AppText>
                  {ml.actionTakenBn ? (
                    <AppText variant="caption" color={Colours.textMuted}>
                      পদক্ষেপ: {ml.actionTakenBn} ({ml.recordedByBn})
                    </AppText>
                  ) : null}
                </AppCard>
              ))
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
  consultRow: {
    minHeight: 48,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colours.border,
    backgroundColor: Colours.softSurface,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  consultRowActive: {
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
  histTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
});
