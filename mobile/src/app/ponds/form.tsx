import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { ZodError } from 'zod';
import { Colours, ComponentSizes, IconSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { convertArea, formatAreaSummary } from '@/domain/area';
import {
  archivePond,
  createPond,
  getPondById,
  updatePond,
} from '@/repositories/pond-repository';
import { formatNum } from '@/utils/formatters';
import type { AreaUnit } from '@/types/domain';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppIcon,
  AppInput,
  AppLabel,
  AppModal,
  AppText,
  ContextLockBar,
  DestructiveButton,
  IconButton,
  LoadingState,
  NumericInput,
  PermissionGate,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  StatusIndicator,
  type SelectOption,
} from '@/components';

const AREA_UNIT_OPTIONS: SelectOption<AreaUnit>[] = [
  { value: 'decimal', label: 'শতাংশ (Decimal)' },
  { value: 'bigha', label: 'বিঘা (Bigha · ৩৩ শতাংশ)' },
  { value: 'acre', label: 'একর (Acre · ১০০ শতাংশ)' },
  { value: 'hectare', label: 'হেক্টর (Hectare · ২৪৭.১১)' },
];

const POND_TYPE_OPTIONS: SelectOption<string>[] = [
  { value: 'মাটির পুকুর (স্থায়ী)', label: 'মাটির পুকুর (স্থায়ী)' },
  { value: 'নার্সারি পুকুর', label: 'নার্সারি পুকুর' },
  { value: 'আধা-পাকা পাড়', label: 'আধা-পাকা পাড়' },
  { value: 'হ্যাচারি ট্যাংক', label: 'হ্যাচারি ট্যাংক' },
];

const CULTURE_SYSTEM_OPTIONS: SelectOption<string>[] = [
  { value: 'মিশ্র চাষ', label: 'মিশ্র চাষ (Polyculture)' },
  { value: 'আধা-নিবিড়', label: 'আধা-নিবিড় (Semi-Intensive)' },
  { value: 'একক চাষ', label: 'একক চাষ (Monoculture)' },
  { value: 'পোনা প্রতিপালন', label: 'পোনা প্রতিপালন (Nursery)' },
];

