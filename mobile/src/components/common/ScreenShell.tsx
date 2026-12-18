import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { Colors, Radii, Spacing } from '@/theme';
import { IconPaths } from '@/assets/icons';
import { AppText } from './AppText';

interface ScreenShellProps {
  screenId: string;
  titleBn: string;
  titleEn: string;
  moduleName: string;
  showBack?: boolean;
  children?: React.ReactNode;
}

export function ScreenShell({
  screenId,
  titleBn,
  titleEn,
  moduleName,
  showBack = true,
  children,
}: ScreenShellProps) {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.topbar}>
        <View style={styles.topbarLeft}>
          {showBack ? (
            <Pressable
              onPress={() => router.back()}
              style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="পিছনে যান"
            >
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                <Path
                  d={IconPaths.chevronLeft}
                  stroke={Colors.forestText}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>
          ) : null}
          <View style={styles.titleCol}>
            <AppText variant="h2" weight="bold" numberOfLines={1}>
              {titleBn}
            </AppText>
            <AppText variant="caption" latinOnly color={Colors.textSecondary} numberOfLines={1}>
              {screenId} · {titleEn}
            </AppText>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody}>
        <View style={styles.card}>
          <View style={styles.badge}>
            <AppText variant="caption" weight="semibold" latinOnly color={Colors.deepTeal}>
              {moduleName}
            </AppText>
          </View>
          <AppText variant="h3" weight="semibold" style={styles.cardHeading}>
            নেটিভ ফাউন্ডেশন রুট প্রস্তুত
          </AppText>
          <AppText variant="bodySm" color={Colors.textSecondary}>
            এই স্ক্রিনটি অনুমোদিত আর্কিটেকচার অনুযায়ী Expo Router ও ফাউন্ডেশন থিমের সাথে সংযুক্ত করা হয়েছে।
          </AppText>
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.bgMain,
  },
  topbar: {
    minHeight: 62,
    backgroundColor: Colors.surfaceWhite,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingHorizontal: Spacing.lg,
    justifyContent: 'center',
  },
  topbarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: Colors.softSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.78,
  },
  titleCol: {
    flex: 1,
  },
  scrollBody: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  card: {
    backgroundColor: Colors.surfaceWhite,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.paleGreen,
  },
  cardHeading: {
    marginTop: Spacing.xs,
  },
});
