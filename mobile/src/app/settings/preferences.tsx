import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Switch, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { getExternalIntegrationStatuses } from '@/services/integrations';
import { formatNum } from '@/utils/formatters';
import type { AreaUnit, FeedWeightPref } from '@/types/domain';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppLabel,
  AppText,
  FilterChip,
  FilterChipRow,
  IconButton,
  NumericInput,
  PermissionGate,
  StatusIndicator,
} from '@/components';

const AREA_UNITS: { id: AreaUnit; bn: string; en: string }[] = [
  { id: 'decimal', bn: 'শতাংশ (Decimal)', en: 'Decimal' },
  { id: 'bigha', bn: 'বিঘা', en: 'Bigha' },
  { id: 'acre', bn: 'একর', en: 'Acre' },
  { id: 'hectare', bn: 'হেক্টর', en: 'Hectare' },
];

const WEIGHT_UNITS: { id: FeedWeightPref; bn: string; en: string }[] = [
  { id: 'kg', bn: 'কেজি (kg)', en: 'Kilogram (kg)' },
  { id: 'maund', bn: 'মণ (৪০ কেজি)', en: 'Maund (40 kg)' },
];

export default function PreferencesRoute() {
  const router = useRouter();
  const {
    locale,
    areaUnitPref,
    bighaDecimal,
    weightUnitPref,
    remindersEnabled,
    updatePreferences,
  } = useAppContext();

  const [bighaInput, setBighaInput] = useState(String(bighaDecimal));
  const [savedNotice, setSavedNotice] = useState('');

  const pushGateway = useMemo(
    () => getExternalIntegrationStatuses().find((g) => g.key === 'push_notifications'),
    []
  );

  const handleSetLanguage = async (nextLocale: 'bn' | 'en') => {
    await updatePreferences({ locale: nextLocale });
    setSavedNotice(nextLocale === 'bn' ? 'অ্যাপের ভাষা বাংলা হিসেবে সংরক্ষিত হয়েছে।' : 'App language saved as English.');
  };

  const handleSetAreaUnit = async (unit: AreaUnit) => {
    await updatePreferences({ areaUnitPref: unit });
    setSavedNotice('পুকুরের আয়তন একক সংরক্ষিত হয়েছে।');
  };

  const handleSetBighaPreset = async (val: number) => {
    setBighaInput(String(val));
    await updatePreferences({ bighaDecimal: val });
    setSavedNotice(`প্রতি বিঘা = ${formatNum(locale, val)} শতাংশ সংরক্ষিত হয়েছে।`);
  };

  const handleSetWeightUnit = async (w: FeedWeightPref) => {
    await updatePreferences({ weightUnitPref: w });
    setSavedNotice('মাছ ও খাদ্যের ওজন একক সংরক্ষিত হয়েছে।');
  };

  const handleToggleReminders = async (nextVal: boolean) => {
    await updatePreferences({ remindersEnabled: nextVal });
    setSavedNotice(
      nextVal ? 'দৈনিক খাদ্যের অনুস্মারক চালু করা হয়েছে।' : 'দৈনিক খাদ্যের অনুস্মারক বন্ধ করা হয়েছে।'
    );
  };

  return (
    <PermissionGate routeKey="settings/preferences">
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
            {locale === 'en' ? 'Language & Units' : 'ভাষা ও পরিমাপ একক'}
          </AppHeading>
          <StatusIndicator mode="sync" onPress={() => router.push('/sync')} />
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {savedNotice ? <AppAlert variant="info" title="পছন্দ সংরক্ষিত" body={savedNotice} /> : null}

          <AppCard style={styles.card}>
            {/* App Language Segmented Switch matching S27 */}
            <View style={styles.section}>
              <AppLabel compact>{locale === 'en' ? 'App Language' : 'অ্যাপের ভাষা'}</AppLabel>
              <View style={styles.segmented}>
                <Pressable
                  onPress={() => {
                    void handleSetLanguage('bn');
                  }}
                  style={[styles.segBtn, locale === 'bn' && styles.segBtnActive]}
                >
                  <AppText
                    variant="bodySm"
                    weight="bold"
                    color={locale === 'bn' ? Colours.deepTeal : Colours.textSecondary}
                  >
                    বাংলা (প্রাথমিক)
                  </AppText>
                </Pressable>
                <Pressable
                  onPress={() => {
                    void handleSetLanguage('en');
                  }}
                  style={[styles.segBtn, locale === 'en' && styles.segBtnActive]}
                >
                  <AppText
                    variant="bodySm"
                    weight="bold"
                    color={locale === 'en' ? Colours.deepTeal : Colours.textSecondary}
                  >
                    English
                  </AppText>
                </Pressable>
              </View>
            </View>

            {/* Pond Area Unit */}
            <View style={styles.section}>
              <AppLabel compact>
                {locale === 'en' ? 'Pond Area Unit' : 'পুকুরের আয়তন একক'}
              </AppLabel>
              <FilterChipRow>
                {AREA_UNITS.map((u) => (
                  <FilterChip
                    key={u.id}
                    label={locale === 'en' ? u.en : u.bn}
                    selected={areaUnitPref === u.id}
                    onPress={() => {
                      void handleSetAreaUnit(u.id);
                    }}
                  />
                ))}
              </FilterChipRow>
            </View>

            {/* Configurable Bigha Definition */}
            {areaUnitPref === 'bigha' ? (
              <View style={styles.bighaBox}>
                <AppLabel compact>আঞ্চলিক বিঘার মাপ (১ বিঘা = ? শতাংশ)</AppLabel>
                <FilterChipRow>
                  <FilterChip
                    label="৩৩ শতাংশ (জাতীয়)"
                    selected={bighaDecimal === 33}
                    onPress={() => {
                      void handleSetBighaPreset(33);
                    }}
                  />
                  <FilterChip
                    label="২০ শতাংশ (উত্তরবঙ্গ)"
                    selected={bighaDecimal === 20}
                    onPress={() => {
                      void handleSetBighaPreset(20);
                    }}
                  />
                </FilterChipRow>
                <NumericInput
                  label="কাস্টম শতাংশ"
                  value={bighaInput}
                  onChangeText={(txt) => {
                    setBighaInput(txt);
                    const n = Number(txt);
                    if (n >= 10 && n <= 100) {
                      void updatePreferences({ bighaDecimal: n });
                    }
                  }}
                  unit="শতাংশ"
                />
              </View>
            ) : null}

            {/* Fish & Feed Weight Unit */}
            <View style={styles.section}>
              <AppLabel compact>
                {locale === 'en' ? 'Fish & Feed Weight Unit' : 'মাছ ও খাদ্যের ওজন একক'}
              </AppLabel>
              <FilterChipRow>
                {WEIGHT_UNITS.map((w) => (
                  <FilterChip
                    key={w.id}
                    label={locale === 'en' ? w.en : w.bn}
                    selected={weightUnitPref === w.id}
                    onPress={() => {
                      void handleSetWeightUnit(w.id);
                    }}
                  />
                ))}
              </FilterChipRow>
            </View>

            {/* Daily Feeding Reminders Toggle */}
            <View style={styles.reminderRow}>
              <View style={styles.reminderText}>
                <AppText variant="bodySm" weight="bold">
                  {locale === 'en' ? 'Daily Feeding Reminders' : 'দৈনিক খাদ্যের অনুস্মারক'}
                </AppText>
                <AppText variant="caption" color={Colours.textSecondary}>
                  {locale === 'en'
                    ? 'Local reminder schedule at 7:00 AM & 4:00 PM'
                    : 'সকাল ৭:০০ ও বিকাল ৪:০০ টায় স্থানীয় অনুস্মারক'}
                </AppText>
              </View>
              <Switch
                value={remindersEnabled}
                onValueChange={(v) => {
                  void handleToggleReminders(v);
                }}
                trackColor={{ false: Colours.borderStrong, true: Colours.deepTeal }}
                thumbColor={Colours.surfaceWhite}
                accessibilityLabel="দৈনিক খাদ্যের অনুস্মারক"
              />
            </View>
          </AppCard>

          {pushGateway && !pushGateway.connected ? (
            <AppAlert
              variant="info"
              icon="bell"
              title="অ্যান্ড্রয়েড শিডিউলড নোটিফিকেশন অবস্থা"
              body={`${pushGateway.blockerBn} আপনার পছন্দ লোকাল SQLite-এ সংরক্ষিত আছে এবং নেটিভ পুশ সার্ভিস যুক্ত হলে স্বয়ংক্রিয়ভাবে কার্যকর হবে।`}
            />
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
    minWidth: 0,
  },
  body: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  card: {
    gap: Spacing.lg,
  },
  section: {
    gap: Spacing.xs,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.md,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnActive: {
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
  },
  bighaBox: {
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.md,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colours.border,
  },
  reminderText: {
    flex: 1,
    gap: 2,
  },
});
