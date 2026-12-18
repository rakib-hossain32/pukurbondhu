# PukurBondhu — Documentation Inventory & Conflict Audit

**Primary Functional Source of Truth:** `docs/research/PukurBondhu_Product_Research_and_Development_Documentation_BN.docx` (also exported as `.pdf`, Version `1.0`, `17 Dec 2026`, `24` Chapters).  
**Visual Source of Truth Hierarchy:** Approved Rendered Prototype (`prototype/`) > Tokens & Assets (`tokens/`, `prototype/assets/`) > PRD (`.docx`) > Traceability Matrix > Verified Domain Logic (`prototype/js/domain.js`) > Automated Tests (`tests/verify-pukurbondhu.mjs`).

---

## 1. Document Completeness Verification

### A. Research & PRD (`docs/research/`)
| File | Status | Key Coverage |
|---|---|---|
| `PukurBondhu_Product_Research_and_Development_Documentation_BN.docx` | **PRESENT** (`99,815` B) | Complete `24`-chapter specification read in full: positioning, BD farmer & competitor research, 5 personas, scope (`P0/P1/P2`), functional PRD (§7–8), business formulas (§9), UX/screen blueprint (§10), RN+Expo/Node/Postgres stack (§11–13), offline/conflict policy (§14), BD PDPA 2026 & safety (§15), monetization/Play Billing (§16), QA/test cases (§18, §24.6), Play publishing checklist (§21), Prisma sample (§24.5). |
| `PukurBondhu_Product_Research_and_Development_Documentation_BN.pdf` | **PRESENT** (`1,305,050` B) | PDF companion copy of the research document. |

### B. Product Audit Documents (`docs/product-audit/`) — 12 Requested Files
All 12 requested audit reports exist and were inspected:
1. `COMPLETE_PROJECT_AUDIT.md` — Architecture & pre-remediation bug summary.
2. `REQUIREMENT_TRACEABILITY_MATRIX.md` — PRD §7–§14 traceability (`COMPLETE`, `PARTIALLY IMPLEMENTED`, `BROKEN`, `MISSING`, `BLOCKED BY MISSING DEPENDENCY`).
3. `MISSING_FIELDS_REPORT.md` — Screen-by-screen PRD field parity vs initial prototype (`S05`–`S29`).
4. `MISSING_FEATURES_REPORT.md` — Domain formulas, area conversions, localStorage persistence, and external infra blockers.
5. `ROLE_PERMISSION_MATRIX.md` — Owner, Manager, Worker, and Accountant permissions matrix.
6. `DATABASE_AND_API_GAP_ANALYSIS.md` — Prototype JS state vs PRD PostgreSQL + Prisma + Express API schema & `/sync/push|pull`.
7. `TYPOGRAPHY_AUDIT.md` — Local `.woff2` registration vs secondary-screen numeral localization checks.
8. `UI_UX_REDESIGN_REPORT.md` — Phases 5–8 visual and quick-record redesign summary.
9. `POND_LIST_BUG_ROOT_CAUSE.md` — Root cause & verified fix for `S06A` blank screen bug.
10. `TEST_RESULTS.md` — Legacy `13`-suite report (superseded by `15` suites in `tests/verify-pukurbondhu.mjs`).
11. `IMPLEMENTATION_CHANGELOG.md` — Log of prototype fixes implemented across `prototype/`.
12. `REMAINING_BLOCKERS.md` — External engineering & compliance blockers (`B01`–`B05`).

### C. Design System Documents (`design-system/` & `docs/design-system/`)
- Root specs (`docs/design-system/`): `MASTER.md`, `BUTTON_SYSTEM.md`, `COMPONENT_SYSTEM.md`, `TYPOGRAPHY_SYSTEM.md`, `NAVIGATION_SYSTEM.md`, `INTERACTION_GUIDELINES.md`, `ROLE_DASHBOARD_GUIDELINES.md`, `DEVELOPER_HANDOFF.md`.
- Design-system master copy: `design-system/pukurbondhu/MASTER.md` (`8,562` B).
- Iteration histories:
  - `docs/design-system/home-dashboard-redesign/` (`6` files: `aquatic-intelligence-direction.md`, `dashboard-ux-audit.md`, `design-decisions.md`, `role-dashboard-specification.md`, `typography-system.md`, `visual-review-report.md`).
  - `docs/design-system/signature-home-experience/` (`4` files: `README.md`, `role-experiences.md`, `3d-hero-experience.md`, `testing-and-review.md`).

