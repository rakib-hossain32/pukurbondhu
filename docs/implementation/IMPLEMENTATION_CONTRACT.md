# PukurBondhu (পুকুরবন্ধু) — Permanent Implementation Contract

**Status:** ACTIVE & BINDING FOR ALL FUTURE IMPLEMENTATION PHASES  
**Effective Date:** 2026-12-17  
**Baseline References:**  
- [PROJECT_INVENTORY.md](./PROJECT_INVENTORY.md)  
- [DOCUMENTATION_INVENTORY.md](./DOCUMENTATION_INVENTORY.md)  
- [APPROVED_SCREEN_INVENTORY.md](./APPROVED_SCREEN_INVENTORY.md)  
- [ASSET_INVENTORY.md](./ASSET_INVENTORY.md)  
- [NATIVE_APP_STATUS.md](./NATIVE_APP_STATUS.md)  
- [IMPLEMENTATION_READINESS.md](./IMPLEMENTATION_READINESS.md)

**Mandate:** This contract **MUST be consulted before every future PukurBondhu implementation task**. No screen, component, calculation, database schema, or navigation flow may violate these terms.

---

## 1. Authoritative Source-of-Truth Hierarchy

All engineering and UI decisions follow this strict precedence order:

1. **Approved Prototype UI & Rendered Screenshots (`prototype/`):** Single visual truth (`31` screens, `4` role experiences, floating negative-space curved navigation, bespoke `quickRecord` squircle button, `4` localized 3D `.webp` hero dioramas).
2. **Design Tokens & Bundled Assets (`tokens/theme.ts`, `tokens/pukurbondhu.tokens.json`, `prototype/assets/`):** Canonical colors, typography (`Noto Sans Bengali` + `Inter`), spacing, radii, motion timings, local `.woff2` fonts, `34` SVG icons, `6` `stateArtworkSvg` illustrations, and `4` role `.webp` artworks.
3. **Product Research & PRD (`docs/research/PukurBondhu_Product_Research_and_Development_Documentation_BN.docx`):** Canonical functional specifications, database entities (§12), API conventions (§13), offline/conflict policy (§14), security/PDPA 2026 compliance (§15), QA criteria (§18), and Play Store checklist (§21).
4. **Requirements Traceability & Audit Reports (`docs/product-audit/*.md` & `docs/implementation/*.md`):** Field-level completeness, role permission matrix, gap boundaries, and resolved conflict records.
5. **Verified Domain Logic (`prototype/js/domain.js`):** Pure mathematical calculations (`convertArea`, `calcInitialBiomassKg`, `calcEstimatedSurvivingCount`, `calcEstimatedStandingBiomassKg`, `calcAdjustedBiomassGainKg`, `calcApparentFCR`, `calcInventoryBalance`, `calcFinancialSummary`, `getFarmScopedPonds`, `getPondFilterCounts`, `getVisiblePonds`, `getQuickRecordActions`).
6. **Automated Behavioral Reference (`tests/verify-pukurbondhu.mjs`):** Baseline assertions covering tokens, formulas, privacy isolation, `124` screen-persona renders, bottom nav signature, and 3D assets.

---

## 2. Approved Design Is Locked

The visual design rendered by the approved PukurBondhu prototype is **FINAL**:

