# PukurBondhu — Modular Feature Module Map

Every business capability specified in the architecture brief is encapsulated as a clean, typed module under `mobile/src/features/<domain>/`. Each feature folder owns:
- `screens/` — Screen body components mounted cleanly by thin `src/app/` routes.
- `components/` — Feature-local UI sub-components (never duplicated in global components unless shared across 2+ features).
- `schemas.ts` — Zod validation schemas enforcing BN error copy and numeric boundaries.
- `hooks.ts` — TanStack Query hooks wrapping local SQLite repository transactions.

---

## Domain Module Directory & Contract Ownership

| Feature Module (`mobile/src/features/`) | Linked Screens | Core Entities Owned | Pure Domain Logic Used (`src/domain/`) | Key Permissions & Offline Guarantees |
|---|---|---|---|---|
| **1. `auth/`** | `S01`, `S02`, `S03` | `User`, local UUID profile | Validation schema for BD `01XXXXXXXXX` mobile | Allows Local Mode before signup; safe data-claim upgrade on OTP sign-in. |
| **2. `dashboard/`** | `S04` (Home) | Cross-domain aggregate queries | `calcFinancialSummary`, `getFarmScopedPonds` | 4 distinct screens (`OwnerHome`, `ManagerHome`, `WorkerHome`, `AccountantHome`) + 3D dioramas; zero Worker finance leak. |
| **3. `farms/`** | `S05`, Context Switcher | `Farm` | Active farm selector persistence | Farm Create/Edit (`ACTIVE`/`ARCHIVED`); Owner-only mutation. |
| **4. `ponds/`** | `S06A`, `S06B`, `S06C` | `Pond` | `getFarmScopedPonds`, `getPondFilterCounts`, `getVisiblePonds`, `convertArea` | Archive without history deletion; dynamic counters from SQLite source; Worker assigned scope. |
| **5. `cycles/`** | `S07` (+ `S06B` History tab) | `CultureCycle` | Active/closed cycle overlap check | Enforces close/reopen rules + `AuditEvent` logging when closed cycle edited. |
| **6. `stocking/`** | `S08` | `StockingEvent`, `StockTransfer` | `calcInitialBiomassKg`, `calcEstimatedSurvivingCount` | Multiple stocking batches per cycle; source/destination link on live transfers. |
| **7. `feeding/`** | `S09` | `FeedLog` | Inventory deduction & cost snapshot | **20-sec Quick Log**: locked `Farm/Pond/Cycle`, Repeat Last Feed, instant SQLite tx + `4.2s` Undo reversal. |
| **8. `inventory/`** | `S10` + Modals | `FeedProduct`, `FeedPurchase`, `InventoryMovement` | `calcInventoryBalance`, weighted avg cost | Append-only movements; opening + purchase vs consumption separation; mandatory adjustment reason. |
| **9. `water-quality/`** | `S11` | `WaterQualityLog` | Versioned reference thresholds | Records device, method, unit (`mg/L`, `°C`, `pH`); **explicit non-diagnostic disclaimer**; chart + table toggle. |
| **10. `fish-health/`** | `S12` *(part)* | Biosecurity checklist & consultation note | Expert review provenance metadata | Observation symptoms only — **zero automated disease diagnosis or drug/antibiotic dosing**. |
| **11. `mortality/`** | `S12` | `MortalityLog` | `calcEstimatedSurvivingCount` impact | Count > 0 validation, high-count confirmation prompt, optional est. weight & photo. |
| **12. `growth/`** | `S13` | `GrowthSample` | `calcEstimatedStandingBiomassKg`, `calcAdjustedBiomassGainKg`, `calcApparentFCR` | Tags biomass/FCR strictly as **Estimated (`আনুমানিক`)**; `INSUFFICIENT_DATA` guard when inputs missing. |
| **13. `expenses/`** | `S14` | `Expense`, `AuditEvent` | Non-double-count `isInventoryPurchase` flag | Audit-safe **Void with reason** flow (`voided = 1` + `AuditEvent`), hidden from Worker. |
| **14. `harvest/`** | `S15` *(harvest flow)* | `Harvest` | Remaining biomass guard on partial/final | Supports multiple partial harvests; final harvest triggers cycle summary/close confirmation. |
| **15. `sales/`** | `S15` *(sale ledger)* | `Sale` | `netTotal = gross - deductions` | Links harvest lot to buyer & unit price; distinguishes earned revenue immediately. |
| **16. `payments/`** | `S16` | `Payment` | `due = netTotal - SUM(payments)` | Supports multiple partial payments (`নগদ`, `ব্যাংক`, `বিকাশ`) and buyer receivable aging. |
| **17. `reports/`** | `S17` | Read-only SQL aggregates | `calcFinancialSummary`, `calcApparentFCR` | Period filters (`today`/`7d`/`monthly`/`custom`/`cycle`), plain-text insights, SVG chart + Table toggle, CSV/PDF preview. |
| **18. `team/`** | `S18`, `S19`, `S20`, `S22` | `FarmMember`, `MemberPondScope`, `Approval` | RBAC capability matrix | Owner invites, role scoping (`S20`), pending purchase/repair approvals (`S22`). |
| **19. `tasks/`** | `S21` (+ Manager/Worker `S04`) | `Task` | Completion % readiness | Worker task completion & status sync; Manager task assignment by pond. |
| **20. `notifications/`** | `S24` | `Notification` | Local rule evaluation (low stock, overdue tasks, DO alerts) | Expo Notifications local reminders + cloud FCM ready; deep links cleanly to target screen. |
| **21. `sync/`** | `S25` + Global Pill | `SyncOperation`, `SyncCursor` | State machine (`7` states) | Manual sync retry, inspection of pending queue, conflict resolution UI, Reset Demo (dev/demo mode). |
| **22. `profile/`** | `S26`, `S27`, `S29` | Preferences & Account Deletion | Area unit pref (`bighaDecimal = 33`), `bn/en` | In-app data export & two-step Account Deletion request workflow. |
| **23. `subscriptions/`** | `S28` | `Subscription` | Free/Pro/Team entitlement rules | Transparent tier comparison (`Free` 1 farm / 2 ponds, `Pro`, `Team`); Google Play Billing hook point (Stage 3). |
