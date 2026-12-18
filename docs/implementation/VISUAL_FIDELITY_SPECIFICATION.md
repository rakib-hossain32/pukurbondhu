# PukurBondhu — Visual Fidelity Specification

**Contract Binding:** Governed by [IMPLEMENTATION_CONTRACT.md](./IMPLEMENTATION_CONTRACT.md). All native screens must reproduce these exact visual proportions, typography, colors, assets, and negative-space navigation mechanics using native components (never full-screen static screenshots).

---

## 1. Viewport Geometry & Measured Chrome Reference

Measured across `47` viewport runs in headless Chromium (`docs/implementation/reference/screen-specifications/dom-metrics.json`):

| Metric | Compact (`360×800`) | Primary (`393×852`) | Large (`412×915`) | Notes |
|---|---|---|---|---|
| **Horizontal Screen Margin** | `14dp` | `16dp` | `16dp` | Applies to `.aq-canvas` and `.screen-pad` (`horizontalOverflowPx = 0` on all 47 views). |
| **System Status Bar** | `30px` | `30px` | `30px` | Native React Native uses dynamic `useSafeAreaInsets().top`. Transparent/dark-teal `#174A3E` on Owner/Manager `S04` and `#0B6657` on `S01`; `#E8F3EE` on Worker `S04`; `#FAFBF9` on Accountant/inner screens. |
| **Top App Bar (`.app-topbar`)** | `65px` | `65px` (`53px` no-sub, `76px` dual-line) | `65px` | `#FFFFFF` surface, `1px solid #E3EAE5` hairline divider. |
| **Home 3D Canopy Height (`.aq-canopy`)** | `169px` Owner/Mgr, `153px` Worker, `158px` Acct | `183px` Owner/Mgr, `165px` Worker, `172px` Acct | `183px` Owner/Mgr, `165px` Worker, `172px` Acct | Seamless bleed behind status bar; Owner/Manager close with concave `#FAFBF9` SVG arch (`14px` tall). |
| **Floating Bottom Nav Height** | `68px` | `68px` | `68px` | Overlaid cleanly above `18px` gesture bar; scroll content clears bottom via `92px` bottom padding. |

---

## 2. Color Palette & Surface Layering (`tokens/pukurbondhu.tokens.json`)

- **Primary Brand Teal:** `#0B6657` (top button highlight `#0D7262`, pressed `#084E42`)
- **Deep Forest Headings:** `#174A3E` (`> 9:1` contrast on white/ivory canvas)
- **Botanical Ivory Canvas:** `#FAFBF9` (exposed cleanly inside bottom nav negative-space cutout)
- **Surface Hierarchy:** Pure White `#FFFFFF` cards (`18dp` radius, `1dp` `#E3EAE5` border), Pale Green `#E8F3EE` active/selected tints, Soft Surface `#F4F8F6` inset horizon panels (`feed runway`, `reconciliation bars`).
- **Semantic Accents:** Warm Gold `#D99C2B` (`#FBF4E6` soft bg, `#EDD5A4` border) for receivables/oxygen cautions/focal highlights only; Destructive Error `#A33D36` (`#F9ECEB` soft bg, `#E7C0BD` border).

---

## 3. Global Dual-Script Typography Fidelity

- **Bengali Script:** Exclusively `'Noto Sans Bengali'` (`400`, `500`, `600`, `700`) for all Bangla words, punctuation, Taka `৳`, and numerals `০–৯`.
- **Latin & Technical Identifiers:** Exclusively `'Inter'` (`400`, `500`, `600`, `700`) with tabular numerals where appropriate (`mg/L`, `pH`, `#SALE-001`, EN labels).
- **Measured Type Hierarchy:**
  - Owner/Accountant Hero Profit / Cash Display: `34px` (`30px` on `360×800`), Weight `700`, `#174A3E` / `#0B6657`.
  - Owner Estate Number (`৪` Ponds): `26px`, Weight `700`.
  - Top Bar Screen Titles: `18px` (`16.5px` on compact header), Weight `700`.
  - Form Inputs & Body Copy: `16px` (`Noto Sans Bengali`), line-height `1.45–1.55`.
  - Compact Alert / Subtitle / Telemetry Copy: `11.5px–13.5px` (do not shrink below `11sp` on React Native).

---

## 4. Floating Negative-Space Nav & 3D Diorama Fidelity Rules

1. **Bottom Navigation Architecture:**
   - Must keep the **curved negative-space SVG cradle cut-out** (`renderBottomNavBackdrop`, cubic Bézier depth `44px` inside `68px` height) leaving open `#FAFBF9` screen canvas beneath and around the center **Record** button.
   - Left (`Tabs 1 & 2`) and Right (`Tabs 4 & 5`) sit on `#FFFFFF` with a `1px #E3EAE5` top hairline; **no card, pill halo, or border** may sit around the `50×50dp` (`46×46dp` at `360dp`) sculpted green Record squircle (`17px` radius, `quickRecord` icon).
   - **Zero underlines** on active navigation tabs (use `44×28dp` `#E8F3EE` pill behind icon + `#0B6657` SemiBold label).
2. **Hero 3D Diorama Compositing on Native Android:**
   - Owner (`owner-aquaculture.webp`) uses directional `#174A3E` linear scrim overlay protecting left typography.
   - Manager (`manager-operations.webp`), Worker (`worker-feeding.webp`), and Accountant (`accountant-harvest.webp`) rely on CSS radial `mask-image` or `mix-blend-mode: multiply` in Chromium. On native Android (`React Native`), pre-render/use alpha-masked PNG/WebP variants or `@shopify/react-native-skia` blend/gradient masks so zero rectangular image seams appear.

---

## 5. Touch-Target Audit Note from Chrome Measurements

`dom-metrics.json` recorded minimum visual button heights of `30–36px` on compact header links (`.pb-link-btn`, `.dash-sync-compact`) and `8px` on `S02` carousel dot indicators. During Native Android implementation, **retain identical visual pill/link geometry** while wrapping compact interactive controls with **`hitSlop` / `minTouchSize` >= `48×48dp`** (`Pressables`) so usability matches accessibility requirements without bloating visual spacing.
