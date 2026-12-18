export type FontWeightName = '400' | '500' | '600' | '700';

export const FontFamilies = {
  bengali: {
    '400': 'NotoSansBengali_400Regular',
    '500': 'NotoSansBengali_500Medium',
    '600': 'NotoSansBengali_600SemiBold',
    '700': 'NotoSansBengali_700Bold',
  },
  latin: {
    '400': 'Inter_400Regular',
    '500': 'Inter_500Medium',
    '600': 'Inter_600SemiBold',
    '700': 'Inter_700Bold',
  },
} as const;

export const TypeScale = {
  heroDisplay: { fontSize: 34, lineHeight: 40 },
  heroDisplayCompact: { fontSize: 30, lineHeight: 36 },
  metricLg: { fontSize: 28, lineHeight: 34 },
  display: { fontSize: 26, lineHeight: 36 },
  h1: { fontSize: 22, lineHeight: 31 },
  metricMd: { fontSize: 20, lineHeight: 26 },
  h2: { fontSize: 18, lineHeight: 26 },
  h3: { fontSize: 16, lineHeight: 24 },
  body: { fontSize: 16, lineHeight: 25 },
  bodySm: { fontSize: 14, lineHeight: 21 },
  label: { fontSize: 14, lineHeight: 20 },
  caption: { fontSize: 12, lineHeight: 18 },
  micro: { fontSize: 11, lineHeight: 15 },
} as const;

export type TypeVariant = keyof typeof TypeScale;

export const Typography = {
  fonts: {
    bengaliRegular: FontFamilies.bengali['400'],
    bengaliMedium: FontFamilies.bengali['500'],
    bengaliSemiBold: FontFamilies.bengali['600'],
    bengaliBold: FontFamilies.bengali['700'],
    latinRegular: FontFamilies.latin['400'],
    latinMedium: FontFamilies.latin['500'],
    latinSemiBold: FontFamilies.latin['600'],
    latinBold: FontFamilies.latin['700'],
  },
  scale: TypeScale,
} as const;
