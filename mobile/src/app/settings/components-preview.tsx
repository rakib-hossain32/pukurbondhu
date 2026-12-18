import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Colours, ComponentSizes, Spacing } from '@/theme';
import { useSessionStore } from '@/services/session-store';
import {
  AppAlert,
  AppBottomSheet,
  AppButton,
  AppCard,
  AppChart,
  AppHeading,
  AppInput,
  AppModal,
  AppTabs,
  AppText,
  CultureCycleSelector,
  DateInput,
  DestructiveButton,
  EmptyState,
  ErrorState,
  FarmSelector,
  FilterChip,
  FilterChipRow,
  IconButton,
  LoadingState,
  MetricDisplay,
  NumericInput,
  PondSelector,
  PrimaryButton,
  SearchField,
  SecondaryButton,
  SelectInput,
  StatusIndicator,
  TertiaryButton,
} from '@/components';
import type { UserRole } from '@/types/domain';

const ROLE_OPTIONS: { id: UserRole; label: string }[] = [
  { id: 'owner', label: 'মালিক' },
  { id: 'manager', label: 'ম্যানেজার' },
  { id: 'worker', label: 'কর্মী' },
  { id: 'accountant', label: 'হিসাবরক্ষক' },
];

export default function ComponentsPreviewScreen() {
  const router = useRouter();
  const role = useSessionStore((s) => s.role);
  const setRole = useSessionStore((s) => s.setRole);

  const [tab, setTab] = useState<'controls' | 'forms' | 'states'>('controls');
  const [chipFilter, setChipFilter] = useState<'all' | 'active' | 'alert'>('all');
  const [search, setSearch] = useState('');
  const [feedText, setFeedText] = useState('মেগা ফ্লোটিং ফিড');
  const [feedQty, setFeedQty] = useState('20');
  const [feedDate, setFeedDate] = useState('2026-12-17');
  const [species, setSpecies] = useState('pangas');
  const [modalOpen, setModalOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="dark" />
      <View style={styles.topbar}>
        <View style={styles.topbarLeft}>
          <IconButton
            icon="chevronLeft"
            variant="ghost"
            accessibilityLabel="পিছনে যান"
            onPress={() => router.back()}
          />
          <View style={styles.titleCol}>
            <AppHeading level="h2" numberOfLines={1}>
              কম্পোনেন্ট লাইব্রেরি যাচাই
            </AppHeading>
            <AppText variant="caption" color={Colours.textSecondary} numberOfLines={1}>
              All 26 Approved Components & Button States
            </AppText>
          </View>
        </View>
        <StatusIndicator mode="sync" />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <FilterChipRow>
          {ROLE_OPTIONS.map((r) => (
            <FilterChip
              key={r.id}
              label={r.label}
              selected={role === r.id}
              onPress={() => setRole(r.id)}
            />
          ))}
        </FilterChipRow>

        <AppTabs
          tabs={[
            { id: 'controls', label: 'বাটন ও কার্ড' },
            { id: 'forms', label: 'ফর্ম ও সিলেক্টর' },
            { id: 'states', label: 'চার্ট ও অবস্থা' },
          ]}
          activeTab={tab}
          onChange={setTab}
        />

        {tab === 'controls' ? (
          <View style={styles.section}>
            <AppCard>
              <AppHeading level="h3">স্বাক্ষর বাটন সিস্টেম (Buttons & States)</AppHeading>
              <PrimaryButton
                title="খাদ্য এন্ট্রি সংরক্ষণ করুন"
                leftIcon="check"
                loading={loadingDemo}
                onPress={() => {
                  setLoadingDemo(true);
                  setTimeout(() => setLoadingDemo(false), 800);
                }}
              />
              <SecondaryButton
                title="বিস্তারিত দেখুন (Secondary)"
                rightIcon="chevronRight"
                onPress={() => setModalOpen(true)}
              />
              <TertiaryButton
                appearance="soft"
                title="নতুন পুকুর যোগ করুন (Tertiary Soft)"
                leftIcon="plus"
                onPress={() => setSheetOpen(true)}
              />
              <DestructiveButton
                title="খরচ এন্ট্রি বাতিল / সংশোধন"
                leftIcon="trash"
                onPress={() => {}}
              />

              <View style={styles.inlineRow}>
                <TertiaryButton
                  appearance="link"
                  title="সব দেখুন →"
                  onPress={() => {}}
                />
                <AppButton
                  variant="primary"
                  size="sm"
                  status="success"
                  title="সফল হয়েছে"
                  onPress={() => {}}
                />
                <AppButton
                  variant="primary"
                  size="sm"
                  disabled
                  title="নিষ্ক্রিয়"
                />
              </View>

              <View style={styles.inlineRow}>
                <IconButton
                  icon="bell"
                  hasBadge
                  accessibilityLabel="বিজ্ঞপ্তি"
                  onPress={() => {}}
                />
                <IconButton
                  icon="sync"
                  accessibilityLabel="সিঙ্ক করুন"
                  onPress={() => {}}
                />
                <IconButton
                  icon="settings"
                  variant="ghost"
                  accessibilityLabel="সেটিংস"
                  onPress={() => router.push('/settings/preferences')}
                />
                <IconButton
                  icon="lock"
                  disabled
                  accessibilityLabel="লক করা"
                />
              </View>
            </AppCard>

            <View style={styles.metricRow}>
              <MetricDisplay
                label="আনুমানিক মুনাফা"
                currencyAmount={50000}
                tone="profit"
                sub="নগদ ও বকেয়াসহ"
                style={styles.metricHalf}
              />
              <MetricDisplay
                label="আজকের খাদ্য"
                value={48}
                unit="কেজি"
                sub="মজুদ ৪৬৭ কেজি"
                style={styles.metricHalf}
              />
            </View>

            <AppCard variant="soft">
              <AppHeading level="h3">স্ট্যাটাস ও চিপস</AppHeading>
              <View style={styles.inlineRow}>
                <StatusIndicator mode="badge" tone="positive" label="সক্রিয় চাষ" />
                <StatusIndicator mode="badge" tone="warning" label="অক্সিজেন সতর্কতা" />
                <StatusIndicator mode="badge" tone="danger" label="বকেয়া জরুরি" />
                <StatusIndicator mode="badge" tone="neutral" label="প্রস্তুতি" />
              </View>
              <FilterChipRow>
                <FilterChip
                  label="সকল"
                  count={8}
                  selected={chipFilter === 'all'}
                  onPress={() => setChipFilter('all')}
                />
                <FilterChip
                  label="সক্রিয়"
                  count={5}
                  selected={chipFilter === 'active'}
                  onPress={() => setChipFilter('active')}
                />
                <FilterChip
                  label="সতর্কতা"
                  count={2}
                  selected={chipFilter === 'alert'}
                  onPress={() => setChipFilter('alert')}
                />
              </FilterChipRow>
            </AppCard>

            <AppAlert
              variant="warning"
              mode="tiered"
              title="পুকুর ০২: পানির অক্সিজেন পর্যালোচনা"
              body="সর্বশেষ অক্সিজেন ৩.৯ mg/L — বিশেষজ্ঞ নির্দেশিত সীমার নিচে।"
              ctaLabel="এখনই পরীক্ষা লিখুন"
              onPress={() => {}}
            />
          </View>
        ) : null}

        {tab === 'forms' ? (
          <View style={styles.section}>
            <AppCard>
              <SearchField value={search} onChangeText={setSearch} />
              <FarmSelector required />
              <PondSelector required />
              <CultureCycleSelector />
              <AppInput
                label="খাদ্যের বিবরণ"
                required
                value={feedText}
                onChangeText={setFeedText}
                helperText="উদাহরণ: মেগা ফ্লোটিং ফিড ৩ মিমি"
              />
              <AppInput
                label="ভ্যালিডেশন ত্রুটি নমুনা"
                value=""
                placeholder="লিখুন..."
                errorText="এই ঘরটি পূরণ করা আবশ্যক।"
              />
              <NumericInput
                label="খাদ্যের পরিমাণ"
                required
                value={feedQty}
                onChangeText={setFeedQty}
                unit="কেজি"
                presets={[5, 10, 15, 20, 25]}
              />
              <DateInput
                label="এন্ট্রির তারিখ"
                required
                value={feedDate}
                onChange={setFeedDate}
              />
              <SelectInput
                label="মাছের প্রজাতি"
                required
                value={species}
                options={[
                  { value: 'pangas', label: 'পাঙ্গাস (Pangas)', subtitle: 'বাণিজ্যিক চাষ' },
                  { value: 'rui', label: 'রুই ও কাতলা (Rui-Catla)', subtitle: 'মিশ্র চাষ' },
                  { value: 'tilapia', label: 'মনোসেক্স তেলাপিয়া', subtitle: 'দ্রুত বর্ধনশীল' },
                ]}
                onSelect={setSpecies}
              />
            </AppCard>
          </View>
        ) : null}

        {tab === 'states' ? (
          <View style={styles.section}>
            <AppChart
              title="সাপ্তাহিক খাদ্য ও আয় তুলনা"
              period="শেষ ৪ সপ্তাহ"
              unit="হাজার ৳ / কেজি"
              legend={[
                { label: 'খাদ্য (কেজি)', color: Colours.deepTeal },
                { label: 'বিক্রি (৳)', color: Colours.warmAccent },
              ]}
              bars={[
                { label: 'সপ্তাহ ১', v1: 280, v2: 210 },
                { label: 'সপ্তাহ ২', v1: 320, v2: 260 },
                { label: 'সপ্তাহ ৩', v1: 340, v2: 390 },
                { label: 'সপ্তাহ ৪', v1: 365, v2: 430 },
              ]}
              tableRows={[
                { label: 'সপ্তাহ ১', c1: '২৮০ কেজি', c2: '৳২১,০০০' },
                { label: 'সপ্তাহ ২', c1: '৩২০ কেজি', c2: '৳২৬,০০০' },
                { label: 'সপ্তাহ ৩', c1: '৩৪০ কেজি', c2: '৳৩৯,০০০' },
                { label: 'সপ্তাহ ৪', c1: '৩৬৫ কেজি', c2: '৳৪৩,০০০' },
              ]}
              insight="গত সপ্তাহের তুলনায় খাদ্য ব্যবহার ৭% স্থিতিশীল ও মাছের প্রবৃদ্ধি ইতিবাচক।"
            />

            <EmptyState
              title="এই ফিল্টারে কোনো পুকুর নেই"
              description="অন্য ফিল্টার বা অনুসন্ধান শব্দ বদলে আবার দেখুন।"
              actionLabel="সব পুকুর দেখুন"
              onAction={() => setTab('controls')}
            />

            <LoadingState message="পুকুর ও খাদ্য হিসাব লোড হচ্ছে..." />

            <ErrorState
              message="ইন্টারনেট বা সার্ভার সংযোগ পাওয়া যায়নি। অফলাইন তথ্য ব্যবহার করা যাচ্ছে।"
              onRetry={() => setTab('controls')}
            />
          </View>
        ) : null}
      </ScrollView>

      <AppModal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        title="সংশোধন নিশ্চিত করুন"
        subtitle="অপরিবর্তনীয় আর্থিক লেনদেন সতর্কতা"
        footer={
          <View style={styles.metricRow}>
            <View style={styles.metricHalf}>
              <SecondaryButton
                size="sm"
                title="বাতিল"
                onPress={() => setModalOpen(false)}
                fullWidth
              />
            </View>
            <View style={styles.metricHalf}>
              <PrimaryButton
                size="sm"
                title="নিশ্চিত"
                onPress={() => setModalOpen(false)}
                fullWidth
              />
            </View>
          </View>
        }
      >
        <AppText variant="bodySm" color={Colours.textBody}>
          অনুমোদিত মডাল ও সংলাপ কম্পোনেন্ট সঠিকভাবে প্রদর্শিত হচ্ছে।
        </AppText>
      </AppModal>

      <AppBottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="বটম শীট নমুনা"
        badgeLabel="সক্রিয়"
        subtitle="PukurBondhu Bottom Sheet Component"
      >
        <AppText variant="bodySm" color={Colours.textBody}>
          এই বটম শীট ড্র্যাগ হ্যান্ডেল, সেফ-এরিয়া প্যাডিং এবং অ্যানিমেটেড ট্রানজিশন সমর্থন করে।
        </AppText>
      </AppBottomSheet>
    </SafeAreaView>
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
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  topbarLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  titleCol: {
    flex: 1,
  },
  scroll: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.huge,
  },
  section: {
    gap: Spacing.md,
  },
  inlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  metricRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  metricHalf: {
    flex: 1,
  },
});
