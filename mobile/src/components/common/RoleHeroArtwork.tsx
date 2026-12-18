import React, { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Colors, HeroIllustrations, Radii, Spacing } from '@/theme';
import type { UserRole } from '@/types/domain';
import { BrandLogo } from './AppIcon';

export interface RoleHeroArtworkProps {
  role: UserRole;
  aspectRatio?: number;
  style?: StyleProp<ViewStyle>;
  scrimOpacity?: number;
  rounded?: boolean;
  children?: React.ReactNode;
}

export function RoleHeroArtwork({
  role,
  aspectRatio = 16 / 9,
  style,
  scrimOpacity = 0.56,
  rounded = false,
  children,
}: RoleHeroArtworkProps) {
  const [hasError, setHasError] = useState(false);

  return (
    <View
      style={[
        styles.container,
        { aspectRatio },
        rounded && styles.rounded,
        style,
      ]}
    >
      {!hasError ? (
        <Image
          source={HeroIllustrations[role]}
          style={[StyleSheet.absoluteFill, styles.artwork]}
          contentFit="cover"
          transition={150}
          onError={() => setHasError(true)}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.fallbackWatermark]}>
          <BrandLogo size={52} variant="white" />
        </View>
      )}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: `rgba(23, 74, 62, ${scrimOpacity})` },
        ]}
      />
      <View style={styles.foreground}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: Colors.forestText,
    position: 'relative',
    overflow: 'hidden',
  },
  rounded: {
    borderRadius: Radii.lg,
    borderCurve: 'continuous',
  },
  artwork: {
    opacity: 0.92,
  },
  fallbackWatermark: {
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    padding: Spacing.lg,
    opacity: 0.45,
  },
  foreground: {
    flex: 1,
    padding: Spacing.lg,
    justifyContent: 'space-between',
    zIndex: 2,
  },
});
