import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing } from '@/theme';
import { BrandLogoSvg } from './BrandLogoSvg';
import { AppText } from './AppText';

interface LoadingScreenProps {
  messageBn?: string;
}

export function LoadingScreen({
  messageBn = 'পুকুরবন্ধু লোড হচ্ছে...',
}: LoadingScreenProps) {
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.center}>
        <View style={styles.crestBox}>
          <BrandLogoSvg size={64} />
        </View>
        <AppText variant="display" weight="bold" color="#FFFFFF" style={styles.brandBn}>
          পুকুরবন্ধু
        </AppText>
        <AppText variant="caption" weight="semibold" latinOnly color="rgba(255,255,255,0.84)">
          PUKURBONDHU · ANDROID FOUNDATION
        </AppText>
        <ActivityIndicator color={Colors.warmAccent} size="small" style={styles.spinner} />
        <AppText variant="bodySm" color="rgba(255,255,255,0.85)">
          {messageBn}
        </AppText>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.deepTeal,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxl,
    gap: Spacing.sm,
  },
  crestBox: {
    padding: 8,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginBottom: Spacing.sm,
  },
  brandBn: {
    marginTop: Spacing.xs,
  },
  spinner: {
    marginTop: Spacing.xl,
  },
});
