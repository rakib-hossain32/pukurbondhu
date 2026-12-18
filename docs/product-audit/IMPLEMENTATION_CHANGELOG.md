# Implementation Changelog

## Files Added
- `prototype/js/domain.js` — Pure aquaculture & financial calculation functions (`convertArea`, `calcInitialBiomassKg`, `calcEstimatedSurvivingCount`, `calcAdjustedBiomassGainKg`, `calcApparentFCR`, `calcInventoryBalance`, `calcFinancialSummary`, `getFarmScopedPonds`, `getPondFilterCounts`, `getVisiblePonds`, `getQuickRecordActions`).
- `prototype/js/dashboard-roles.js` — Four distinct role-based home dashboards (`renderOwnerHome`, `renderManagerHome`, `renderWorkerHome`, `renderAccountantHome`).
- `prototype/assets/fonts/` + `prototype/assets/fonts.css` — Local bundled `@fontsource/noto-sans-bengali` and `@fontsource/inter` (`400`, `500`, `600`, `700`).
- `tests/verify-pukurbondhu.mjs` — Automated 13-suite test runner.
- `docs/product-audit/*` & `docs/design-system/home-dashboard-redesign/*` — Complete audit, traceability, typography, and design documentation.

## Files Modified
- `prototype/js/data.js` — Added `farm-2` ponds (`pond-5`, `pond-6`), full farm/pond/cycle/stocking/transfer/inventory-movement/audit fields, `toBnDigits`/`formatNum`/`formatBDT` helpers, `cycleFeedTotalKg`, and `S06C` catalog entry.
- `prototype/js/icons.js` — Added `quickRecord`, `archive`, and `exportDoc` SVG icons.
- `prototype/js/components.js` — Role-aware bottom navigation (`renderBottomNav`) with bespoke Quick Record capsule, `renderDashboardHeader`, `renderTieredAlert`, and `fNum`/`fMoney` helpers.
- `prototype/js/screens-foundation.js` — Fixed `S06A` Pond List (dynamic derived counts, search, filters, contextual empty states, Worker pond scope), added `S06C` Add/Edit Pond with area unit conversions, upgraded `S06B` to 6 scrollable tabs + cycle history + archive, upgraded `S05`, `S07`, and `S08`.
- `prototype/js/screens-operations.js` — Completed PRD fields & live save bindings across `S09`–`S17` (including Repeat Last Feed, Feed Purchase & Audited Stock Adjustment modals, FCR display, Audit-Safe Expense Void, Harvest Sale, and CSV/PDF export summary).
- `prototype/js/screens-team.js` — Added `Reset Demo Data` button on `S25` and fixed wrapped chip-row margins.
- `prototype/js/app.js` — Added `localStorage` persistence, URL query state support, live `#pond-search-input` & `#feed-product-select` handlers, role-contextual `openRecordSheet()`, and mutating handlers for every screen.
- `prototype/styles.css` & `prototype/index.html` — Centralized typography inheritance, sculpted Quick Record capsule styling, full-bleed scrollable `.chip-row`, and hidden native scrollbars inside Android viewport.
- `design-system/pukurbondhu/MASTER.md` & `tokens/theme.ts` — Updated font stack documentation.
