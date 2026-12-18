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
import {
  archiveFarm,
  createFarm,
  getFarmById,
  listAllFarms,
  updateFarm,
} from '@/repositories/farm-repository';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppIcon,
  AppInput,
  AppLabel,
  AppModal,
  AppText,
  DestructiveButton,
  FilterChip,
  FilterChipRow,
  IconButton,
  LoadingState,
  PermissionGate,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  StatusIndicator,
  type SelectOption,
} from '@/components';

const DISTRICT_OPTIONS: SelectOption<string>[] = [
  { value: 'ময়মনসিংহ', label: 'ময়মনসিংহ (Mymensingh)' },
  { value: 'খুলনা', label: 'খুলনা (Khulna)' },
  { value: 'কুমিল্লা', label: 'কুমিল্লা (Cumilla)' },
  { value: 'বগুড়া', label: 'বগুড়া (Bogura)' },
  { value: 'যশোর', label: 'যশোর (Jashore)' },
  { value: 'রাজশাহী', label: 'রাজশাহী (Rajshahi)' },
  { value: 'সিলেট', label: 'সিলেট (Sylhet)' },
  { value: 'ঢাকা', label: 'ঢাকা (Dhaka)' },
  { value: 'চট্টগ্রাম', label: 'চট্টগ্রাম (Chattogram)' },
  { value: 'কক্সবাজার', label: 'কক্সবাজার (Cox’s Bazar)' },
];

const FARM_TYPE_OPTIONS: SelectOption<string>[] = [
  { value: 'বাণিজ্যিক মিশ্র ও পাঙ্গাস খামার', label: 'বাণিজ্যিক মিশ্র ও পাঙ্গাস' },
  { value: 'বাণিজ্যিক মৎস্য খামার', label: 'বাণিজ্যিক মৎস্য খামার' },
  { value: 'হ্যাচারি ও নার্সারি প্রজেক্ট', label: 'হ্যাচারি ও নার্সারি' },
  { value: 'একক প্রজাতি বাণিজ্যিক খামার', label: 'একক প্রজাতি খামার' },
];

const STATUS_OPTIONS: SelectOption<'ACTIVE' | 'ARCHIVED'>[] = [
  { value: 'ACTIVE', label: 'সক্রিয় (Active)' },
  { value: 'ARCHIVED', label: 'আর্কাইভ (Archived)' },
];

