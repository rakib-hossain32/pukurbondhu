import type { UserRole } from '@/types/domain';

/**
 * Approved Local Font Assets (8 Weights Bundled Offline in mobile/src/assets/fonts/)
 * Zero runtime CDN calls or unexpected third-party OS fallback.
 */
export const FontAssets = {
  NotoSansBengali_400Regular: require('../assets/fonts/NotoSansBengali_400Regular.ttf'),
  NotoSansBengali_500Medium: require('../assets/fonts/NotoSansBengali_500Medium.ttf'),
  NotoSansBengali_600SemiBold: require('../assets/fonts/NotoSansBengali_600SemiBold.ttf'),
  NotoSansBengali_700Bold: require('../assets/fonts/NotoSansBengali_700Bold.ttf'),
  Inter_400Regular: require('../assets/fonts/Inter_400Regular.ttf'),
  Inter_500Medium: require('../assets/fonts/Inter_500Medium.ttf'),
  Inter_600SemiBold: require('../assets/fonts/Inter_600SemiBold.ttf'),
  Inter_700Bold: require('../assets/fonts/Inter_700Bold.ttf'),
} as const;

/**
 * Approved Custom 3D Aquaculture Dioramas (Preserved Untouched WebP Assets)
 */
export const HeroIllustrations: Record<UserRole, number> = {
  owner: require('../assets/illustrations/dashboard/owner-aquaculture.webp'),
  manager: require('../assets/illustrations/dashboard/manager-operations.webp'),
  worker: require('../assets/illustrations/dashboard/worker-feeding.webp'),
  accountant: require('../assets/illustrations/dashboard/accountant-harvest.webp'),
};
