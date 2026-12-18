# PukurBondhu — Visual Asset, Iconography & Token Inventory

**Audit Date:** 2026-12-17  
**Total Bundled Font & Image Assets:** `13` binary files (`~548 KB` total local payload) + `2` token files + inline vector registry (`icons.js`)

---

## 1. Local Typography Assets (`prototype/assets/fonts/` + `prototype/assets/fonts.css`)

| File Path | Weight | Unicode Range / Purpose | Exact File Size |
|---|---|---|---|
| `prototype/assets/fonts/noto-sans-bengali-bengali-400-normal.woff2` | `400` | Bengali body & copy (`U+0964–0965, U+0980–09FF`) | `44,352` B |
| `prototype/assets/fonts/noto-sans-bengali-bengali-500-normal.woff2` | `500` | Bengali labels, captions | `47,192` B |
| `prototype/assets/fonts/noto-sans-bengali-bengali-600-normal.woff2` | `600` | Bengali subheadings, chips | `47,636` B |
| `prototype/assets/fonts/noto-sans-bengali-bengali-700-normal.woff2` | `700` | Bengali headings & bold metrics | `47,788` B |
| `prototype/assets/fonts/inter-latin-400-normal.woff2` | `400` | English / Latin body | `23,664` B |
| `prototype/assets/fonts/inter-latin-500-normal.woff2` | `500` | English labels, metadata | `24,272` B |
| `prototype/assets/fonts/inter-latin-600-normal.woff2` | `600` | English headers, nav/chips | `24,452` B |
| `prototype/assets/fonts/inter-latin-700-normal.woff2` | `700` | Latin headings & financial tabular figures | `24,356` B |

- **Native Porting Note:** When initializing Expo, switch to `@expo-google-fonts/noto-sans-bengali` and `@expo-google-fonts/inter` (or bundle TTF/OTF equivalents via `expo-font`), mapping exact weight token names defined in `tokens/theme.ts` (`NotoSansBengali_400Regular`–`700Bold`, `Inter_400Regular`–`700Bold`). Note that React Native `<Text>` requires explicit `fontFamily` per weight rather than CSS font-weight inheritance.

---

## 2. Custom 3D Role Hero Illustrations (`prototype/assets/illustrations/dashboard/`)

All 4 custom stylized 3D diorama renders (`960×540` landscape WebP) are stored locally without external CDN dependencies:

| File Path | Persona | Subject & Scene | Exact Size | Rendering Strategy |
|---|---|---|---|---|
| `prototype/assets/illustrations/dashboard/owner-aquaculture.webp` | **Owner** | Isometric 4-pond farm estate, paddlewheel aerators, solar shed, underwater Pangas/Rui | `96,058` B | Full-bleed right-biased crop with `#174A3E` left directional scrim |
| `prototype/assets/illustrations/dashboard/manager-operations.webp` | **Manager** | Active pond cutaway with running aerator, water-test kit, probe & feed bucket | `85,066` B | Feathered radial/directional mask next to readiness dial (`১/৩`) |
| `prototype/assets/illustrations/dashboard/worker-feeding.webp` | **Worker** | Adult farmer broadcasting floating pellets over schooling Tilapia in pond cutaway | `51,620` B | Studio daylight backdrop blended over `#E8F3EE` (`mix-blend-mode: multiply`) |
| `prototype/assets/illustrations/dashboard/accountant-harvest.webp` | **Accountant** | Harvest landing pier with deep-teal & bamboo baskets of iced Rui/Catla, scale, tally books | `33,072` B | Warm ivory backdrop blended over `#FAFBF9` (`mix-blend-mode: multiply`) |

- **Native React Native Warning:** React Native `<Image>` does **not** universally support CSS `mix-blend-mode: multiply` or CSS `mask-image: radial-gradient(...)` natively without `@shopify/react-native-skia`, MaskedView, or pre-compositing transparent PNGs/matched scrims! Before native implementation, prepare transparent-alpha WebP/PNG cutouts (or `react-native-svg` / `LinearGradient` scrim overlays matching background tones) for Worker, Accountant, and Manager dioramas.

---

## 3. Vector Iconography & Custom SVG Artwork (`prototype/js/icons.js`)

- **`brandLogoSvg(size)`:** Square squircle `#0B6657` + `#D99C2B` / `#FFFFFF` layered pond-fish emblem.
- **`PATHS` (`34` stroke SVG icons):** `home`, `pond`, `plus`, `report`, `profile`, `bell`, `sync`, `chevronRight`, `chevronLeft`, `chevronDown`, `feed`, `droplet`, `wallet`, `fish`, `alert`, `check`, `users`, `camera`, `scale`, `lock`, `cloudOff`, `settings`, `calendar`, `table`, `edit`, `trash`, `shield`, `search`, `phone`, `download`, `sparkles`, `quickRecord` (custom pond-ripple + stylus + `#D99C2B` gold focal point), `archive`, `exportDoc`. Zero emoji icons.
- **`stateArtworkSvg(kind, size)` (`6` custom editorial illustrations):** `pond`, `success`, `warning`, `danger`, `offline`, `ledger`.
- **Native Porting Note:** Require `react-native-svg` (already noted in `DEVELOPER_HANDOFF.md`) to port all `34` icons, `stateArtworkSvg`, `renderBottomNavBackdrop` SVG curve, DO ring gauges, and `renderChartCard`.

---

## 4. Design Tokens & Theme Modules (`tokens/`)

- `tokens/pukurbondhu.tokens.json` (`4,782` B): Brand/Neutral/Semantic colors, font families, type scale (`display`–`metricMd`), `4dp` spacing, radii (`sm`–`pill`), motion durations (`140ms`/`200ms`/`150ms`), touch minimums (`48dp`), and frame sizes (`360×800`, `393×852`, `412×915`).
- `tokens/theme.ts` (`3,102` B): Strong TypeScript `as const` exports (`Colors`, `Spacing`, `Radii`, `Motion`, `Typography`, `Elevation`).
- **Missing Token Exports Identified:** Hero 3D image static imports (`ownerAquaculture`, `managerOperations`, `workerFeeding`, `accountantHarvest`) and canopy dark/soft scrim stops are currently defined inline in `prototype/styles.css` rather than `tokens/theme.ts`.
