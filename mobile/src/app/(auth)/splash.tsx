import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Colours, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import { BrandLogo } from '@/components/common/AppIcon';
import { AppText } from '@/components/typography';

export default function SplashRoute() {
  const router = useRouter();
  const { locale, completeSignIn, role } = useAppContext();

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.spacer} />
      <View style={styles.center}>
        <View style={styles.logoCard}>
          <BrandLogo size={64} variant="white" />
        </View>
        <AppText variant="display" weight="bold" color={Colours.surfaceWhite} style={styles.titleBn}>
          পুকুরবন্ধু
        </AppText>
        <AppText
          variant="caption"
          weight="semibold"
          latinOnly
          color="rgba(255,255,255,0.85)"
          style={styles.titleEn}
        >
          PUKURBONDHU
        </AppText>
        <AppText variant="body" color="rgba(255,255,255,0.9)" style={styles.tagline}>
          আপনার পুকুর, আপনার হিসাব, আপনার লাভ।
        </AppText>
      </View>

      <View style={styles.footer}>
        <View style={styles.progressTrack}>
          <View style={styles.progressFill} />
        </View>
        <Pressable
          onPress={() => router.push('/(auth)/onboarding')}
          style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
          accessibilityRole="button"
          accessibilityLabel={locale === 'en' ? 'Get Started' : 'শুরু করুন'}
        >
          <AppText variant="h3" weight="bold" color={Colours.deepTeal}>
            {locale === 'en' ? 'Get Started  ›' : 'শুরু করুন  ›'}
          </AppText>
        </Pressable>
        <Pressable
          onPress={async () => {
            await completeSignIn({ isLocalMode: true, role });
            router.replace('/(tabs)');
          }}
          style={styles.subLink}
          hitSlop={16}
          accessibilityRole="button"
          accessibilityLabel={
            locale === 'en'
              ? 'Offline-ready aquaculture management'
              : 'অফলাইন-প্রস্তুত মৎস্য খামার ব্যবস্থাপনা'
          }
        >
          <AppText variant="caption" weight="medium" color="rgba(255,255,255,0.86)">
            {locale === 'en'
              ? 'Offline-ready aquaculture management'
              : 'অফলাইন-প্রস্তুত মৎস্য খামার ব্যবস্থাপনা'}
          </AppText>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colours.deepTeal,
    paddingHorizontal: Spacing.xxl,
    paddingBottom: Spacing.xl,
  },
  spacer: { flex: 1 },
  center: {
    alignItems: 'center',
    gap: 4,
  },
  logoCard: {
    padding: 10,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginBottom: Spacing.md,
  },
  titleBn: {
    fontSize: 30,
    lineHeight: 40,
  },
  titleEn: {
    letterSpacing: 2,
  },
  tagline: {
    textAlign: 'center',
    marginTop: Spacing.sm,
  },
  footer: {
    flex: 1,
    justifyContent: 'flex-end',
    gap: Spacing.md,
  },
  progressTrack: {
    height: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
    marginBottom: Spacing.xs,
  },
  progressFill: {
    width: '68%',
    height: '100%',
    backgroundColor: Colours.warmAccent,
    borderRadius: 99,
  },
  cta: {
    height: 54,
    borderRadius: Radii.lg,
    backgroundColor: Colours.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
  subLink: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
