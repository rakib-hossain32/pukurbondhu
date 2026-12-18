# PukurBondhu — Native Application & Toolchain Status

**Audit Date:** 2026-12-17  
**Target Native Stack (PRD §11):** React Native + Expo SDK + TypeScript + Expo Router + `expo-sqlite`

---

## 1. Current Workspace Native Status

| Check | Expected for Existing Native App | Observed Status | Evidence |
|---|---|---|---|
| `package.json` | Root dependencies (`expo`, `react-native`, `expo-router`, `expo-sqlite`) | **ABSENT** (`False`) | Not present in `e:\Rakib Hossain\python\ui-design` |
| `app.json` / `app.config.ts` | Android `package`, icon, adaptive icon, splash, permissions, plugins | **ABSENT** (`False`) | Not present |
| `tsconfig.json` | TypeScript compiler & path alias configuration | **ABSENT** (`False`) | Not present (`tokens/theme.ts` is standalone) |
| `src/` or `app/` | Expo Router file-based routes & React Native screens | **ABSENT** (`False`) | All UI screens exist solely in `prototype/js/*.js` |
| `android/` | Native Android Gradle prebuild or bare workflow directory | **ABSENT** (`False`) | Pure web prototype workspace |
| `tokens/theme.ts` | Shareable TS token constants | **PRESENT** (`3,102` B) | Valid standalone token definitions only |
| Host Node Tooling | Runtime capable of running `expo` / `@expo/agent-cli` | **PRESENT** | Node `v26.14.0`, npm `11.21.3` installed |
| Expo Agent Skills | `skills-lock.json` installed guidance | **PRESENT** | `8` pinned Expo skills (`expo-overview`, `expo-router`, `expo-native-ui`, `expo-design-system`, `expo-animation`, `expo-data-fetching`, `expo-project-structure`, `expo-examples`) |

---

## 2. Assessment Summary

1. **Greenfield Native Initialization Required:** No React Native or Expo project exists in this repository today. Treating `tokens/theme.ts` as an active React Native codebase would be inaccurate.
2. **Recommended Expo Workflow (`expo-overview` Skill Rules):**
   - When implementation is authorized, initialize cleanly via `npx --yes @expo/agent-cli@latest new <target-dir>` following `expo-project-structure` rather than hand-crafting boilerplate files, keeping `prototype/` untouched as the live visual reference harness (or initializing in a sibling/dedicated directory such as `mobile/`).
   - Verify exact compatible stable versions of **Expo SDK**, **React Native**, **Expo Router**, **`expo-sqlite`**, **`react-native-svg`**, **`@expo/ui`**, and **Android targetSdk (Play Store API `36` rule noted for late 2026)** on the actual machine at scaffolding time.
   - Because bespoke curved SVG bottom navigation, custom `Noto Sans Bengali` + `Inter` fonts, SVG DO gauges, and custom 3D `.webp` hero scrims are central visual signatures, an **Expo development build (`expo-dev-client`)** should be anticipated early alongside `expo-sqlite`.
