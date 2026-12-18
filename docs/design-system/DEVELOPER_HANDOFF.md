# PukurBondhu Developer Handoff (React Native + Expo)

## 1. Stack & Packages
- **Framework:** React Native + Expo SDK + TypeScript (`expo-router`)
- **Fonts:** `@expo-google-fonts/noto-sans-bengali` + `@expo-google-fonts/inter` (`400`, `500`, `600`, `700`)
- **Icons & Custom SVG:** `react-native-svg` (`brandLogoSvg`, `quickRecord`, `stateArtworkSvg`) + Phosphor/Lucide stroke icons (`1.75px` stroke)
- **Local Persistence:** `expo-sqlite` transactional storage + Outbox queue implementing the 7 `SYNC_STATES`
- **Safe Areas & Touch:** `react-native-safe-area-context` + `Pressable` with `android_ripple={{ color: '#E8F3EE' }}` and `hitSlop` ensuring `>= 48dp` targets

## 2. Token Mapping (`tokens/theme.ts` & `tokens/pukurbondhu.tokens.json`)
- Import `Colors`, `Spacing`, `Radii`, `Typography`, `Motion`, and `Elevation` directly from `tokens/theme.ts`.
- Never hardcode hex values or raw font sizes inside screen components.
- Wrap all domain calculations via pure functions matching `prototype/js/domain.js` (`convertArea`, `calcApparentFCR`, `calcFinancialSummary`, `getQuickRecordActions`).

## 3. Responsive Breakpoints Tested
- **Compact (`360×800dp`):** `14dp` horizontal screen padding, `46×46dp` signature squircle, compact hero metric `27sp`, scrollable full-bleed chip row.
- **Primary (`393×852dp`):** `16dp` horizontal screen padding, `50×50dp` signature squircle, `31sp` hero metric.
- **Large (`412×915dp`):** `16–20dp` horizontal padding, comfortable vertical breathing room.