export default function PondFormRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ pondId?: string }>();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { role, locale, profile, selectedFarmId, selectPond } = useAppContext();

  const editingPondId = typeof params.pondId === 'string' && params.pondId ? params.pondId : null;
  const isEdit = Boolean(editingPondId);

  const [nameBn, setNameBn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [areaValueText, setAreaValueText] = useState('40');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('decimal');
  const [depthText, setDepthText] = useState('6');
  const [pondTypeBn, setPondTypeBn] = useState('মাটির পুকুর (স্থায়ী)');
  const [cultureSystemBn, setCultureSystemBn] = useState('মিশ্র চাষ');
  const [locationBn, setLocationBn] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [showOptional, setShowOptional] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);

  const { data: existingPond, isLoading: loadingPond } = useQuery({
    queryKey: ['pond-detail', editingPondId],
    enabled: Boolean(editingPondId),
    queryFn: () => getPondById(db, editingPondId!),
  });

  useEffect(() => {
    if (existingPond) {
      setNameBn(existingPond.nameBn);
      setNameEn(existingPond.nameEn);
      setAreaValueText(String(existingPond.areaValue));
      setAreaUnit(existingPond.areaUnit);
      setDepthText(
        existingPond.waterDepthFt !== null ? String(existingPond.waterDepthFt) : ''
      );
      setPondTypeBn(existingPond.pondTypeBn);
      setCultureSystemBn(existingPond.cultureSystemBn);
      setLocationBn(existingPond.locationBn || '');
      setImageUri(existingPond.imageUri);
      if (existingPond.locationBn || existingPond.cultureSystemBn) {
        setShowOptional(true);
      }
    }
  }, [existingPond]);

  const numericArea = Number(areaValueText) || 0;
  const convertedDec = convertArea(numericArea, areaUnit, 'decimal', 33);
  const areaPreviewBn =
    numericArea > 0
      ? formatAreaSummary(convertedDec, 'bn', 33)
      : 'আয়তন দিলে শতাংশ, বিঘা ও একরে রূপান্তর দেখা যাবে';

  const handleSave = async () => {
    setFieldErrors({});
    setSubmitError('');
    setSaving(true);
    try {
      const areaVal = Number(areaValueText);
      const depthVal = depthText.trim() ? Number(depthText) : null;

      if (!Number.isFinite(areaVal) || areaVal <= 0) {
        setFieldErrors({ areaValue: 'সঠিক আয়তন লিখুন (০-এর বেশি)' });
        setSaving(false);
        return;
      }

      const payload = {
        farmId: existingPond?.farmId ?? selectedFarmId,
        nameBn: nameBn.trim(),
        nameEn: nameEn.trim() || nameBn.trim(),
        areaValue: areaVal,
        areaUnit,
        waterDepthFt:
          depthVal !== null && Number.isFinite(depthVal) && depthVal > 0
            ? depthVal
            : null,
        pondTypeBn,
        cultureSystemBn,
        locationBn: locationBn.trim(),
        imageUri,
      };

      const saved = editingPondId
        ? await updatePond(db, role, editingPondId, payload, { bighaDecimal: 33 })
        : await createPond(db, role, payload, { bighaDecimal: 33 });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ponds'] }),
        queryClient.invalidateQueries({ queryKey: ['pond-entries'] }),
        queryClient.invalidateQueries({ queryKey: ['pond-detail', saved.id] }),
      ]);
      await selectPond(saved.id);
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

  const handleConfirmArchive = async () => {
    if (!editingPondId) return;
    setSaving(true);
    try {
      await archivePond(db, role, editingPondId, 'user-local', 'আতিকুর রহমান');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ponds'] }),
        queryClient.invalidateQueries({ queryKey: ['pond-entries'] }),
      ]);
      setArchiveModalOpen(false);
      router.replace('/(tabs)/ponds');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'আর্কাইভ করতে সমস্যা হয়েছে');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PermissionGate routeKey="ponds/form">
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
            {isEdit
              ? locale === 'en'
                ? 'Edit Pond'
                : 'পুকুরের তথ্য সম্পাদনা'
              : locale === 'en'
              ? 'Add New Pond'
              : 'নতুন পুকুর যোগ করুন'}
          </AppHeading>
          <StatusIndicator mode="sync" style={styles.topbarSync} />
        </View>

        {isEdit && loadingPond ? (
          <LoadingState message="পুকুরের তথ্য লোড হচ্ছে..." />
        ) : (
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            <ContextLockBar showPond={false} showCycle={false} />

            {submitError ? (
              <AppAlert variant="danger" title="সংরক্ষণ ত্রুটি" body={submitError} />
            ) : null}

            <AppCard style={styles.formCard}>
              <AppInput
                label={locale === 'en' ? 'Pond Name / Number' : 'পুকুরের নাম / নম্বর'}
                required
                value={nameBn}
                onChangeText={(t) => {
                  setNameBn(t);
                  if (fieldErrors.nameBn) setFieldErrors((p) => ({ ...p, nameBn: '' }));
                }}
                placeholder="যেমন: পুকুর ০৫ (পূর্ব পাড়)"
                errorText={fieldErrors.nameBn}
              />

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <NumericInput
                    label={locale === 'en' ? 'Area' : 'আয়তন'}
                    required
                    value={areaValueText}
                    onChangeText={(t) => {
                      setAreaValueText(t);
                      if (fieldErrors.areaValue) setFieldErrors((p) => ({ ...p, areaValue: '' }));
                    }}
                    placeholder="40"
                    errorText={fieldErrors.areaValue}
                  />
                </View>
                <View style={styles.colHalf}>
                  <SelectInput
                    label={locale === 'en' ? 'Unit' : 'একক'}
                    value={areaUnit}
                    options={AREA_UNIT_OPTIONS}
                    onSelect={setAreaUnit}
                  />
                </View>
              </View>

              <AppText variant="caption" color={Colours.deepTeal} weight="semibold">
                রূপান্তর: ≈ {areaPreviewBn} (বিঘা মান: ৩৩ শতাংশ)
              </AppText>

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <NumericInput
                    label={locale === 'en' ? 'Water Depth (ft)' : 'পানির গভীরতা (ফুট)'}
                    value={depthText}
                    onChangeText={setDepthText}
                    unit="ফুট"
                    placeholder="6"
                  />
                </View>
                <View style={styles.colHalf}>
                  <SelectInput
                    label={locale === 'en' ? 'Pond Type' : 'পুকুরের ধরন'}
                    value={pondTypeBn}
                    options={POND_TYPE_OPTIONS}
                    onSelect={setPondTypeBn}
                  />
                </View>
              </View>

              {/* Progressive Disclosure for System, Location, EN name & Photo */}
              <Pressable
                onPress={() => setShowOptional((v) => !v)}
                style={styles.disclosureBtn}
                accessibilityRole="button"
              >
                <AppText variant="bodySm" weight="bold" color={Colours.deepTeal}>
                  {showOptional
                    ? locale === 'en'
                      ? 'Hide optional details'
                      : 'ঐচ্ছিক তথ্য লুকান'
                    : locale === 'en'
                    ? 'Add more details (Optional)'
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
                  <SelectInput
                    label={locale === 'en' ? 'Culture System' : 'চাষ পদ্ধতি'}
                    value={cultureSystemBn}
                    options={CULTURE_SYSTEM_OPTIONS}
                    onSelect={setCultureSystemBn}
                  />
                  <AppInput
                    label={locale === 'en' ? 'Location / Block' : 'ব্লক বা অবস্থান'}
                    value={locationBn}
                    onChangeText={setLocationBn}
                    placeholder="যেমন: উত্তর ব্লক"
                  />
                  <AppInput
                    label={locale === 'en' ? 'Pond Name (English)' : 'ইংরেজি নাম (ঐচ্ছিক)'}
                    latinOnly
                    value={nameEn}
                    onChangeText={setNameEn}
                    placeholder="e.g. Pond 05 (East Bank)"
                  />
                  <View style={styles.fieldGroup}>
                    <AppLabel>পুকুরের ছবি (ঐচ্ছিক)</AppLabel>
                    <Pressable
                      onPress={() =>
                        setImageUri((prev) =>
                          prev ? null : 'local://pond-snapshot.jpg'
                        )
                      }
                      style={[
                        styles.uploadBox,
                        Boolean(imageUri) && styles.uploadBoxActive,
                      ]}
                    >
                      <AppIcon
                        name={imageUri ? 'check' : 'camera'}
                        size={IconSizes.md}
                        color={Colours.deepTeal}
                      />
                      <AppText variant="bodySm" weight="semibold" color={Colours.forestText}>
                        {imageUri ? 'পুকুরের ছবি সংযুক্ত হয়েছে' : 'পুকুরের ছবি যোগ করুন'}
                      </AppText>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              <PrimaryButton
                title={
                  isEdit
                    ? locale === 'en'
                      ? 'Save Pond Changes'
                      : 'পুকুরের পরিবর্তন সংরক্ষণ করুন'
                    : locale === 'en'
                    ? 'Save Pond'
                    : 'পুকুর সংরক্ষণ করুন'
                }
                leftIcon="check"
                loading={saving}
                onPress={() => {
                  void handleSave();
                }}
              />

              {isEdit && profile.canApprove && existingPond?.status === 'ACTIVE' ? (
                <DestructiveButton
                  title={locale === 'en' ? 'Archive Pond' : 'পুকুর আর্কাইভ করুন'}
                  onPress={() => setArchiveModalOpen(true)}
                />
              ) : null}
            </AppCard>
          </ScrollView>
        )}

        <AppModal
          visible={archiveModalOpen}
          onClose={() => setArchiveModalOpen(false)}
          title="পুকুর আর্কাইভ নিশ্চিতকরণ"
          subtitle="আর্কাইভ করা পুকুর সক্রিয় তালিকা থেকে সরে যাবে, তবে পূর্বের সব চক্র ও লগ সুরক্ষিত থাকবে।"
          footer={
            <View style={styles.modalActions}>
              <SecondaryButton
                title="বাতিল"
                onPress={() => setArchiveModalOpen(false)}
                style={styles.modalHalf}
              />
              <DestructiveButton
                title="আর্কাইভ করুন"
                loading={saving}
                onPress={() => {
                  void handleConfirmArchive();
                }}
                style={styles.modalHalf}
              />
            </View>
          }
        >
          <AppText variant="bodySm" color={Colours.textSecondary}>
            আপনি কি “{existingPond?.nameBn || nameBn}” ({formatNum(locale, convertedDec)}{' '}
            শতাংশ) আর্কাইভ করতে চান?
          </AppText>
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
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  modalHalf: {
    flex: 1,
  },
});
