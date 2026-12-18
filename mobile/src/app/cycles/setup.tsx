import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { ZodError } from 'zod';
import { Colours, ComponentSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import {
  closeCultureCycle,
  createCultureCycle,
  listCyclesByPond,
  listSpecies,
} from '@/repositories/pond-repository';
import { listFarmMembers } from '@/repositories/farm-repository';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppInput,
  AppLabel,
  AppText,
  ContextLockBar,
  DateInput,
  FilterChip,
  FilterChipRow,
  IconButton,
  PermissionGate,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  StatusIndicator,
  type SelectOption,
} from '@/components';

const CULTURE_METHOD_OPTIONS: SelectOption<string>[] = [
  { value: 'মিশ্র চাষ', label: 'মিশ্র চাষ (Polyculture)' },
  { value: 'আধা-নিবিড়', label: 'আধা-নিবিড় (Semi-Intensive)' },
  { value: 'একক চাষ', label: 'একক চাষ (Monoculture)' },
  { value: 'পোনা প্রতিপালন', label: 'নার্সারি / পোনা প্রতিপালন' },
];

export default function CycleSetupRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ pondId?: string }>();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { role, locale, selectedFarmId, selectedPondId, selectCycle } = useAppContext();

  const targetPondId =
    typeof params.pondId === 'string' && params.pondId ? params.pondId : selectedPondId;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [nameBn, setNameBn] = useState('ডিসেম্বর ২০২৬–মে ২০২৭');
  const [startDate, setStartDate] = useState('2026-12-17');
  const [expectedEndDate, setExpectedEndDate] = useState('2027-05-30');
  const [selectedSpeciesIds, setSelectedSpeciesIds] = useState<string[]>(['sp-pangas']);
  const [cultureMethodBn, setCultureMethodBn] = useState('মিশ্র চাষ');
  const [responsibleManagerBn, setResponsibleManagerBn] = useState('করিম উদ্দিন');
  const [notesBn, setNotesBn] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: speciesCatalog = [] } = useQuery({
    queryKey: ['species-catalog'],
    queryFn: () => listSpecies(db),
  });

  const { data: members = [] } = useQuery({
    queryKey: ['farm-members', selectedFarmId],
    queryFn: () => listFarmMembers(db, selectedFarmId),
  });

  const { data: cycles = [] } = useQuery({
    queryKey: ['cycles', targetPondId],
    enabled: Boolean(targetPondId),
    queryFn: () => listCyclesByPond(db, targetPondId),
  });

  const managerOptions: SelectOption<string>[] = [
    { value: 'করিম উদ্দিন', label: 'করিম উদ্দিন (ম্যানেজার)' },
    { value: 'আতিকুর রহমান', label: 'আতিকুর রহমান (মালিক)' },
    ...members
      .filter((m) => m.nameBn !== 'করিম উদ্দিন')
      .map((m) => ({ value: m.nameBn, label: `${m.nameBn} (${m.role})` })),
  ];

  const toggleSpecies = (spId: string) => {
    setSelectedSpeciesIds((prev) =>
      prev.includes(spId) ? prev.filter((id) => id !== spId) : [...prev, spId]
    );
  };

  const selectedSpeciesLabels = speciesCatalog
    .filter((s) => selectedSpeciesIds.includes(s.id))
    .map((s) => s.nameBn)
    .join(' ও ');

  const selectedSpeciesEnLabels = speciesCatalog
    .filter((s) => selectedSpeciesIds.includes(s.id))
    .map((s) => s.nameEn)
    .join(' & ');

  const handleNextStep = () => {
    setFieldErrors({});
    if (step === 1) {
      if (nameBn.trim().length < 2) {
        setFieldErrors({ nameBn: 'চাষ চক্রের নাম কমপক্ষে ২ অক্ষরের লিখুন' });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
        setFieldErrors({ startDate: 'সঠিক শুরুর তারিখ নির্বাচন করুন' });
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (selectedSpeciesIds.length === 0) {
        setFieldErrors({ speciesBn: 'অন্তত একটি মাছের প্রজাতি নির্বাচন করুন' });
        return;
      }
      setStep(3);
    }
  };

  const handleActivateCycle = async () => {
    setFieldErrors({});
    setSubmitError('');
    setSaving(true);
    try {
      const matchedMember = members.find((m) => m.nameBn === responsibleManagerBn);
      const created = await createCultureCycle(db, role, {
        pondId: targetPondId,
        nameBn: nameBn.trim(),
        cultureMethodBn,
        speciesIds: selectedSpeciesIds,
        speciesBn: selectedSpeciesLabels || 'পাঙ্গাস',
        speciesEn: selectedSpeciesEnLabels || 'Pangas',
        responsibleMemberId: matchedMember?.id ?? null,
        responsibleManagerBn,
        startDate,
        expectedEndDate: expectedEndDate || null,
        notesBn: notesBn.trim(),
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cycles'] }),
        queryClient.invalidateQueries({ queryKey: ['pond-entries'] }),
        queryClient.invalidateQueries({ queryKey: ['ponds'] }),
      ]);
      await selectCycle(created.id);
      router.back();
    } catch (err) {
      if (err instanceof ZodError) {
        const next: Record<string, string> = {};
        for (const issue of err.issues) {
          const key = String(issue.path[0] ?? 'form');
          next[key] = issue.message;
        }
        setFieldErrors(next);
      } else {
        setSubmitError(err instanceof Error ? err.message : 'সংরক্ষণে সমস্যা হয়েছে');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <PermissionGate routeKey="cycles/setup">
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
            {locale === 'en' ? 'Culture Cycle Setup' : 'চাষ চক্র সেটআপ'}
          </AppHeading>
          <StatusIndicator mode="sync" style={styles.topbarSync} />
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          <ContextLockBar showCycle={false} />

          {/* 3-Step Horizontal Step Pills */}
          <View style={styles.stepRow}>
            {[
              { n: 1 as const, label: '১. সময়কাল' },
              { n: 2 as const, label: '২. প্রজাতি' },
              { n: 3 as const, label: '৩. দায়িত্ব' },
            ].map((item) => {
              const active = step === item.n;
              return (
                <Pressable
                  key={item.n}
                  onPress={() => setStep(item.n)}
                  style={[styles.stepPill, active && styles.stepPillActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <AppText
                    variant="caption"
                    weight="bold"
                    color={active ? Colours.deepTeal : Colours.textSecondary}
                    numberOfLines={1}
                  >
                    {item.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {submitError ? (
            <AppAlert variant="danger" title="সংরক্ষণ ত্রুটি" body={submitError} />
          ) : null}

          <AppCard style={styles.formCard}>
            {step === 1 ? (
              <>
                <AppInput
                  label="চাষ চক্রের নাম"
                  required
                  value={nameBn}
                  onChangeText={(t) => {
                    setNameBn(t);
                    if (fieldErrors.nameBn) setFieldErrors((p) => ({ ...p, nameBn: '' }));
                  }}
                  placeholder="যেমন: ডিসেম্বর ২০২৬–মে ২০২৭"
                  errorText={fieldErrors.nameBn}
                />
                <View style={styles.twoCol}>
                  <View style={styles.colHalf}>
                    <DateInput
                      label="শুরুর তারিখ"
                      required
                      value={startDate}
                      onChange={setStartDate}
                      errorText={fieldErrors.startDate}
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <DateInput
                      label="সম্ভাব্য শেষ তারিখ"
                      value={expectedEndDate}
                      onChange={setExpectedEndDate}
                    />
                  </View>
                </View>
                <PrimaryButton
                  title="পরবর্তী ধাপ  ›"
                  onPress={handleNextStep}
                />
              </>
            ) : null}

            {step === 2 ? (
              <>
                <AppLabel required>মাছের প্রজাতি নির্বাচন করুন (একাধিক হতে পারে)</AppLabel>
                <FilterChipRow>
                  {speciesCatalog.map((sp) => (
                    <FilterChip
                      key={sp.id}
                      label={locale === 'en' ? sp.nameEn : sp.nameBn}
                      selected={selectedSpeciesIds.includes(sp.id)}
                      onPress={() => {
                        toggleSpecies(sp.id);
                        if (fieldErrors.speciesBn) setFieldErrors((p) => ({ ...p, speciesBn: '' }));
                      }}
                    />
                  ))}
                </FilterChipRow>
                {fieldErrors.speciesBn ? (
                  <AppText variant="caption" weight="semibold" color={Colours.error}>
                    {fieldErrors.speciesBn}
                  </AppText>
                ) : null}

                <SelectInput
                  label="চাষ পদ্ধতি"
                  value={cultureMethodBn}
                  options={CULTURE_METHOD_OPTIONS}
                  onSelect={setCultureMethodBn}
                />

                <View style={styles.twoCol}>
                  <SecondaryButton
                    title="পূর্ববর্তী"
                    onPress={() => setStep(1)}
                    style={styles.colHalf}
                  />
                  <PrimaryButton
                    title="পরবর্তী ধাপ  ›"
                    onPress={handleNextStep}
                    style={styles.colHalf}
                  />
                </View>
              </>
            ) : null}

            {step === 3 ? (
              <>
                <SelectInput
                  label="দায়িত্বপ্রাপ্ত ম্যানেজার"
                  value={responsibleManagerBn}
                  options={managerOptions}
                  onSelect={setResponsibleManagerBn}
                />

                <AppInput
                  label="চক্রের লক্ষ্যমাত্রা / নোট (ঐচ্ছিক)"
                  value={notesBn}
                  onChangeText={setNotesBn}
                  placeholder="যেমন: লক্ষ্যমাত্রা ২,৫০০ কেজি উৎপাদন"
                />

                <View style={styles.summaryBox}>
                  <AppText variant="caption" weight="bold" color={Colours.forestText}>
                    চক্রের সারসংক্ষেপ: {nameBn}
                  </AppText>
                  <AppText variant="caption" color={Colours.textSecondary}>
                    প্রজাতি: {selectedSpeciesLabels || 'নির্ধারিত নয়'} · পদ্ধতি: {cultureMethodBn}
                  </AppText>
                </View>

                <View style={styles.twoCol}>
                  <SecondaryButton
                    title="পূর্ববর্তী"
                    onPress={() => setStep(2)}
                    style={styles.colHalf}
                  />
                  <PrimaryButton
                    title="চক্র চালু করুন"
                    leftIcon="check"
                    loading={saving}
                    onPress={() => {
                      void handleActivateCycle();
                    }}
                    style={styles.colHalf}
                  />
                </View>
              </>
            ) : null}
          </AppCard>

          {/* Existing & Historical Cycles for Selected Pond */}
          {cycles.length > 0 ? (
            <View style={styles.historyBlock}>
              <AppHeading level="h3">
                এই পুকুরের পূর্ববর্তী ও চলমান চক্র ({formatNum(locale, cycles.length)})
              </AppHeading>
              {cycles.map((c) => (
                <AppCard key={c.id}>
                  <View style={styles.cycleTopRow}>
                    <View style={{ flex: 1 }}>
                      <AppText variant="bodySm" weight="bold">
                        {c.nameBn}
                      </AppText>
                      <AppText variant="caption" color={Colours.textSecondary}>
                        {c.speciesBn} · শুরু {formatNum(locale, c.startDate)}
                      </AppText>
                    </View>
                    <StatusIndicator
                      mode="badge"
                      tone={c.status === 'ACTIVE' ? 'positive' : 'neutral'}
                      label={c.status === 'ACTIVE' ? 'সক্রিয়' : 'সমাপ্ত'}
                    />
                  </View>
                  {c.status === 'ACTIVE' ? (
                    <SecondaryButton
                      size="sm"
                      title="চক্রটি সমাপ্ত ঘোষণা করুন"
                      onPress={async () => {
                        await closeCultureCycle(
                          db,
                          c.id,
                          new Date().toISOString().slice(0, 10),
                          'user-local',
                          'আতিকুর রহমান',
                          selectedFarmId
                        );
                        await queryClient.invalidateQueries({ queryKey: ['cycles', targetPondId] });
                        await queryClient.invalidateQueries({ queryKey: ['pond-entries'] });
                      }}
                    />
                  ) : null}
                </AppCard>
              ))}
            </View>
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
  },
  topbarSync: {
    alignSelf: 'center',
  },
  body: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  stepRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  stepPill: {
    flex: 1,
    minHeight: 42,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colours.border,
    backgroundColor: Colours.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  stepPillActive: {
    borderColor: Colours.deepTeal,
    borderWidth: 1.5,
    backgroundColor: Colours.paleGreen,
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
  summaryBox: {
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.md,
    padding: Spacing.md,
    gap: 2,
  },
  historyBlock: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  cycleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
});
