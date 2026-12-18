# PUKURBONDHU — BUSINESS LOGIC & OFFLINE SQLITE TEST RESULTS

**Scope:** Automated verification of the native TypeScript domain engine, Zod validation schemas, SQLite migrations & CRUD transactions (`node:sqlite` + `SqlExecutor`), role isolation guards, backup/restore, and offline sync queue (`mobile/tests/run-tests.mjs` & `mobile/tests/domain-and-offline.test.mjs`).

---

## 1. Executed Test Commands & Verified Outcomes

| Verification Step | Command Executed | Outcome |
|---|---|---|
| **TypeScript Static Type Check** | `mobile\node_modules\.bin\tsc.cmd --noEmit` (inside `mobile/`) | **PASS** — Exited `0` (0 errors across all `mobile/src/` TypeScript files) |
| **Native Domain, SQLite & Sync Suite** | `node tests/run-tests.mjs` (inside `mobile/`, Node v26.14.0 with `node:sqlite`) | **PASS** — `ALL 8 DOMAIN, SQLITE & OFFLINE SYNC TEST SUITES PASSED.` |
| **Metro Android Production Bundle** | `npx expo export --platform android --output-dir .expo-verify-domain` | **PASS** — Exited `0` (`2166` modules bundled into `_expo/static/js/android/entry-d24adfa7816d7f5497bdb601b675bb98.hbc`, `5.5 MB`; temporary output removed afterward) |
| **Approved Prototype Regression** | `node tests/verify-pukurbondhu.mjs` (root workspace) | **PASS** — Exited `0` (`ALL 15 AUTOMATED TEST SUITES PASSED (31 screens × 4 personas = 124 renders verified)`) |

---

## 2. Detailed Case Coverage (`mobile/tests/domain-and-offline.test.mjs`)

1. **Suite 1 — Land Area Unit Conversions:** Verified `convertArea` across `acre`, `decimal`, `hectare` (`247.105` decimals), regional configurable `bigha` (`33` & `52` decimals), and negative-value safety guard (`>= 0`).
2. **Suite 2 — Aquaculture Formulas & Insufficient-Data Guards:** Verified `calcInitialBiomassKg` (`g` & `kg` units), `calcEstimatedSurvivingCount`, `calcSurvivalRatePercent` (`ESTIMATED` vs `INSUFFICIENT_DATA` on zero entry count), `calcEstimatedStandingBiomassDetailed` (returns `INSUFFICIENT_DATA` when mean growth weight is absent), `calcAdjustedBiomassGainKg`, `calcApparentFCR` (returns `INSUFFICIENT_DATA` on zero feed or non-positive gain), and `evaluateWaterQualityFlag` (`normal` / `warning` / `critical`).
3. **Suite 3 — Partial Harvest Impact & Missing Growth Sample Guard:** Verified multi-batch stocking events (`2500` + `2000` fingerlings), mortality (`80`), partial harvest (`820` fish / `980 kg`) yielding `3600` surviving count while strictly refusing to fabricate standing biomass or FCR (`status: 'INSUFFICIENT_DATA'`) without a post-stocking `GrowthSample`.
4. **Suite 4 — Financial Anti-Double-Counting & Separation:** Verified `calcFinancialSummary` excludes `voided: true` expenses (`99,999`) AND `isInventoryPurchase: true` feed purchase cash outflows (`72,000`) from `totalOperatingExpenses`, summing `feedConsumedCost` (`6,800`) + non-purchase expenses (`16,000`) = `22,800` Operating Expenses alongside `88,000` Cash Paid, `185,000` Booked Revenue, `145,000` Cash Received, `40,000` Receivables, and `162,200` Estimated Operating Profit (`isEstimated: true`).
5. **Suite 5 — SQLite Schema Migration (`v1 -> v3`) & Indexes:** Simulated a pre-existing v1 SQLite database containing a saved `legacy-farm` row, executed `runSchemaMigrations` to version `3`, verified zero data loss (`legacy-farm` intact), and confirmed creation of all `>= 18` relational `idx_*` indexes.
6. **Suite 6 — Atomic Quick Feeding, Stock Guard & Transaction Rollback:** Verified `recordQuickFeeding` decrements `remaining_kg` (`180 -> 160`), records `costSnapshot` (`1,360`), rolls back invalid over-stock draws without an override reason (`InsufficientStockError`, keeping `remaining_kg = 160`), updates balance via `recordFeedPurchase` (`+200 -> 360`) and `adjustFeedInventory` (`-10 -> 350`), and reconciles `inventory_movements` cleanly.
7. **Suite 7 — Partial & Final Harvest, Installment Payments, Immutable Expense Void & Worker Privacy:** Verified partial harvest keeps cycle `ACTIVE` while final harvest (`closeCycleOnFinal: true`) sets `CLOSED`, verified `recordSalePayment` installment updates `dueAmount` (`50,000 -> 25,000`), verified `voidExpense` sets `voided = 1` with immutable `audit_events` row, and confirmed `worker` receives strictly `['pond-1', 'pond-3']` while `RolePermissionError` blocks `worker` from reading `expenses`, `sales`, `getFarmFinancialSummary`, or creating farms.
8. **Suite 8 — Sync Outbox Engine & Local Backup/Restore:** Verified duplicate `clientMutationId` idempotency, parent-child `dependsOnId` blocking, `resetStaleInFlightOperations` crash recovery, retry exponential backoff (`2s`), conflict flagging + `resolveSyncConflict` (`KEEP_LOCAL`), and full `exportLocalDatabaseBackup` / `restoreLocalDatabaseBackup` round-trip data fidelity.
