# PukurBondhu (পুকুরবন্ধু) — Design System Master Specification

> **Aesthetic Direction:** Quiet Luxury Agritech — Premium Functional Minimalism  
> **Platform:** Android Native (React Native + Expo)  
> **Primary Frame:** `393 × 852 dp` | **Compact:** `360 × 800 dp` | **Large:** `412 × 915 dp`  
> **Primary Language:** Bengali (`Noto Sans Bengali`) | **Secondary Language:** English (`Inter`)  
> **Tagline:** "আপনার পুকুর, আপনার হিসাব, আপনার লাভ।" — *Your ponds. Your operations. Your numbers. All in one place.*

---

## 1. Visual Moodboard & Brand Identity

- **Visual Tone:** Calm river-water depth (`#0B6657`), editorial botanical paper (`#FAFBF9`), crisp white ledgers (`#FFFFFF`), restrained brass/harvest-gold accents (`#D99C2B`) reserved strictly for highlights, active selections, and key financial/attention cues.
- **Brand Mark:** Original continuous-line pond ripple + stylized Rui/Pangas fin geometry inside a `20dp` squircle or open seal. Never use emoji icons or generic stock fish clip-art.
- **Anti-Patterns (Strictly Forbidden):** Heavy gradients, neon accents, crypto-dark cards, glassmorphism blur layers, thick drop shadows, decorative giant illustrations, web sidebars, or icon-only navigation without Bengali labels.

---

## 2. Colour Tokens (3-Layer Architecture)

### 2.1 Primitive & Brand Palette

| Token | Hex | Role |
|---|---|---|
| `brand.deepTeal` | `#0B6657` | Primary brand action, active navigation, key headers |
| `brand.deepTealPressed` | `#084E42` | Pressed/ripple feedback on primary actions |
| `brand.forestText` | `#174A3E` | Primary headings, dark editorial emphasis |
| `brand.paleGreen` | `#E8F3EE` | Active tint surface, selected chip fill, subtle badge bg |
| `brand.softSurface` | `#F4F8F6` | Nested informational cards, secondary containers |
| `brand.warmAccent` | `#D99C2B` | Restrained premium accent, pending sync/attention, star/tier |
| `brand.warmAccentSoft` | `#FBF4E6` | Warm warning/attention surface tint |
| `brand.error` | `#A33D36` | Error states, mortality/critical alerts, destructive actions |
| `brand.errorSoft` | `#F9ECEB` | Soft error banner / alert card fill |

### 2.2 Neutral & Surface Tokens

| Token | Hex | Role |
|---|---|---|
| `neutral.bgMain` | `#FAFBF9` | Screen canvas background (warm botanical off-white) |
| `neutral.surfaceWhite` | `#FFFFFF` | Primary cards, bottom sheets, top bar, bottom nav |
| `neutral.surfaceSubtle` | `#EEF3F0` | Input wells, segmented control tracks, table headers |
| `neutral.textPrimary` | `#174A3E` | High-emphasis Bengali & English copy (contrast > 9:1 on `#FFFFFF`) |
| `neutral.textBody` | `#243B35` | Comfortable reading body text |
| `neutral.textSecondary` | `#66746E` | Supporting metadata, labels, timestamps (contrast >= 4.7:1 on `#FFFFFF`) |
| `neutral.textMuted` | `#8A9691` | Placeholders, disabled text (non-interactive only) |
| `neutral.border` | `#E3EAE5` | 1dp hairline structural borders & dividers |
| `neutral.borderStrong` | `#C7D5CD` | Focused/selected card borders |

### 2.3 Semantic Status Tokens

| Status | Text / Icon | Surface | Border |
|---|---|---|---|
| `status.positive` (Synced / Profit / Normal) | `#0B6657` | `#E8F3EE` | `#BFE0D3` |
| `status.warning` (Pending Sync / Low Stock / Caution) | `#9B6A12` | `#FBF4E6` | `#EDD5A4` |
| `status.danger` (Sync Failed / Conflict / Critical) | `#A33D36` | `#F9ECEB` | `#E7C0BD` |
| `status.offline` (Offline / Local Only) | `#4A5953` | `#EEF3F0` | `#D4DFD9` |

---

## 3. Typography System

### 3.1 Centralized Dual-Script Font Architecture
- **Bengali Typeface:** `Noto Sans Bengali` (Weights: `400`, `500`, `600`, `700` — bundled in `prototype/assets/fonts/` and `@expo-google-fonts/noto-sans-bengali`) scoped to Bengali Unicode (`U+0964–0965`, `U+0980–09FF` including `৳` and `০–৯`).
- **Latin & Numerals:** `Inter` (Weights: `400`, `500`, `600`, `700` — bundled in `prototype/assets/fonts/` and `@expo-google-fonts/inter`) scoped to Latin (`U+0000–00FF`, `tabular-nums`).
- **Global Inheritance Rule:** Single CSS stack `'Noto Sans Bengali', 'Inter', sans-serif` with explicit `font-family: inherit` on all native inputs, buttons, and selects. Never mix Bengali and English digits inside the same Bangla sentence (`৳১,৮৫,০০০`, `৪৮ কেজি` in Bangla mode; `৳185,000`, `48 kg` in English mode).
- **Bangla Line-Height Rule:** Bengali conjuncts & vowel marks (কার/ফলা) require `1.45–1.55` line-height multipliers so ascenders/descenders never clip.