- **Zero Unapproved Redesigns:** Do **not** introduce new visual themes, layout experiments, alternative screen compositions, or template substitutions.
- **Locked Visual Primitives:** Do **not** alter established colors (`#0B6657`, `#174A3E`, `#E8F3EE`, `#FAFBF9`, `#F4F8F6`, `#D99C2B`, `#A33D36`), spacing rhythm, button shapes/variants (`.pb-btn-*`), border radii, stroke icons (`icons.js`), or `stateArtworkSvg` graphics without explicit user approval.
- **Locked Navigation & Quick Record Action:** Preserve the `5`-slot role-aware bottom navigation (`renderBottomNav`), the curved negative-space SVG cutout (`renderBottomNavBackdrop` revealing underlying app canvas cleanly without any background card under center), the unbordered sculpted center green squircle (`bnav-signature-squircle` + `quickRecord` icon), and role-filtered `getQuickRecordActions` bottom sheet.
- **Locked 3D Diorama Role Heroes:** Preserve all four role-specific 3D artworks (`owner-aquaculture.webp`, `manager-operations.webp`, `worker-feeding.webp`, `accountant-harvest.webp`), directional text scrim protection, and `onerror` fallback behavior across all responsive Android frames (`360×800`, `393×852`, `412×915`).
- **Locked Typography:** Use `Noto Sans Bengali` (`400–700`) exclusively for Bengali text/numerals and `Inter` (`400–700`) exclusively for English/Latin text, enforcing consistent Bangla-first localization (`fNum`/`fMoney` in Bangla mode), minimum `48dp` touch targets, `16sp` readable body scale, and zero emoji icons.

---

## 3. Functional Requirements Are Locked

- **Full PRD Field & Feature Fidelity:** Do **not** omit any documented field across farms, ponds, culture cycles, stocking/transfers, quick feeding, feed inventory purchases & adjustments, water quality (`unit`, `method`, `device`, expert provenance), health/mortality (`non-diagnostic`, no auto-prescription), growth sampling, expenses, partial/final harvests, sales, partial payments, tasks, approvals, notifications, sync, or account deletion.
- **Exact Business & Financial Logic:** Do **not** invent unsupported business rules or silently modify formulas in `domain.js` or PRD §9:
  - Always label calculated standing biomass, FCR (`INSUFFICIENT_DATA` guard when inputs are incomplete), and operating profit as **Estimated** (`আনুমানিক`).
  - Strictly prevent double-counting purchased feed stock (`isInventoryPurchase`) alongside consumed feed (`feedConsumedCost`) in Operating P&L.
  - Strictly separate **Booked Revenue** (`totalRevenue`), **Cash Received** (`cashReceived`), and **Outstanding Receivables** (`totalReceivable`).
  - Enforce immutable financial safety: never silently overwrite or hard-delete financial entries; record corrections/voids with actor, timestamp, and reason (`AuditEvent`).
- **Context Safety & Role Privacy:** Lock active `Farm · Pond · Culture Cycle` visibly inside operational/financial entry forms. Strictly isolate Worker accounts to assigned ponds and hide all revenue, profit, expense, and sales modules from unauthorized roles (client AND server/SQLite layer).
- **Offline-First Honesty:** Never claim `Synced` (`সিঙ্ক সম্পন্ন`) without server acknowledgement. Accurately distinguish all `7` synchronization states (`Offline`, `Saved locally`, `Waiting to sync`, `Syncing`, `Synced`, `Sync failed`, `Conflict needs review`).

---

## 4. Engineering Implementation Standards

Every implemented module, component, endpoint, and screen across future development **MUST** be:

1. **Properly Typed:** Strict TypeScript (`tsconfig.json`, no silent `any` bypassing domain/API models).
2. **Modular:** UI components cleanly separated from domain calculations, validation schemas, SQLite repositories, sync engine, and API clients.
3. **Reusable:** Centralized primitives for theme tokens, buttons, inputs, context lock bars, charts (with table toggles), alerts, and modals.
4. **Validated:** Explicit schema validation (e.g., Zod + React Hook Form) on client forms AND matching server-side validation (`> 0` quantities, unit compatibility, cycle/pond membership checks).
5. **Tested:** Automated unit tests for all pure domain formulas/conversions, permission isolation tests, offline/idempotency tests, and UI verification tests.
6. **Documented:** Clear trace from PRD § / Screen ID (`S01`–`S29`) and updated changelog entries.
7. **Role-Aware:** Declarative permission checks aligned with `ROLE_PERMISSION_MATRIX.md`.
8. **Offline-Aware:** Transactional SQLite writes paired with outbox queue (`clientMutationId`) and explicit failure/conflict surfacing where persistence or sync applies.

