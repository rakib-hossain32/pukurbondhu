/**
 * PukurBondhu React Native + Expo Theme Tokens
 * Quiet Luxury Agritech — Android First
 */

export const Colors = {
  // Brand
  deepTeal: '#0B6657',
  deepTealLight: '#0D7262',
  deepTealPressed: '#084E42',
  forestText: '#174A3E',
  paleGreen: '#E8F3EE',
  softSurface: '#F4F8F6',
  warmAccent: '#D99C2B',
  warmAccentSoft: '#FBF4E6',
  error: '#A33D36',
  errorSoft: '#F9ECEB',

  // Neutrals
  bgMain: '#FAFBF9',
  surfaceWhite: '#FFFFFF',
  surfaceSubtle: '#EEF3F0',
  textPrimary: '#174A3E',
  textBody: '#243B35',
  textSecondary: '#66746E',
  textMuted: '#8A9691',
  border: '#E3EAE5',
  borderStrong: '#C7D5CD',
  focusRing: '#0B6657',

  // Semantic
  positive: '#0B6657',
  positiveSurface: '#E8F3EE',
  warning: '#9B6A12',
  warningSurface: '#FBF4E6',
  danger: '#A33D36',
  dangerSurface: '#F9ECEB',
  offline: '#4A5953',
  offlineSurface: '#EEF3F0',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  touchMin: 48,
} as const;

export const Radii = {
  sm: 10,
  md: 14,
  button: 15,
  squircle: 17,
  lg: 18,
  xl: 22,
  sheet: 24,
  pill: 999,
} as const;

export const Motion = {
  pressMs: 140,
  sheetEnterMs: 200,
  fadeMs: 150,
} as const;

export const Typography = {
  fonts: {
    bengaliRegular: 'NotoSansBengali_400Regular',
    bengaliMedium: 'NotoSansBengali_500Medium',
    bengaliSemiBold: 'NotoSansBengali_600SemiBold',
    bengaliBold: 'NotoSansBengali_700Bold',
    latinRegular: 'Inter_400Regular',
    latinMedium: 'Inter_500Medium',
    latinSemiBold: 'Inter_600SemiBold',
    latinBold: 'Inter_700Bold',
    webPrimaryStack: "'Noto Sans Bengali', 'Inter', sans-serif",
  },
  scale: {
    display: { fontSize: 26, lineHeight: 36, fontWeight: '700' as const },
    h1: { fontSize: 22, lineHeight: 31, fontWeight: '700' as const },
    h2: { fontSize: 18, lineHeight: 26, fontWeight: '600' as const },
    h3: { fontSize: 16, lineHeight: 24, fontWeight: '600' as const },
    body: { fontSize: 16, lineHeight: 25, fontWeight: '400' as const },
    bodySm: { fontSize: 14, lineHeight: 21, fontWeight: '400' as const },
    label: { fontSize: 14, lineHeight: 20, fontWeight: '600' as const },
    caption: { fontSize: 12, lineHeight: 18, fontWeight: '500' as const },
    metricLg: {
      fontSize: 28,
      lineHeight: 34,
      fontWeight: '700' as const,
      fontVariant: ['tabular-nums'] as const,
    },
    metricMd: {
      fontSize: 20,
      lineHeight: 26,
      fontWeight: '700' as const,
      fontVariant: ['tabular-nums'] as const,
    },
  },
} as const;

export const Elevation = {
  none: { elevation: 0 },
  subtle: {
    elevation: 1,
    shadowColor: '#0B6657',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
  },
  navBar: {
    elevation: 4,
    shadowColor: '#174A3E',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
  },
  sheet: {
    elevation: 8,
    shadowColor: '#174A3E',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
  },
} as const;