| Style Token | Size (`sp`) | Line Height (`sp`) | Weight | Usage |
|---|---|---|---|---|
| `type.display` | `26` | `36` | `700` | Financial hero totals, onboarding titles |
| `type.h1` | `22` | `31` | `700` | Screen titles |
| `type.h2` | `18` | `26` | `600` | Section headings, card headers |
| `type.h3` | `16` | `24` | `600` | List titles, modal titles |
| `type.body` | `16` | `25` | `400` | Primary body copy (Android readability baseline) |
| `type.bodySm` | `14` | `21` | `400` | Secondary descriptions, helper text |
| `type.label` | `14` | `20` | `600` | Form labels, button labels, chip text |
| `type.caption` | `12` | `18` | `500` | Timestamps, unit hints, bottom nav labels |
| `type.metricLg` | `28` | `34` | `700` | Primary KPI numbers (`৳৫০,০০০`, `২০ কেজি`) |
| `type.metricMd` | `20` | `26` | `700` | Secondary card metrics |

---

## 4. Layout, Spacing, Radii & Elevation (Android)

- **Spacing Scale (`4dp` base grid):** `4`, `8`, `12`, `16`, `20`, `24`, `32`, `48`
- **Screen Horizontal Padding:** `16dp` (compact `360dp`: `16dp`; standard `393dp`: `16–20dp`; large `412dp`: `20dp`)
- **Touch Target Minimum:** `48 × 48 dp` for every tappable button, selector, list row, and icon control (`hitSlop` when visual icon is `20–24dp`).
- **Corner Radius System:**
  - Small controls (badges, chips, small inputs): `10–12dp`
  - Standard cards, list containers, primary inputs, buttons: `14–16dp`
  - Major surfaces, context headers, highlight summary cards: `20dp`
  - Dialogs & bottom sheets: `24dp` (top corners for bottom sheets)
- **Elevation:** Prefer `1dp` `#E3EAE5` borders and clean tonal surface contrast (`#FAFBF9` canvas vs `#FFFFFF` cards vs `#F4F8F6` inset panels) over heavy drop shadows. Subtle elevation `0 2px 8px rgba(11, 102, 87, 0.05)` reserved for bottom navigation and floating sheets.
- **Android System Chrome:**
  - Status bar clearance: `24–36dp` (`SafeAreaView` / `react-native-safe-area-context`)
  - Bottom navigation height: `68dp` + system gesture bar inset (`16–24dp`)
  - Central elevated Record (`রেকর্ড`) tab action: subtle `48dp` pill/circle in `#0B6657` with crisp `+` icon and `রেকর্ড` label—discoverable without breaking balance.

---

## 5. Mandatory UX & Safety Contracts

1. **Context Locking:** Every operational and financial entry form renders a pinned **Context Pill Bar** showing `খামার → পুকুর → চাষ চক্র` (Farm → Pond → Culture Cycle) so farmers never log feed, water tests, or expenses to the wrong pond.
2. **Offline-First Honesty:** Never display `"সিঙ্ক সম্পন্ন"` (Synced) unless confirmed. Explicitly distinguish 7 states: `অফলাইন` (Offline), `লোকালি সংরক্ষিত` (Saved locally), `সিঙ্কের অপেক্ষায়` (Waiting to sync), `সিঙ্ক হচ্ছে` (Syncing), `সিঙ্ক সম্পন্ন` (Synced), `সিঙ্ক ব্যর্থ` (Sync failed), `কনফ্লিক্ট পর্যালোচনা প্রয়োজন` (Conflict needs review).
3. **Progressive Disclosure:** Keep initial data entry to 3–4 essential fields; collapse optional metadata under `"আরও তথ্য যোগ করুন"` (Add more details).
4. **Financial Safety:** Never silently overwrite financial entries; provide explicit correction (`সংশোধন`), void (`বাতিল ও কারণ`), and audit trail history.
5. **Responsible Aquaculture Guidance:** Water quality and fish mortality screens must never auto-prescribe antibiotics/medicines or state unverified lab diagnoses; always label automated alerts as expert-reviewed thresholds and recommend Fisheries Officer / specialist consultation when abnormal.
6. **Estimated Biomass & Profit Labeling:** Calculated fish biomass and operating profit must always carry `"আনুমানিক"` (Estimated) markers.