---

## 5. Change Control Protocol

Whenever a technical limitation, platform constraint (e.g., Android/Expo rendering parity for CSS `mix-blend-mode` or SVG masking), or conflicting specification arises against an approved visual reference or product requirement:

1. **Stop the Conflicting Change immediately** — do not improvise a visual redesign or drop a documented field.
2. **Document the Issue** clearly with exact file paths, screen IDs, and conflict citations.
3. **Explain the Technical Constraint** (why the literal web/doc behavior cannot translate directly or conflicts with another requirement).
4. **Propose the Smallest Compatible Adaptation** (e.g., pre-compositing transparent PNG cutouts or `@shopify/react-native-skia` scrims to achieve identical visual output without changing hero layout).
5. **Wait for Explicit User Approval** whenever product behavior, domain calculations, or approved visual design would materially change.

Routine bug fixes, runtime crash prevention, typo corrections, and non-destructive improvements preserving exact UI and documented behavior may proceed.

---

## 6. Source Control & Data Safety Rules

- **Preserve the Original Prototype:** Never delete, break, or overwrite `prototype/`, `tokens/`, `tests/`, or reference assets (`prototype/assets/fonts/*`, `prototype/assets/illustrations/dashboard/*`). Keep `prototype/` intact as the living visual truth harness while building native mobile (`mobile/` or Expo target directory) and backend codebases incrementally.
- **Zero Asset Loss:** Keep high-resolution/WebP assets, SVG definitions, and documentation archives intact.
- **Incremental Safe Changes:** Land work in small, verifiable, independently testable steps rather than monolithic unverified rewrites.
- **Zero Destructive Database Migrations:** Never drop tables, truncate production/user tables, or execute destructive SQLite/PostgreSQL schema migrations without a verified backup plan and **explicit user approval**.

---

## 7. Screen Completeness Gate (Definition of Done)

No screen (`S01`–`S29`, including `S06A`, `S06B`, `S06C`) may be marked **COMPLETE** until **ALL 8 gates** pass verification:

1. [ ] All PRD-documented and prototype-verified **fields** are present with accurate labels and units.
2. [ ] All documented **information & derived metrics** display accurately from real state/DB calculations (no hardcoded demo counts).
3. [ ] All **permitted interactive actions** (save, filter, search, edit, void, toggle, tab switch, sheet navigation, undo) function end-to-end.
4. [ ] **Role permissions & data privacy** are enforced across Owner, Manager, Worker, and Accountant (zero leak paths).
5. [ ] Client (and API where applicable) **input validation** catches invalid/empty/out-of-scope values cleanly with actionable Bengali guidance.
6. [ ] **Empty, Loading, Error, and Offline/Sync states** exist cleanly with custom SVG state artwork (zero blank screens or spinners stuck indefinitely).
7. [ ] **Side-by-side Visual Comparison** against the captured approved prototype references (`360×800`, `393×852`, `412×915`) confirms layout, typography, colors, icons, and 3D hero parity.
8. [ ] Automated **unit, integration, and UI tests pass** after the final edit.

---

## 8. Mandatory Phase Reporting Requirements

After every implementation phase, provide an explicit written record documenting:

1. **Files Changed:** Exact created, modified, and verified file paths.
2. **Features Implemented:** Concrete components, screens, schemas, or services built.
3. **Requirements Completed:** Mapped PRD §, Screen IDs (`S01`–`S29`), and Traceability IDs verified complete.
4. **Tests Executed:** Exact commands run after the final edit, pass/fail counts, scope, and Android viewports visually inspected (`360×800`, `393×852`, `412×915`).
5. **Visual Differences Found:** Any intentional platform adaptation or residual variance identified during visual comparison against the prototype baseline.
6. **Remaining Blockers:** External dependencies, backend API gaps, legal/expert sign-offs, or unverified flows still open.

**Strict Integrity Rule:** Never mark an unverified or untested screen/feature as complete, and never fabricate passing checks or visual inspection results.
