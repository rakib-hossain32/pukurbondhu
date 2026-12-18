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
import { evaluateWaterQualityFlag } from '@/domain/aquaculture';
import {
  listWaterLogsByPond,
  recordWaterQualityLog,
} from '@/repositories/monitoring-repository';
import { listCyclesByPond } from '@/repositories/pond-repository';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppCard,
  AppChart,
  AppHeading,
  AppIcon,
  AppInput,
  AppText,
  ContextLockBar,
  EmptyState,
  IconButton,
  LoadingState,
  NumericInput,
  PermissionGate,
  PrimaryButton,
  SelectInput,
  StatusIndicator,
  type AppChartBarDatum,
  type AppChartTableRow,
  type SelectOption,
} from '@/components';

const METHOD_OPTIONS: SelectOption<string>[] = [
  { value: 'ডিজিটাল মিটার', label: 'ডিজিটাল DO মিটার (ক্যালিব্রেটেড)' },
  { value: 'রঙের কিট', label: 'কেমিক্যাল রিএজেন্ট টেস্ট কিট' },
  { value: 'সেচ্চি ডিস্ক ও অনুমান', label: 'সেচ্চি ডিস্ক ও অনুমান' },
];

export default function WaterQualityRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { locale, profile, selectedFarmId, selectedPondId } = useAppContext();

  const [phText, setPhText] = useState('7.4');
  const [doText, setDoText] = useState('5.6');
  const [tempText, setTempText] = useState('28.5');
  const [ammoniaText, setAmmoniaText] = useState('0.12');
  const [alkText, setAlkText] = useState('110');
  const [transpText, setTranspText] = useState('30');
  const [methodBn, setMethodBn] = useState('ডিজিটাল মিটার');
  const [calibrated, setCalibrated] = useState(true);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [notesBn, setNotesBn] = useState('');
  const [showOptional, setShowOptional] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const { data: waterLogs = [], isLoading } = useQuery({
    queryKey: ['water-logs', selectedPondId],
    enabled: Boolean(selectedPondId),
    queryFn: () => listWaterLogsByPond(db, selectedPondId),
  });

  const { data: cycles = [] } = useQuery({
    queryKey: ['cycles', selectedPondId],
    enabled: Boolean(selectedPondId),
    queryFn: () => listCyclesByPond(db, selectedPondId),
  });

  const activeCycle = useMemo(
    () => cycles.find((c) => c.status === 'ACTIVE') ?? null,
    [cycles]
  );

  const latestReading = waterLogs[0] ?? null;
  const activeFlag = latestReading
    ? latestReading.flagStatus
    : evaluateWaterQualityFlag({
        ph: Number(phText) || null,
        dissolvedOxygenMgL: Number(doText) || null,
        ammoniaMgL: Number(ammoniaText) || null,
      });
  const isWarning = activeFlag === 'warning' || activeFlag === 'critical';

  const chartData = useMemo(() => {
    const recentFour = [...waterLogs].slice(0, 4).reverse();
    const bars: AppChartBarDatum[] = recentFour.map((w) => {
      const dateShort = w.measuredAt.slice(5, 10);
      return {
        label: formatNum(locale, dateShort),
        v1: Number(w.dissolvedOxygenMgL ?? 0),
      };
    });
    const tableRows: AppChartTableRow[] = recentFour.map((w) => ({
      label: formatNum(locale, w.measuredAt.slice(0, 10)),
      c1: `${formatNum(locale, w.dissolvedOxygenMgL ?? 0)} mg/L (pH ${formatNum(
        locale,
        w.ph ?? 0
      )})`,
    }));
    return { bars, tableRows };
  }, [waterLogs, locale]);

  const handleSave = async () => {
    setErrorMsg('');
    setSavedNotice('');
    setSaving(true);
    try {
      const ph = phText.trim() ? Number(phText) : null;
      const doVal = doText.trim() ? Number(doText) : null;
      const temp = tempText.trim() ? Number(tempText) : null;
      const nh3 = ammoniaText.trim() ? Number(ammoniaText) : null;
      const alk = alkText.trim() ? Number(alkText) : null;
      const transp = transpText.trim() ? Number(transpText) : null;

      if (ph === null && doVal === null && temp === null && nh3 === null) {
        setErrorMsg('অন্তত একটি পানির পরিমাপ (pH, অক্সিজেন, তাপ বা অ্যামোনিয়া) লিখুন।');
        setSaving(false);
        return;
      }

      const saved = await recordWaterQualityLog(db, {
        farmId: selectedFarmId,
        pondId: selectedPondId,
        cycleId: activeCycle?.id ?? null,
        measuredAt: new Date().toISOString(),
        ph,
        dissolvedOxygenMgL: doVal,
        tempCelsius: temp,
        ammoniaMgL: nh3,
        alkalinityMgL: alk,
        transparencyCm: transp,
        methodBn,
        deviceBn:
          methodBn === 'ডিজিটাল মিটার' ? 'LUTRON DO-5510' : methodBn,
        calibrated,
        photoUri,
        notesBn: notesBn.trim(),
        recordedByBn: profile.nameBn,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['water-logs', selectedPondId] }),
        queryClient.invalidateQueries({ queryKey: ['pond-entries'] }),
      ]);
      setNotesBn('');
      setPhotoUri(null);
      setSavedNotice(
        saved.flagStatus === 'normal'
          ? 'পানির পরিমাপ স্বাভাবিক সীমায় সংরক্ষিত হয়েছে।'
          : 'পরিমাপ সংরক্ষিত হয়েছে — বিশেষজ্ঞ নির্দেশিত সতর্কতা সীমা অতিক্রম করেছে।'
      );
    } catch (err) {
      if (err instanceof ZodError) {
        setErrorMsg(err.issues[0]?.message ?? 'পরিমাপের মান নির্ধারিত সীমার মধ্যে দিন');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'সংরক্ষণে সমস্যা হয়েছে');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <PermissionGate routeKey="operations/water-quality">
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
            {locale === 'en' ? 'Water Quality Monitoring' : 'পানির গুণমান পরীক্ষা'}
          </AppHeading>
          <StatusIndicator mode="sync" style={styles.topbarSync} />
        </View>

        {isLoading ? (
          <LoadingState message="পানির গুণমানের তথ্য লোড হচ্ছে..." />
        ) : (
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            <ContextLockBar showCycle={false} />

            {/* Expert-Reviewed Threshold Notice */}
            <AppAlert
              variant={isWarning ? 'warning' : 'info'}
              icon={isWarning ? 'alert' : 'check'}
              title={
                activeFlag === 'critical'
                  ? 'জরুরি সতর্কতা: অক্সিজেন বা অ্যামোনিয়া ঝুঁকিপূর্ণ'
                  : isWarning
                  ? 'বিশেষজ্ঞ নির্দেশিত সতর্কতা: অক্সিজেন/অ্যামোনিয়া পর্যালোচনা করুন'
                  : 'সর্বশেষ রিডিং স্বাভাবিক সীমার মধ্যে আছে'
              }
              body="তথ্যসূত্র: মৎস্য বিশেষজ্ঞ পর্যালোচিত রেফারেন্স প্রোফাইল (সংস্করণ ১.০ · ডিসে ২০২৬)। এটি কোনো চূড়ান্ত রোগ নির্ণয় নয়।"
            />

            {savedNotice ? (
              <AppAlert variant="info" title="সংরক্ষিত" body={savedNotice} />
            ) : null}
            {errorMsg ? (
              <AppAlert variant="danger" title="পরিমাপ ত্রুটি" body={errorMsg} />
            ) : null}

            {/* Log Water Parameters Form Card */}
            <AppCard style={styles.formCard}>
              <AppHeading level="h3">নতুন পরিমাপ লিখুন</AppHeading>

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <NumericInput
                    label="pH"
                    rightLabelSlot={
                      <AppText variant="caption" color={Colours.textSecondary}>
                        ৬.৫–৮.৫
                      </AppText>
                    }
                    value={phText}
                    onChangeText={setPhText}
                  />
                </View>
                <View style={styles.colHalf}>
                  <NumericInput
                    label="অক্সিজেন (DO)"
                    rightLabelSlot={
                      <AppText variant="caption" color={Colours.textSecondary}>
                        ≥৫.০
                      </AppText>
                    }
                    value={doText}
                    onChangeText={setDoText}
                    unit="mg/L"
                  />
                </View>
              </View>

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <NumericInput
                    label="তাপমাত্রা (°C)"
                    rightLabelSlot={
                      <AppText variant="caption" color={Colours.textSecondary}>
                        ২৬–৩১
                      </AppText>
                    }
                    value={tempText}
                    onChangeText={setTempText}
                  />
                </View>
                <View style={styles.colHalf}>
                  <NumericInput
                    label="অ্যামোনিয়া (TAN)"
                    rightLabelSlot={
                      <AppText variant="caption" color={Colours.textSecondary}>
                        &lt;০.২৫
                      </AppText>
                    }
                    value={ammoniaText}
                    onChangeText={setAmmoniaText}
                    unit="mg/L"
                  />
                </View>
              </View>

              {/* Progressive Disclosure for Additional Parameters & Device Details */}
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
                      <NumericInput
                        label="অ্যালকালিনিটি (mg/L)"
                        value={alkText}
                        onChangeText={setAlkText}
                      />
                    </View>
                    <View style={styles.colHalf}>
                      <NumericInput
                        label="পানির স্বচ্ছতা (সেমি)"
                        value={transpText}
                        onChangeText={setTranspText}
                      />
                    </View>
                  </View>
                  <SelectInput
                    label="পরিমাপের পদ্ধতি ও যন্ত্র"
                    value={methodBn}
                    options={METHOD_OPTIONS}
                    onSelect={setMethodBn}
                  />
                  <Pressable
                    onPress={() => setCalibrated((c) => !c)}
                    style={[styles.checkRow, calibrated && styles.checkRowActive]}
                  >
                    <AppIcon
                      name={calibrated ? 'check' : 'alert'}
                      size={16}
                      color={calibrated ? Colours.deepTeal : '#9B6A12'}
                    />
                    <AppText variant="bodySm" weight="semibold" color={Colours.forestText}>
                      {calibrated
                        ? 'যন্ত্র ক্যালিব্রেটেড নিশ্চিতকৃত'
                        : 'যন্ত্র ক্যালিব্রেশন যাচাই বাকি (ট্যাপ করে বদলান)'}
                    </AppText>
                  </Pressable>
                  <AppInput
                    label="পুকুর পর্যবেক্ষণ নোট"
                    value={notesBn}
                    onChangeText={setNotesBn}
                    placeholder="যেমন: সকালের রোদ উঠেছে, মাছের সাঁতার স্বাভাবিক"
                  />
                  <Pressable
                    onPress={() =>
                      setPhotoUri((p) => (p ? null : 'local://water-test-kit.jpg'))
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
                        ? 'পরীক্ষার ছবি সংযুক্ত হয়েছে'
                        : 'টেস্ট কিট বা পুকুরের ছবি যুক্ত করুন'}
                    </AppText>
                  </Pressable>
                </View>
              ) : null}

              <PrimaryButton
                title="পরিমাপ সংরক্ষণ করুন"
                leftIcon="check"
                loading={saving}
                onPress={() => {
                  void handleSave();
                }}
              />
            </AppCard>

            {/* Real DO Trend Chart from SQLite History */}
            {chartData.bars.length > 0 ? (
              <AppChart
                title="দ্রবীভূত অক্সিজেন (DO) প্রবণতা"
                period={`সর্বশেষ ${formatNum(locale, chartData.bars.length)}টি পরীক্ষা`}
                unit="mg/L"
                legend={[{ label: 'DO (mg/L)', color: Colours.deepTeal }]}
                bars={chartData.bars}
                tableRows={chartData.tableRows}
                insight={
                  isWarning
                    ? 'সর্বশেষ অক্সিজেন রিডিং নির্দেশিত সীমার নিচে — এরেটর পরীক্ষা করুন এবং পুনরায় রিডিং নিন।'
                    : 'অক্সিজেন প্রবণতা স্বাভাবিক সীমায় রয়েছে। সূর্যোদয়ের আগে পর্যবেক্ষণ বজায় রাখুন।'
                }
              />
            ) : null}

            {/* Measurement History List */}
            <AppHeading level="h3">
              পরিমাপের ইতিহাস ({formatNum(locale, waterLogs.length)})
            </AppHeading>
            {waterLogs.length === 0 ? (
              <EmptyState
                artwork="pond"
                title="এই পুকুরে কোনো পানি পরীক্ষা নেই"
                description="প্রথম pH, DO ও তাপমাত্রা পরীক্ষা সংরক্ষণ করুন।"
              />
            ) : (
              waterLogs.map((wl) => (
                <AppCard key={wl.id}>
                  <View style={styles.histTop}>
                    <AppText variant="bodySm" weight="bold">
                      DO: {formatNum(locale, wl.dissolvedOxygenMgL ?? 0)} mg/L · pH:{' '}
                      {formatNum(locale, wl.ph ?? 0)}
                    </AppText>
                    <StatusIndicator
                      mode="badge"
                      tone={
                        wl.flagStatus === 'critical'
                          ? 'danger'
                          : wl.flagStatus === 'warning'
                          ? 'warning'
                          : 'positive'
                      }
                      label={
                        wl.flagStatus === 'critical'
                          ? 'জরুরি'
                          : wl.flagStatus === 'warning'
                          ? 'সতর্কতা'
                          : 'স্বাভাবিক'
                      }
                    />
                  </View>
                  <AppText variant="caption" color={Colours.textSecondary}>
                    {formatNum(locale, wl.measuredAt.slice(0, 10))} · তাপ:{' '}
                    {formatNum(locale, wl.tempCelsius ?? 0)}°C · অ্যামোনিয়া:{' '}
                    {formatNum(locale, wl.ammoniaMgL ?? 0)} mg/L · {wl.methodBn}
                  </AppText>
                  {wl.notesBn ? (
                    <AppText variant="caption" color={Colours.textMuted}>
                      {wl.notesBn} ({wl.recordedByBn})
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
  checkRow: {
    minHeight: 44,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colours.border,
    backgroundColor: Colours.softSurface,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  checkRowActive: {
    borderColor: '#C5E1D6',
    backgroundColor: Colours.paleGreen,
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
  histTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
});
