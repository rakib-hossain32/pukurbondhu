import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colours, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import {
  AppHeading,
  AppText,
  PrimaryButton,
  SecondaryButton,
  StateArtworkSvg,
  TertiaryButton,
} from '@/components';

interface OnboardingSlide {
  stepBn: string;
  stepEn: string;
  artwork: 'pond' | 'ledger' | 'offline';
  titleBn: string;
  titleEn: string;
  descBn: string;
  descEn: string;
}

const SLIDES: OnboardingSlide[] = [
  {
    stepBn: '০১ / ০৪',
    stepEn: '01 / 04',
    artwork: 'pond',
    titleBn: 'একাধিক খামার ও পুকুর এক জায়গায়',
    titleEn: 'All Farms & Ponds in One Place',
    descBn: 'ময়মনসিংহ থেকে খুলনা—আপনার সব খামার, পুকুর, প্রজাতি ও চাষ চক্রের বর্তমান অবস্থা সহজে দেখুন।',
    descEn: 'From Mymensingh to Khulna—monitor all your farms, ponds, stocked species, and active culture cycles effortlessly.',
  },
  {
    stepBn: '০২ / ০৪',
    stepEn: '02 / 04',
    artwork: 'pond',
    titleBn: 'খাদ্য, পানি ও মাছের বৃদ্ধির হিসাব',
    titleEn: 'Daily Feed, Water & Growth Tracking',
    descBn: 'প্রতিদিনের খাদ্য প্রয়োগ, পানির অক্সিজেন ও মাছের ওজন পরীক্ষা মাত্র কয়েক ট্যাপেই রেকর্ড করুন।',
    descEn: 'Log daily feeding, dissolved oxygen tests, and fish growth samples in seconds right at the pond bank.',
  },
  {
    stepBn: '০৩ / ০৪',
    stepEn: '03 / 04',
    artwork: 'ledger',
    titleBn: 'আয়-ব্যয় ও বকেয়া আদায়ের স্বচ্ছ খাতা',
    titleEn: 'Transparent Expenses, Harvests & Dues',
    descBn: 'আড়ত বা ক্রেতার কাছে বিক্রির হিসাব, হাতে নগদ আদায় ও বকেয়া টাকা সবসময় চোখের সামনে।',
    descEn: 'Keep buyer sales, cash receipts, expenses, and pending receivables crystal clear without complex accounting.',
  },
  {
    stepBn: '০৪ / ০৪',
    stepEn: '04 / 04',
    artwork: 'offline',
    titleBn: 'ইন্টারনেট না থাকলেও খামার চলবে',
    titleEn: 'Offline-Ready Even Without Signal',
    descBn: 'লোকাল মোডে অ্যাকাউন্ট ছাড়াই সব তথ্য ফোনে সুরক্ষিত থাকে, আর নেটওয়ার্ক পেলে স্বয়ংক্রিয়ভাবে সিঙ্ক হয়।',
    descEn: 'Works offline in local mode on the farm; every record saves directly to SQLite and syncs when connected.',
  },
];

export default function OnboardingRoute() {
  const router = useRouter();
  const { locale, switchLocale, completeSignIn, role } = useAppContext();
  const [slideIdx, setSlideIdx] = useState(0);

  const slide = SLIDES[slideIdx] ?? SLIDES[0];
  const isLast = slideIdx === SLIDES.length - 1;

  const handleNext = () => {
    if (!isLast) {
      setSlideIdx((prev) => Math.min(SLIDES.length - 1, prev + 1));
      return;
    }
    router.push('/(auth)/sign-in');
  };

  const handleSkipOrLocal = async () => {
    await completeSignIn({ isLocalMode: true, role });
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {/* Top Language Toggle & Skip */}
      <View style={styles.topbar}>
        <View style={styles.langSwitch}>
          <Pressable
            onPress={() => {
              void switchLocale('bn');
            }}
            style={[styles.langBtn, locale === 'bn' && styles.langBtnActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: locale === 'bn' }}
          >
            <AppText
              variant="caption"
              weight="bold"
              color={locale === 'bn' ? Colours.forestText : Colours.textSecondary}
            >
              বাংলা
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => {
              void switchLocale('en');
            }}
            style={[styles.langBtn, locale === 'en' && styles.langBtnActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: locale === 'en' }}
          >
            <AppText
              variant="caption"
              weight="semibold"
              latinOnly
              color={locale === 'en' ? Colours.forestText : Colours.textSecondary}
            >
              English
            </AppText>
          </Pressable>
        </View>

        <TertiaryButton
          appearance="link"
          title={locale === 'en' ? 'Skip' : 'এড়িয়ে যান'}
          onPress={() => router.push('/(auth)/sign-in')}
        />
      </View>

      {/* Main Slide Card */}
      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.slideCard}>
          <View style={styles.artWrap}>
            <StateArtworkSvg kind={slide.artwork} size={108} />
          </View>

          <View style={styles.stepPill}>
            <AppText variant="micro" weight="bold" color={Colours.deepTeal}>
              {locale === 'en' ? slide.stepEn : slide.stepBn}
            </AppText>
          </View>

          <AppHeading level="h1" style={styles.slideTitle}>
            {locale === 'en' ? slide.titleEn : slide.titleBn}
          </AppHeading>

          <AppText variant="bodySm" color={Colours.textSecondary} style={styles.slideDesc}>
            {locale === 'en' ? slide.descEn : slide.descBn}
          </AppText>
        </View>

        {/* Pager Dots */}
        <View style={styles.dotsRow}>
          {SLIDES.map((s, idx) => {
            const active = idx === slideIdx;
            return (
              <Pressable
                key={s.stepEn}
                onPress={() => setSlideIdx(idx)}
                hitSlop={18}
                accessibilityRole="button"
                accessibilityLabel={`Slide ${idx + 1} of ${SLIDES.length}`}
                style={[styles.dot, active && styles.dotActive]}
              />
            );
          })}
        </View>
      </ScrollView>

      {/* Bottom Sticky Actions */}
      <View style={styles.footer}>
        <PrimaryButton
          title={
            isLast
              ? locale === 'en'
                ? 'Continue to Sign In ›'
                : 'অ্যাকাউন্ট / শুরু করুন  ›'
              : locale === 'en'
              ? 'Next  ›'
              : 'পরবর্তী  ›'
          }
          onPress={handleNext}
        />
        <SecondaryButton
          title={
            locale === 'en'
              ? 'Use Offline in Local Mode Without Account'
              : 'অ্যাকাউন্ট ছাড়াই লোকাল মোডে ব্যবহার করুন'
          }
          onPress={() => {
            void handleSkipOrLocal();
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colours.bgMain,
  },
  topbar: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  langSwitch: {
    flexDirection: 'row',
    backgroundColor: Colours.surfaceSubtle,
    borderRadius: Radii.md,
    padding: 3,
    gap: 2,
  },
  langBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langBtnActive: {
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
  },
  body: {
    flexGrow: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    gap: Spacing.lg,
  },
  slideCard: {
    backgroundColor: Colours.surfaceWhite,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colours.border,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xxl,
    alignItems: 'center',
    gap: Spacing.md,
  },
  artWrap: {
    marginBottom: Spacing.xs,
  },
  stepPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colours.paleGreen,
  },
  slideTitle: {
    textAlign: 'center',
  },
  slideDesc: {
    textAlign: 'center',
    lineHeight: 22,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  dot: {
    width: 8,
    height: 7,
    borderRadius: Radii.pill,
    backgroundColor: '#C5D1CB',
  },
  dotActive: {
    width: 26,
    backgroundColor: Colours.deepTeal,
  },
  footer: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
  },
});
