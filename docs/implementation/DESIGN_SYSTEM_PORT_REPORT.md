# PUKURBONDHU — NATIVE DESIGN SYSTEM PORT REPORT

**Scope:** Exact port of the approved PukurBondhu visual design system into `mobile/` (`React Native + Expo + TypeScript`) without modifying the approved `prototype/`, `tokens/`, `docs/research/`, `docs/product-audit/`, `docs/implementation/reference/`, or `tests/`.  
**Source of Truth Used:** `tokens/pukurbondhu.tokens.json`, `tokens/theme.ts`, `docs/design-system/MASTER.md`, `docs/implementation/VISUAL_FIDELITY_SPECIFICATION.md`, `docs/implementation/IMAGE_ASSET_MAP.md`, and `prototype/js/icons.js`.

---

## 1. Centralized Design Token Modules Created

All tokens are exported from a single typed barrel at `mobile/src/theme/index.ts` across modular domain files:

| Module Path | Key Exports | Approved Values Preserved |
|---|---|---|
| `mobile/src/theme/colours.ts` | `Colours`, `Colors` | `#0B6657` (`deepTeal`), `#174A3E` (`forestText`), `#E8F3EE` (`paleGreen`), `#F4F8F6` (`softSurface`), `#D99C2B` (`warmAccent`), `#A33D36` (`error`), `#FAFBF9` (`bgMain`), `#FFFFFF` (`surfaceWhite`), `#EEF3F0` (`surfaceSubtle`), `#66746E` (`textSecondary`), `#E3EAE5` (`border`) |
| `mobile/src/theme/semanticColours.ts` | `SemanticColours` | `positive`, `warning` (`#9B6A12`), `danger`, `offline` (`#4A5953`), `alertBars`, and role hero `canopy` tokens |
| `mobile/src/theme/typography.ts` | `FontFamilies`, `TypeScale`, `Typography`, `FontWeightName`, `TypeVariant` | Dual-script weight mapping (`400`, `500`, `600`, `700`) for `Noto Sans Bengali` & `Inter`; 13 scale presets (`heroDisplay` `34/40` down to `micro` `11/15`) |
| `mobile/src/theme/spacing.ts` | `Spacing` | Centralized spacing scale (`xs` through `xxxl`) |
| `mobile/src/theme/radius.ts` | `Radii` | `sm: 10`, `md: 14`, `button: 15`, `squircle: 17`, `lg: 18`, `xl: 22`, `sheet: 24`, `pill: 999` |
| `mobile/src/theme/elevation.ts` | `Elevation` | Android elevation levels |
| `mobile/src/theme/shadows.ts` | `Shadows` | `none`, `subtle`, `navBar`, `quickRecordSquircle`, `sheet` |
| `mobile/src/theme/motion.ts` | `Motion` | Restrained motion timing & spring tokens |
| `mobile/src/theme/iconSizes.ts` | `IconSizes` | Standardized icon sizing scale (`md: 20`, etc.) |
| `mobile/src/theme/componentSizes.ts` | `ComponentSizes` | Android breakpoints (`360×800`, `393×852`, `412×915`), `touchMin: 48`, `buttonPrimaryHeight: 52`, `inputHeight: 52`, `bottomNavHeight: 68`, `squircleSize: 50`, `heroCanopyHeight` |
| `mobile/src/theme/assets.ts` | `FontAssets`, `HeroIllustrations` | Offline `require(...)` map for all 8 local `.ttf` fonts and 4 `.webp` role 3D dioramas |

---

## 2. Offline-Bundled Local Font System

- **Bundled Files (`mobile/src/assets/fonts/`):** 8 `.ttf` font files bundled locally and registered in `mobile/src/app/_layout.tsx` via `useFonts(FontAssets)` from `expo-font`:
  - `NotoSansBengali_400Regular.ttf` (141 KB in Android Metro output)
  - `NotoSansBengali_500Medium.ttf` (141 KB in Android Metro output)
  - `NotoSansBengali_600SemiBold.ttf` (142 KB in Android Metro output)
  - `NotoSansBengali_700Bold.ttf` (141 KB in Android Metro output)
  - `Inter_400Regular.ttf` (342 KB in Android Metro output)
  - `Inter_500Medium.ttf` (343 KB in Android Metro output)
  - `Inter_600SemiBold.ttf` (344 KB in Android Metro output)
  - `Inter_700Bold.ttf` (344 KB in Android Metro output)
- Removed multi-weight barrel imports from `mobile/src/app/_layout.tsx` so Metro Android bundle includes strictly the 8 approved weights without unintended font variants.
- Verified mixed Bengali-English text (`"পুকুর ০২: DO ৩.৯ mg/L · Rahman Farm"`) via Unicode segment detection (`/([\u0964-\u0965\u0980-\u09FF]+...)/`) so Bengali glyphs render in `NotoSansBengali_*` while English/Latin runs render in `Inter_*`.