export default function FarmFormRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ farmId?: string }>();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { role, locale, selectFarm } = useAppContext();

  const editingFarmId = typeof params.farmId === 'string' && params.farmId ? params.farmId : null;
  const isEdit = Boolean(editingFarmId);

  const [nameBn, setNameBn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [districtBn, setDistrictBn] = useState('ময়মনসিংহ');
  const [upazilaBn, setUpazilaBn] = useState('');
  const [farmTypeBn, setFarmTypeBn] = useState('বাণিজ্যিক মিশ্র ও পাঙ্গাস খামার');
  const [status, setStatus] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE');
  const [addressBn, setAddressBn] = useState('');
  const [coordinates, setCoordinates] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [showOptional, setShowOptional] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);

  const { data: existingFarm, isLoading: loadingFarm } = useQuery({
    queryKey: ['farm-detail', editingFarmId],
    enabled: Boolean(editingFarmId),
    queryFn: () => getFarmById(db, editingFarmId!),
  });

  const { data: allFarms = [] } = useQuery({
    queryKey: ['farms-all'],
    queryFn: () => listAllFarms(db),
  });

  useEffect(() => {
    if (existingFarm) {
      setNameBn(existingFarm.nameBn);
      setNameEn(existingFarm.nameEn);
      setDistrictBn(existingFarm.districtBn);
      setUpazilaBn(existingFarm.upazilaBn);
      setFarmTypeBn(existingFarm.farmTypeBn);
      setStatus(existingFarm.status);
      setAddressBn(existingFarm.addressBn || '');
      setCoordinates(existingFarm.coordinates || '');
      setImageUri(existingFarm.imageUri);
      if (existingFarm.addressBn || existingFarm.coordinates) {
        setShowOptional(true);
      }
    }
  }, [existingFarm]);

  const handleSave = async () => {
    setFieldErrors({});
    setSubmitError('');
    setSaving(true);
    try {
      const payload = {
        ownerUserId: existingFarm?.ownerUserId ?? 'user-local',
        nameBn: nameBn.trim(),
        nameEn: nameEn.trim() || nameBn.trim(),
        districtBn: districtBn.trim(),
        upazilaBn: upazilaBn.trim(),
        farmTypeBn,
        status,
        addressBn: addressBn.trim(),
        coordinates: coordinates.trim() || null,
        imageUri,
      };

      const saved = editingFarmId
        ? await updateFarm(db, role, editingFarmId, payload)
        : await createFarm(db, role, payload);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['farms'] }),
        queryClient.invalidateQueries({ queryKey: ['farms-all'] }),
        queryClient.invalidateQueries({ queryKey: ['farm-detail', saved.id] }),
      ]);
      if (saved.status === 'ACTIVE') {
        await selectFarm(saved.id);
      }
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
    if (!editingFarmId) return;
    setSaving(true);
    try {
      await archiveFarm(db, role, editingFarmId, 'user-local', 'আতিকুর রহমান');
      await queryClient.invalidateQueries({ queryKey: ['farms'] });
      await queryClient.invalidateQueries({ queryKey: ['farms-all'] });
      setArchiveModalOpen(false);
      router.back();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'আর্কাইভ করতে সমস্যা হয়েছে');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PermissionGate routeKey="farms/form">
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
                ? 'Edit Farm'
                : 'খামার সম্পাদনা'
              : locale === 'en'
              ? 'Create New Farm'
              : 'নতুন খামার তৈরি'}
          </AppHeading>
          <StatusIndicator mode="sync" style={styles.topbarSync} />
        </View>

        {isEdit && loadingFarm ? (
          <LoadingState message="খামারের তথ্য লোড হচ্ছে..." />
        ) : (
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {/* Quick Existing Farm Edit Switcher when creating or switching */}
            {allFarms.length > 0 && !isEdit ? (
              <View style={styles.editStrip}>
                <AppLabel compact>
                  {locale === 'en'
                    ? 'Or edit an existing farm:'
                    : 'অথবা বিদ্যমান খামার সম্পাদনা করুন:'}
                </AppLabel>
                <FilterChipRow>
                  {allFarms.map((f) => (
                    <FilterChip
                      key={f.id}
                      label={locale === 'en' ? f.nameEn : f.nameBn}
                      selected={false}
                      onPress={() => router.replace(`/farms/form?farmId=${f.id}`)}
                    />
                  ))}
                </FilterChipRow>
              </View>
            ) : null}

            {submitError ? (
              <AppAlert variant="danger" title="সংরক্ষণ ত্রুটি" body={submitError} />
            ) : null}

            <AppCard style={styles.formCard}>
              <AppInput
                label={locale === 'en' ? 'Farm Name (Bangla)' : 'খামারের নাম'}
                required
                value={nameBn}
                onChangeText={(t) => {
                  setNameBn(t);
                  if (fieldErrors.nameBn) setFieldErrors((p) => ({ ...p, nameBn: '' }));
                }}
                placeholder="যেমন: পদ্মা মৎস্য প্রকল্প"
                errorText={fieldErrors.nameBn}
              />

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <SelectInput
                    label={locale === 'en' ? 'District' : 'জেলা'}
                    required
                    value={districtBn}
                    options={DISTRICT_OPTIONS}
                    onSelect={(v) => {
                      setDistrictBn(v);
                      if (fieldErrors.districtBn) setFieldErrors((p) => ({ ...p, districtBn: '' }));
                    }}
                    errorText={fieldErrors.districtBn}
                  />
                </View>
                <View style={styles.colHalf}>
                  <AppInput
                    label={locale === 'en' ? 'Upazila' : 'উপজেলা'}
                    required
                    value={upazilaBn}
                    onChangeText={(t) => {
                      setUpazilaBn(t);
                      if (fieldErrors.upazilaBn) setFieldErrors((p) => ({ ...p, upazilaBn: '' }));
                    }}
                    placeholder="যেমন: ত্রিশাল"
                    errorText={fieldErrors.upazilaBn}
                  />
                </View>
              </View>

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <SelectInput
                    label={locale === 'en' ? 'Farm Type' : 'খামারের ধরন'}
                    value={farmTypeBn}
                    options={FARM_TYPE_OPTIONS}
                    onSelect={setFarmTypeBn}
                  />
                </View>
                <View style={styles.colHalf}>
                  <SelectInput
                    label={locale === 'en' ? 'Status' : 'অবস্থা'}
                    value={status}
                    options={STATUS_OPTIONS}
                    onSelect={(v) => setStatus(v)}
                  />
                </View>
              </View>

              {/* Farm Photo Optional Dashed Trigger */}
              <View style={styles.fieldGroup}>
                <AppLabel>
                  {locale === 'en' ? 'Farm Photo (Optional)' : 'খামারের ছবি (ঐচ্ছিক)'}
                </AppLabel>
                <Pressable
                  onPress={() =>
                    setImageUri((prev) =>
                      prev ? null : 'local://farm-gate-snapshot.jpg'
                    )
                  }
                  style={({ pressed }) => [
                    styles.uploadBox,
                    Boolean(imageUri) && styles.uploadBoxActive,
                    pressed && { opacity: 0.85 },
                  ]}
                  accessibilityRole="button"
                >
                  <AppIcon
                    name={imageUri ? 'check' : 'camera'}
                    size={IconSizes.md}
                    color={Colours.deepTeal}
                  />
                  <AppText variant="bodySm" weight="semibold" color={Colours.forestText}>
                    {imageUri
                      ? locale === 'en'
                        ? 'Farm photo attached (Tap to remove)'
                        : 'খামারের ছবি সংযুক্ত হয়েছে (বদলাতে ট্যাপ করুন)'
                      : locale === 'en'
                      ? 'Add farm gate or pond photo'
                      : 'খামার বা গেটের ছবি যোগ করুন'}
                  </AppText>
                </Pressable>
              </View>

              {/* Progressive Disclosure Toggle */}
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
                  <AppInput
                    label={locale === 'en' ? 'Farm Name (English)' : 'খামারের ইংরেজি নাম'}
                    latinOnly
                    value={nameEn}
                    onChangeText={setNameEn}
                    placeholder="e.g. Padma Fisheries Project"
                  />
                  <AppInput
                    label={locale === 'en' ? 'Detailed Address / Village' : 'ঠিকানা / গ্রাম'}
                    value={addressBn}
                    onChangeText={setAddressBn}
                    placeholder="যেমন: বালিপাড়া রোড, ওয়ার্ড ০৪"
                  />
                  <AppInput
                    label={locale === 'en' ? 'GPS Coordinates (Optional)' : 'জিপিএস স্থানাঙ্ক (ঐচ্ছিক)'}
                    latinOnly
                    value={coordinates}
                    onChangeText={setCoordinates}
                    placeholder="24.5812, 90.3941"
                  />
                  {existingFarm ? (
                    <View style={styles.metaReadout}>
                      <AppText variant="caption" color={Colours.textSecondary}>
                        মালিক: আতিকুর রহমান · তৈরি:{' '}
                        {formatNum(locale, existingFarm.createdAt.slice(0, 10))}
                      </AppText>
                    </View>
                  ) : null}
                </View>
              ) : null}

              <PrimaryButton
                title={
                  isEdit
                    ? locale === 'en'
                      ? 'Save Changes'
                      : 'হালনাগাদ সংরক্ষণ করুন'
                    : locale === 'en'
                    ? 'Save Farm'
                    : 'খামার সংরক্ষণ করুন'
                }
                leftIcon="check"
                loading={saving}
                onPress={() => {
                  void handleSave();
                }}
              />

              {isEdit && existingFarm?.status === 'ACTIVE' ? (
                <DestructiveButton
                  title={locale === 'en' ? 'Archive Farm' : 'খামার আর্কাইভ করুন'}
                  onPress={() => setArchiveModalOpen(true)}
                />
              ) : null}
            </AppCard>
          </ScrollView>
        )}

        <AppModal
          visible={archiveModalOpen}
          onClose={() => setArchiveModalOpen(false)}
          title="খামার আর্কাইভ নিশ্চিতকরণ"
          subtitle="আর্কাইভ করলে খামারের পুরনো হিসাব নিরাপদে সংরক্ষিত থাকবে, তবে সক্রিয় তালিকা থেকে সরে যাবে।"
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
            আপনি কি “{existingFarm?.nameBn || nameBn}” আর্কাইভ করতে চান?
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
  editStrip: {
    gap: Spacing.xs,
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
  fieldGroup: {
    gap: 6,
  },
  uploadBox: {
    minHeight: 50,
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
  metaReadout: {
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.sm,
    padding: Spacing.sm,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  modalHalf: {
    flex: 1,
  },
});
