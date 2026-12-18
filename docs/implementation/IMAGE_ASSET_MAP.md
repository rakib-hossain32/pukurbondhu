# PukurBondhu — Visual & Image Asset Map

**Preservation Rule:** All artwork files under `docs/implementation/reference/assets/` are exact copies/exports from the approved prototype (`prototype/assets/` and `prototype/js/icons.js`). **Do not regenerate or replace the approved 3D artworks.**

---

## 1. Custom 3D Hero Diorama Illustrations (`960×540` Offline `.webp`)

| Asset ID | Approved Prototype Path | Reference Copy Path | Size | Assigned Role (`S04`) | Visual Subject & Native Compositing Note |
|---|---|---|---|---|---|
| `hero-owner` | `prototype/assets/illustrations/dashboard/owner-aquaculture.webp` | `reference/assets/illustrations/dashboard/owner-aquaculture.webp` | `96,058` B | **Owner** | Isometric 4-pond aquaculture estate, aerators, solar shed, swimming fish; apply `#174A3E` directional left gradient scrim. |
| `hero-manager` | `prototype/assets/illustrations/dashboard/manager-operations.webp` | `reference/assets/illustrations/dashboard/manager-operations.webp` | `85,066` B | **Manager** | Pond cutaway, spinning aerator, water-test kit, probe, bucket; use elliptical radial mask + teal left scrim (avoid cream corner clipping on dark canopy). |
| `hero-worker` | `prototype/assets/illustrations/dashboard/worker-feeding.webp` | `reference/assets/illustrations/dashboard/worker-feeding.webp` | `51,620` B | **Worker** | Farmer broadcasting floating pellets over schooling Tilapia; prototype uses `mix-blend-mode: multiply` on `#E8F3EE` — convert/mask cleanly for RN Android. |
| `hero-accountant` | `prototype/assets/illustrations/dashboard/accountant-harvest.webp` | `reference/assets/illustrations/dashboard/accountant-harvest.webp` | `33,072` B | **Accountant** | Harvest landing pier, iced Rui/Catla baskets, hanging scale, tally books; prototype uses `mix-blend-mode: multiply` on `#FAFBF9` — convert/mask cleanly for RN Android. |

**Fallback Contract:** Every hero image carries fallback error suppression (`onerror` in web, subtle gradient background surface `#174A3E`/`#E8F3EE`/`#FAFBF9` beneath image in RN) so missing/decoding delays never show a broken frame.

---

## 2. Offline Typography Font Files (`8` `.woff2` Files + Registration)

| Font Family | Weights | Source & Reference Paths | Scope |
|---|---|---|---|
| **Noto Sans Bengali** | `400, 500, 600, 700` | `reference/assets/fonts/noto-sans-bengali-bengali-{400,500,600,700}-normal.woff2` (`44–48 KB` each) | Bengali Unicode `U+0964–0965, U+0980–09FF` |
| **Inter** | `400, 500, 600, 700` | `reference/assets/fonts/inter-latin-{400,500,600,700}-normal.woff2` (`23–24 KB` each) | Latin, ASCII, technical units, tabular numbers |
| Stylesheet | `@font-face` rules | `reference/assets/fonts/fonts.css` | Centralized web font registration |

*(For Expo/React Native Android, load TTF equivalents via `@expo-google-fonts/noto-sans-bengali` & `@expo-google-fonts/inter` with `expo-font`.)*

---

## 3. SVG Logos, Navigation Geometry & State Illustrations

| Asset File (`reference/assets/svg/`) | Origin | Usage |
|---|---|---|
| `brand-logo.svg` | `brandLogoSvg()` (`icons.js`) | `S01` Splash screen squircle + Workbench header mark (`#0B6657`, `#D99C2B`, `#FFFFFF` fish/ripple). |
| `bottom-nav-backdrop.svg` | `renderBottomNavBackdrop()` (`components.js`) | `393×68` curved negative-space bottom navigation backdrop (`M0,1 L142,1 C162,1 163,44 196.5,44 C230,44 231,1 251,1 L393,1 L393,68 L0,68 Z`) + `1px #E3EAE5` non-scaling stroke. |
| `states/state-pond.svg` | `stateArtworkSvg('pond')` | `S02` Onboarding, `S06A` Empty pond states (`pond` empty/search). |
| `states/state-success.svg` | `stateArtworkSvg('success')` | `E19` Save confirmation & completion states. |
| `states/state-warning.svg` | `stateArtworkSvg('warning')` | `E03`, `E05`, `E12`, `E13` Warning edge states & `S02`. |
| `states/state-danger.svg` | `stateArtworkSvg('danger')` | `E08`, `E09`, `E10`, `E11`, `E17`, `E21` Critical error/delete confirmation states. |
| `states/state-offline.svg` | `stateArtworkSvg('offline')` | `E06`, `E07` Offline & pending sync edge states. |
| `states/state-ledger.svg` | `stateArtworkSvg('ledger')` | `E15`, `S17` Finance & Onboarding finance explanation slides. |

---

## 4. Custom Vector Icons & Runtime Charts/Gauges

- **34 Stroke Icons (`reference/assets/svg/icons/icon-*.svg`, `24×24` viewBox, `1.75` stroke):** `home`, `pond`, `plus`, `report`, `profile`, `bell`, `sync`, `chevronRight`, `chevronLeft`, `chevronDown`, `feed`, `droplet`, `wallet`, `fish`, `alert`, `check`, `users`, `camera`, `scale`, `lock`, `cloudOff`, `settings`, `calendar`, `table`, `edit`, `trash`, `shield`, `search`, `phone`, `download`, `sparkles`, `quickRecord` *(signature stylus + ripple + `#D99C2B` pearl)*, `archive`, `exportDoc`.
- **Procedural Runtime Visualizations (Inline SVG — implement natively via `react-native-svg`):**
  - `aquaticDoRingSvg` (`44×44` pond DO ring gauge inside `S04` Habitat strip).
  - Manager Radial Readiness Dial (`46×46` / `56×56` arc inside `S04` Manager canopy).
  - `renderChartCard` (`320×148` bar charts on `S11`, `S13`, `S17` paired with tabular toggle).
  - Proportional Cash-vs-Due & Expense-Settlement horizontal split tracks (`aq-split-track` in `S04`).
- **Asset Inventory Verification Note:** There are **zero** separate standalone pond/fish/background raster PNG/WebP files outside the `4` `.webp` dioramas listed in §1 — all pond indicators, DO rings, background wave seams, and state graphics are vector SVGs rendered in code (`icons.js`, `components.js`, `dashboard-roles.js`).