---

## 2. Verified Cross-Document Conflicts (Reported Transparently)

Rather than silently picking a winner in ambiguous cases, the following verified conflicts between older specs and the **latest approved prototype** are documented for engineering clarity:

| Topic | Legacy / Superseded Document Claim | Current Approved Prototype (`prototype/`) Reality | Controlling Rule |
|---|---|---|---|
| **Bottom Nav Center Action & Cutout** | `design-system/pukurbondhu/MASTER.md` §4 specifies a `48dp` pill with `+` icon; `UI_UX_REDESIGN_REPORT.md` describes `.pb-quick-crest` (`54×40px`); `NAVIGATION_SYSTEM.md` describes a `3px #FAFBF9` halo on a solid `#FFFFFF` bar. | `components.js` + `styles.css` render a `50×50px` (`46×46px` at `360dp`) sculpted `.bnav-signature-squircle` (`17px` radius, `quickRecord` ripple-stylus SVG, **no border halo**) floating in a **curved negative-space SVG cutout** (`renderBottomNavBackdrop`) revealing `#FAFBF9`. | Approved Prototype (Tier 1) |
| **Screen Count Breakdown** | PRD §10.4 lists `20` logical IDs (`S01`–`S20`); `COMPLETE_PROJECT_AUDIT.md` mentions "30 screen frames". | `SCREEN_CATALOG` and `SCREEN_RENDERERS` implement **`31` distinct screens** (`S01`–`S05`, `S06A`, `S06B`, `S06C`, `S07`–`S29`). | Approved Prototype (`31` screens) + PRD functional scope |
| **Home Dashboard (`S04`) Hero & Visualization** | `ROLE_DASHBOARD_GUIDELINES.md` describes `.dash-hero-ledger`, `.dash-pulse-strip`, and `7`-day feed sparklines. | `dashboard-roles.js` renders **Aquatic Intelligence Canopies with 4 role-specific 3D WebP dioramas**, proportional cash/settlement allocation bars, concentric DO pond rings, and real feed reserve bars (no synthetic sparklines). | Approved Prototype + `signature-home-experience/*` |
| **Bottom Navigation Labels & Tabs** | `MASTER.md` / PRD §10.3 list fixed 5 tabs (`হোম`, `পুকুর`, `রেকর্ড`, `রিপোর্ট`, `প্রোফাইল`). | `components.js` adapts tabs 2, 3 & 4 by persona while keeping 5 slots: Worker sees `আমার পুকুর` / `দ্রুত কাজ` / `কাজ`; Manager sees `পুকুর` / `রেকর্ড` / `কাজ`; Accountant sees `খাতা` / `হিসাব` / `রিপোর্ট`. | Approved Prototype (`NAVIGATION_SYSTEM.md` §1 matches this) |
| **Automated Test Count** | `docs/product-audit/TEST_RESULTS.md` reports `13 / 13 Suites Passed`. | `tests/verify-pukurbondhu.mjs` currently contains **`15` passing test suites** (added negative-space nav + 3D WebP verification). | Verified Test Script (`15` suites) |
| **Status Bar / Gesture Bar Specs** | `tokens/pukurbondhu.tokens.json` specifies `statusBarHeight: 28` and `gestureBarInset: 20`. | `prototype/styles.css` uses `height: 30px` for `.android-statusbar` and `height: 18px` for `.android-gesturebar` (matching modern Android edge-to-edge SafeArea insets at runtime). | Use `react-native-safe-area-context` dynamically on real Android |
| **PRD §7.6 / §10.4 Team Persona Scope** | PRD Chapter 5 includes a 5th persona (*Fisheries Expert*: consent-based advisory viewer) not rendered as a switcher role in the prototype. | Prototype implements the **4 primary farm roles**: Owner, Manager, Worker, Accountant (matching UX Brief Scope). Consultation/expert reference exists as read-only workflow in `S11`/`S12`. | Confirm if 5th Fisheries Expert portal stays P1/Web or deferred |