---

## 3. Preserved Visual Assets & Vector Graphics

- **3D Role Hero Artworks (`mobile/src/assets/illustrations/dashboard/`):** Copied directly from approved visual assets with zero regeneration or stock substitution:
  - `owner-aquaculture.webp` (96 KB)
  - `manager-operations.webp` (85 KB)
  - `worker-feeding.webp` (52 KB)
  - `accountant-harvest.webp` (33 KB)
- **Hero Surface (`mobile/src/components/common/RoleHeroArtwork.tsx`):** Uses `expo-image` with `contentFit="cover"`, `aspectRatio = 16 / 9`, controlled forest-tinted scrim overlay, and a graceful `BrandLogo` watermark `onError` fallback.
- **Vector Iconography (`mobile/src/components/common/AppIcon.tsx`):** Ported `BrandLogo` and all 34 custom stroke icons verbatim from `prototype/js/icons.js` onto `react-native-svg` (`1.75` stroke width, rounded caps/joins), including `quickRecord` with its muted gold (`#D99C2B`) highlight dot.
- **Empty/Status Artwork (`mobile/src/components/common/StateArtworkSvg.tsx`):** Ported all 6 `stateArtworkSvg` kinds (`pond`, `success`, `warning`, `danger`, `offline`, `ledger`).

---

## 4. Reusable Typography Components

Created inside `mobile/src/components/typography/` (and re-exported compatibly via `mobile/src/components/common/AppText.tsx`):

- `AppText` — Dual-script automatic Unicode switcher, supports `variant`, `weight` (`regular` | `medium` | `semibold` | `bold`), `latinOnly`, `bengaliOnly`, `color`, and `includeFontPadding: false` on Android.
- `AppHeading` — Semantic heading (`accessibilityRole="header"`) supporting `heroDisplay | display | h1 | h2 | h3`.
- `AppLabel` — Field/badge label with optional `compact` sizing and semantic error asterisk (`required`).
- `AppNumber` — Tabular numeric component (`tabular-nums`) using `formatNum(locale, ...)` and optional `unit` suffix (`কেজি`, `শতাংশ`).
- `AppCurrency` — Tabular BDT `৳` formatter via `formatBDT(amount, locale)` with semantic tones (`default`, `profit`, `loss`, `warning`, `inverse`).
- `AppBengaliText` — Enforces `Noto Sans Bengali` with relaxed Bengali line-height (`>= 1.48 * fontSize`) to prevent matra/conjunct clipping.

---

## 5. Verification Performed & Observed Results

1. **TypeScript Static Check:**
   - Command: `.\node_modules\.bin\tsc.cmd --noEmit` (inside `mobile/`)
   - Result: Exited with code `0` (0 errors across all `mobile/` TypeScript files after final edits).
2. **Android & Web Production Bundle Export (Expo CLI):**
   - Command: `npx expo export --platform android --output-dir .expo-verify-android` & `npx expo export --platform web --output-dir .expo-verify-web`
   - Result: Exited with code `0`; Android Hermes bundle (`_expo/static/js/android/entry-0e02d6a3aaea6a93f51515022889e9f1.hbc`, 4.6 MB) confirmed exact inclusion of the 8 local `.ttf` fonts and 4 `.webp` role dioramas; all 31 Web routes exported cleanly. Temporary `.expo-verify-*` directories removed afterward.
3. **Browser Visual & Font Telemetry Check (Headless Chrome CDP):**
   - Verified rendered `Splash` and `Home` Design System Verification Specimen across `393×852` (Owner & Worker role switches) and compact `360×800` viewports.
   - `document.fonts` reported all 8 faces (`NotoSansBengali_{400Regular,500Medium,600SemiBold,700Bold}` and `Inter_{400Regular,500Medium,600SemiBold,700Bold}`) with `status: "loaded"`.
   - Compact `360×800` layout check recorded `{"innerWidth":360,"scrollWidth":360}` (zero horizontal overflow).
4. **Approved Prototype Integrity Regression Check:**
   - Command: `node tests/verify-pukurbondhu.mjs`
   - Result: `ALL 15 AUTOMATED TEST SUITES PASSED (31 screens × 4 personas = 124 renders verified)`.
5. **Host Android Emulator / Device Note:**
   - Native Android device/emulator binary (`adb` / Android SDK) is not installed on this Windows host, so on-device APK/emulator screenshot inspection remains deferred until run on an Android SDK environment. Metro Android Hermes bundle asset verification and responsive Chrome mobile viewport inspection passed without issue.
