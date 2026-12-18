import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colours, Radii, Spacing } from '@/theme';
import { useSessionStore } from '@/services/session-store';
import {
  evaluateRouteAccess,
  type ProtectedRouteKey,
} from '@/features/permissions/route-guards';
import { AppHeading, AppText } from '@/components/typography';
import { AppIcon } from '@/components/common/AppIcon';
import { PrimaryButton } from '@/components/buttons';

export interface PermissionGateProps {
  routeKey: ProtectedRouteKey;
  pondId?: string | null;
  children: React.ReactNode;
}

export function PermissionGate({
  routeKey,
  pondId,
  children,
}: PermissionGateProps) {
  const router = useRouter();
  const role = useSessionStore((s) => s.role);
  const locale = useSessionStore((s) => s.locale);

  const decision = evaluateRouteAccess({ routeKey, role, pondId });

  if (decision.allowed) {
    return <>{children}</>;
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.card}>
        <View style={styles.iconBox}>
          <AppIcon name="lock" size={26} color={Colours.deepTeal} />
        </View>

        <AppHeading level="h2" style={styles.center}>
          {locale === 'en'
            ? decision.policy.deniedTitleEn
            : decision.policy.deniedTitleBn}
        </AppHeading>

        <AppText
          variant="bodySm"
          color={Colours.textSecondary}
          style={styles.center}
        >
          {locale === 'en'
            ? decision.policy.deniedDescEn
            : decision.policy.deniedDescBn}
        </AppText>

        <View style={styles.ctaWrap}>
          <PrimaryButton
            title={locale === 'en' ? 'Return to Home' : 'হোম পেজে ফিরে যান'}
            leftIcon="home"
            onPress={() => router.replace('/(tabs)')}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colours.bgMain,
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  card: {
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.xl,
    borderCurve: 'continuous',
    padding: Spacing.xxl,
    alignItems: 'center',
    gap: Spacing.md,
  },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: Colours.softSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
  ctaWrap: {
    width: '100%',
    marginTop: Spacing.xs,
  },
});
