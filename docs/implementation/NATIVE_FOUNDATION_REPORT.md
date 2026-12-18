# PukurBondhu — Native Expo Foundation Report

**Date:** 2026-12-17  
**Project Directory:** `e:\Rakib Hossain\python\ui-design\mobile`  
**Contract Compliance:** Zero changes to `prototype/`, `docs/research/`, `docs/product-audit/`, `docs/implementation/reference/`, `tokens/`, or `tests/`. Root verification suite still passes `15 / 15` (`124` renders).

---

## 1. Installed Stack & Versions (`mobile/package.json` & `mobile/app.json`)

Scaffolded via official CLI: `npx --yes @expo/agent-cli@latest new mobile --name PukurBondhu --no-git --json`

| Component | Package / Version | Purpose |
|---|---|---|
| **Expo SDK & Core** | `expo ~58.1.4`, `react 19.3.0`, `react-native 0.88.2`, `typescript ~6.0.3` | Android-first native TypeScript runtime |
| **Navigation** | `expo-router ~58.1.1`, `react-native-safe-area-context`, `react-native-gesture-handler`, `react-native-screens` | File-based typed routes, `(auth)`/`(tabs)`/feature stacks |
| **Local SQLite & Sync** | `expo-sqlite` (configured in `app.json` + COOP/COEP in `metro.config.js`) | Transactional WAL SQLite (`local_profile`, `farms`, `ponds`, `culture_cycles`, `sync_outbox`) |
| **State & Validation** | `zustand`, `@tanstack/react-query`, `zod`, `react-hook-form` | UI/session store, reactive SQLite query layer, strict form validation |
| **Typography & Media** | `@expo-google-fonts/noto-sans-bengali`, `@expo-google-fonts/inter`, `expo-font`, `expo-image`, `react-native-svg` | Bundled dual-script TTF fonts, `4` `.webp` 3D dioramas, `BrandLogoSvg`, `FoundationTabBar` SVG negative-space cutout |

### Architectural Folder Decision (`expo-project-structure`)
Expo SDK 58 template uses `mobile/src/app/` as the Expo Router root (`@/* -> ./src/*`, with `@/assets/* -> ["./src/assets/*", "./assets/*"]` in `mobile/tsconfig.json`). Per `expo-project-structure`, when both `app/` and `src/app/` exist Expo Router ignores top-level `app/`. All routes (`(auth)`, `(tabs)`, `farms`, `ponds`, `cycles`, `operations`, `finance`, `team`, `settings`) therefore live cleanly under `mobile/src/app/`, while all feature modules (`auth` through `notifications`), shared components, `theme`, `assets`, `database`, `repositories`, `services`, `domain`, `hooks`, `types`, and `utils` live under `mobile/src/`.

---

## 2. Implemented Foundation Modules

- **App Config & Env:** `mobile/app.json` (`com.pukurbondhu.app`, `#0B6657` splash/adaptive icon, `userInterfaceStyle: "light"`, `typedRoutes: true`), `mobile/metro.config.js` (WASM + COOP/COEP headers), `mobile/.env.example`, `mobile/src/config/env.ts`.
- **Entry Shell & Error Handling (`mobile/src/app/_layout.tsx`):** `GestureHandlerRootView` -> `SafeAreaProvider` -> `AppErrorBoundary` -> `QueryClientProvider` -> `SQLiteProvider` (`onInit: initializeDatabase`) -> `ThemeProvider` -> `<Stack>` with `LoadingScreen` shown while `Noto Sans Bengali` & `Inter` load.
- **SQLite & Repositories:** `mobile/src/database/client.ts` (WAL + FK + `PRAGMA user_version = 1` + demo `farm-1` seed), `mobile/src/repositories/farm-repository.ts` (`listActiveFarms`).
- **Centralized Theme & Assets:** `mobile/src/theme/index.ts`, `mobile/src/theme/assets.ts` (`HeroIllustrations`), `mobile/src/assets/illustrations/dashboard/*.webp` (`4` files), `mobile/src/assets/fonts/*.woff2`, `mobile/src/assets/icons/index.ts`.
- **Reusable Foundation UI (`mobile/src/components/`):** `AppText`, `BrandLogoSvg`, `LoadingScreen`, `ScreenShell`, `AppErrorBoundary`, and `FoundationTabBar` (using SDK 58 `emitter` + `navigateToTab` and `react-native-svg` negative-space curved cutout + `50×50` Record squircle).
- **Navigation Shell Routes (`mobile/src/app/`):**
  - `(auth)/splash.tsx`, `(auth)/onboarding.tsx`, `(auth)/sign-in.tsx`
  - `(tabs)/_layout.tsx`, `index.tsx` (displays live `HeroIllustrations[role]`, live `listActiveFarms(db)` count, role switcher, route verification links), `ponds.tsx`, `reports.tsx`, `profile.tsx`
  - `farms/form.tsx`, `ponds/[pondId].tsx`, `ponds/form.tsx`, `cycles/setup.tsx`, `operations/{feeding,inventory,water-quality,mortality,growth}.tsx`, `finance/{expenses,harvest,payments}.tsx`, `team/{members,tasks}.tsx`, `settings/preferences.tsx`
  - All `17` requested feature folders populated under `mobile/src/features/*/index.ts`.

---

## 3. Commands Executed & Verified Results

| Check | Command Run | Outcome |
|---|---|---|
| **TypeScript Strict Check** | `cd mobile && .\node_modules\.bin\tsc.cmd --noEmit` | **PASS** (`0` errors) |
| **Expo Project Diagnostics** | `cd mobile && npx --yes @expo/agent-cli@latest doctor` | **PASS** (`20/20 checks passed`, `0` failures, `expo go compatible`) |
| **Metro Android Bundle Export** | `cd mobile && EXPO_NO_TELEMETRY=1 npx expo export --platform android --output-dir .expo-verify-android` | **PASS** (`2,033` modules -> `4.6 MB` Hermes `.hbc` + `58` assets including `.webp` & TTF fonts cleanly bundled) |
| **Expo Router Static Web Export** | `cd mobile && EXPO_NO_TELEMETRY=1 npx expo export --platform web --output-dir .expo-verify-web` | **PASS** (`31` static route entries, `30` JS route bundles) |
| **Live Browser & Router Navigation** | Headless Chrome (`393×852`) with COOP/COEP headers on exported foundation (`scratch/verify_mobile_web.mjs`) | **PASS** (`/(auth)/splash` rendered PukurBondhu emblem/Bangla copy; clicking CTA routed via Expo Router to `/(tabs)` displaying `রহমান ফিশ ফার্ম`, `SQLite Farms: 1`, `owner-aquaculture.webp`, and `FoundationTabBar` negative-space Record button) |
| **Prototype Preservation Check** | `node tests/verify-pukurbondhu.mjs` (run after cleaning `.expo-verify-*` temp directories) | **PASS** (`ALL 15 AUTOMATED TEST SUITES PASSED (31 screens × 4 personas = 124 renders verified)`) |

### Host Android Environment Note (Reported Honestly)
`ANDROID_HOME` and `%LOCALAPPDATA%\Android\Sdk` are not installed on this Windows host (`adb` / Android emulator unavailable), so live device launch on a physical phone or Android Virtual Device (`npx @expo/agent-cli dev --android`) requires either connecting a physical Android device running Expo Go on LAN or installing Android Studio/Emulator SDK tools. Android Metro Hermes bundling (`entry-*.hbc`) and Expo Router runtime navigation have both been verified directly.
