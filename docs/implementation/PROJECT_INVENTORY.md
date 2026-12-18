# PukurBondhu — Complete Project Inventory

**Audit Date:** 2026-12-17  
**Workspace Root:** `e:\Rakib Hossain\python\ui-design`  
**Audit Scope:** Strict read-only inspection (no code, styling, or native scaffolding modified)

---

## 1. Repository Architecture Overview

This workspace currently houses an **HTML5 / CSS3 / Vanilla ES6 Interactive Android Prototype**, a **W3C + TypeScript Design Token layer**, a **15-suite Node.js verification test suite**, and **Product Research / Design / Audit documentation**. There is **no React Native or Expo application** initialized yet.

| Directory / Root File | Role | Status |
|---|---|---|
| `prototype/` | Interactive mobile workbench & 31-screen Android UI simulation (`360×800`, `393×852`, `412×915`) | Active / Approved Visual & UX Truth |
| `prototype/js/` | Modular ES6 state, pure domain logic, SVG icons, reusable UI helpers, and screen renderers (`10` modules) | Complete & Tested |
| `prototype/assets/` | Bundled offline fonts (`Noto Sans Bengali`, `Inter`) & 3D role diorama images (`.webp`) | Complete (`13` files) |
| `tokens/` | Design token exports (`pukurbondhu.tokens.json`, `theme.ts`) | Complete (needs 3D asset refs when porting) |
| `design-system/` | `pukurbondhu/MASTER.md` UI/UX master guide | Present (contains minor legacy nav spec superseded by prototype) |
| `docs/research/` | Original Bengali Product Research & Development Blueprint (`.docx` + `.pdf`) | Complete (24 chapters, `832` paragraphs) |
| `docs/product-audit/` | Pre-remediation & post-remediation audit reports (`12` `.md` files) | Complete (several pre-3D/pre-nav cutout statements superseded) |
| `docs/design-system/` | Root specs (`8` files), `home-dashboard-redesign/` (`6` files), `signature-home-experience/` (`4` files) | Complete |
| `tests/` | `verify-pukurbondhu.mjs` automated verification suite | Active (`15` suites pass) |
| `skills-lock.json` | Installed Expo agent skills registry (`8` Expo skills) | Present |

---

## 2. Exact Source & Verification File Manifest

### A. Prototype Entry & Styling
- `prototype/index.html` (`6,631` bytes) — Workbench shell hosting Android device frame (`360×800`, `393×852`, `412×915`), persona switcher, 7 sync-state selector, `bn`/`en` switcher, Figma Pages (`00–16`), and Screen Atlas (`S01`–`S29` + `21` edge states).
- `prototype/styles.css` (`69,141` bytes) — Centralized tokens (`--pb-*`), typography inheritance (`Noto Sans Bengali` + `Inter`), button system, forms, floating negative-space bottom navigation, 3D diorama hero canopies/scrims, responsive breakpoints, and `prefers-reduced-motion` rules.

### B. Prototype JavaScript Modules (`prototype/js/`)
| File | Size | Primary Responsibility |
|---|---|---|
| `prototype/js/app.js` | `55,490` B | Workbench controller, `localStorage` persistence (`pukurbondhu_proto_state_v2`), URL query param hydration, live event delegation (`55+` actions), overlays/modals (`openRecordSheet`, context switcher, feed purchase/adjust, void expense, account delete). |
| `prototype/js/screens-foundation.js` | `55,404` B | Screen renderers `S01`–`S08` including `S06A` Pond List, `S06B` 6-tab Pond Detail, and `S06C` Add/Edit Pond. |
| `prototype/js/screens-operations.js` | `46,287` B | Screen renderers `S09`–`S17` covering daily feeding, feed inventory ledger, water testing, mortality, growth sampling, expenses, harvest & sales, payments, and analytics/reports. |
| `prototype/js/screens-team.js` | `27,945` B | Screen renderers `S18`–`S29` covering team management, invitations, roles/permissions, tasks, approvals, activity history, notifications, sync center, settings, backup/subscription, and help/account deletion. |
| `prototype/js/dashboard-roles.js` | `40,216` B | Role-specific Home Dashboard renderers (`renderOwnerHome`, `renderManagerHome`, `renderWorkerHome`, `renderAccountantHome`) integrated with 3D dioramas and live domain calculations. |
| `prototype/js/data.js` | `44,298` B | Demo dataset (`createInitialState()`), `SYNC_STATES` (`7`), `PERSONAS` (`4`), `SCREEN_CATALOG` (`31`), `FLOWS` (`6`), `EDGE_STATES` (`21`), and Bangla/BDT numeral helpers (`toBnDigits`, `formatNum`, `formatBDT`). |
| `prototype/js/design-system-pages.js` | `22,303` B | Figma-style Design System pages `00`–`16` (`DS_PAGES`, `renderDesignSystemPage`). |
| `prototype/js/components.js` | `17,561` B | Shared components: `t`, `fNum`, `fMoney`, `renderSyncPill`, `renderDashboardHeader`, `renderAquaticCanopyHeader`, `renderTieredAlert`, `renderTopBar`, `renderContextLockBar`, `renderBottomNavBackdrop`, `renderBottomNav`, `renderPermissionRestricted`, `renderChartCard`. |
| `prototype/js/domain.js` | `9,395` B | Pure business & domain logic (`convertArea`, `calcInitialBiomassKg`, `calcEstimatedSurvivingCount`, `calcEstimatedStandingBiomassKg`, `calcAdjustedBiomassGainKg`, `calcApparentFCR`, `calcInventoryBalance`, `calcFinancialSummary`, `getFarmScopedPonds`, `getPondFilterCounts`, `getVisiblePonds`, `getQuickRecordActions`). |
| `prototype/js/icons.js` | `7,854` B | `brandLogoSvg`, `34` stroke SVG icons (`PATHS`, including bespoke `quickRecord`), `icon()`, and `stateArtworkSvg()` (`6` custom multi-element illustrations). |

### C. Tokens & Tests
- `tokens/pukurbondhu.tokens.json` (`4,782` bytes) — W3C design token JSON (`v2.0.0`).
- `tokens/theme.ts` (`3,102` bytes) — React Native TypeScript `Colors`, `Spacing`, `Radii`, `Motion`, `Typography`, and `Elevation` exports.
- `tests/verify-pukurbondhu.mjs` (`10,777` bytes) — Automated Node.js test harness checking tokens, fonts, 3D assets, domain formulas, pond filters, role permissions/privacy, `124` screen renders, bottom nav signature, and design docs.
