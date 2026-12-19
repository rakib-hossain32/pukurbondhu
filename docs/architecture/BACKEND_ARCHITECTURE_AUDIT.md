# PukurBondhu — Backend Architecture Audit Report

**Audit Date:** 2026-12-18  
**Scope:** Full inspection of `backend/` (`prisma/`, `src/common/`, `src/database/`, `src/modules/`, `tests/`) prior to refactoring  
**Audit Standard:** Modular Monolith · Layered Architecture (Routes → Controllers → Services → Repositories + Validations + DTOs + Mappers) · Strict Farm Tenant Isolation & Financial Ledger Integrity

---

## 1. Current Architecture Summary

The existing `backend/` workspace implements a Node.js (`v26.14.0`), Express (`5.3.0`), TypeScript, Prisma (`7.10.1`), and PostgreSQL modular monolith inside `backend/src/` covering:
- **Mobile & Core Ecosystem Modules (`22` modules):** `auth`, `users`, `farms`, `farm-members`, `ponds`, `culture-cycles`, `species`, `stocking`, `feed`, `inventory`, `water-quality`, `fish-health`, `growth`, `expenses`, `harvest`, `sales`, `payments`, `tasks`, `reports`, `subscriptions`, `sync`, `notifications`.
- **Platform Admin Modules (`12` subdirectories):** `admin/auth`, `admin/dashboard`, `admin/users`, `admin/farms`, `admin/subscriptions`, `admin/content`, `admin/support`, `admin/monitoring`, `admin/configuration`, `admin/staff`, `admin/audit-logs` (`audit-logs.routes.ts` + `audit-writer.ts`), `admin/backup`.
- **Database Layer (`backend/prisma/`):** `schema.prisma` (`1,338` lines, `46` models), SQL migrations `0001_pukurbondhu_ecosystem` (`1,488` lines) and `0002_security_check_constraints_and_immutable_audit` (`63` lines), `seed.ts`, plus `src/database/migrator.ts`, `prisma-client.ts`, `seed-rbac.ts`.
- **Shared Cross-Cutting Infrastructure (`src/common/`):** `errors/app-error.ts`, `guards/*` (`5` guards), `logging/logger.ts`, `middleware/*` (`5` files), `security/crypto.ts`, `domain/calculations.ts`, `validation/*` (`params.ts`, `validate.ts`).

---

## 2. Critical Baseline & Architectural Violations Found

### A. Blocking Baseline Failure (Observed Test Run)
- **Migration SQL Column Casing Mismatch (`prisma/migrations/0002_.../migration.sql`):**  
  `prisma/schema.prisma` omits snake_case `@map(...)` annotations on columns, so `0001_pukurbondhu_ecosystem/migration.sql` generated quoted camelCase columns (`"areaValue"`, `"areaDecimal"`, `"fingerlingCount"`, `"initialBiomassKg"`, `"quantityKg"`, `"totalWeightKg"`, `"grossTotal"`, `"netTotal"`, `"receivedAmount"`, `"dueAmount"`, `"rolloutPercent"`, `"csatScore"`). However, `0002_security_check_constraints_and_immutable_audit/migration.sql` referenced snake_case names (`"area_value"`, `"fingerling_count"`, etc.), causing `npm test` (Vitest + PGlite PostgreSQL 16) to abort in `beforeAll` across all `4` test suites (`error: column "area_value" does not exist`).

### B. Severe Layer-Mixing Violation (`0` Controllers, `0` Services, `0` Repositories across Routes)
Every one of the `33` `*.routes.ts` files violates separation of concerns by placing **all 6 responsibilities inside a single `.routes.ts` file**:
- Inline Zod validation schemas
- HTTP parameter extraction & middleware binding
- Business rule validation & financial/stock arithmetic
- Direct `getPrisma()` queries and `prisma.$transaction(...)` blocks
- Audit logging calls
- Raw Prisma ORM model serialization directly inside `res.json(...)`

Largest monolithic route files inspected:
- `src/modules/admin/auth/admin-auth.routes.ts` (`530` lines)
- `src/modules/sync/sync.routes.ts` (`389` lines)
- `src/modules/admin/dashboard/dashboard.routes.ts` (`335` lines)
- `src/modules/auth/auth.routes.ts` (`327` lines)
- `src/modules/admin/users/users.routes.ts` (`273` lines)
- `src/modules/admin/support/support.routes.ts` (`269` lines)
- `src/modules/admin/staff/staff.routes.ts` (`257` lines)
- `src/modules/admin/content/content.routes.ts` (`255` lines)
- `src/modules/farms/farms.routes.ts` (`205` lines)
- `src/modules/inventory/inventory.routes.ts` (`205` lines)
- `src/modules/feed/feed.routes.ts` (`194` lines)
- `src/modules/ponds/ponds.routes.ts` (`191` lines)
- `src/modules/expenses/expenses.routes.ts` (`177` lines)

**Missing Standardized Layers:**
- `controllers/`: Missing in `34/34` modules
- `services/`: Missing in `34/34` modules
- `repositories/`: Missing in `34/34` modules
- `validations/`: Missing in `34/34` modules
- `dto/` & `mappers/`: Missing in `34/34` modules (`admin/audit-logs/` has only `audit-writer.ts`)

---

## 3. Security, Tenant-Isolation & Business-Invariant Bugs Found

1. **Cross-Farm Product Injection Bug (`src/modules/inventory/inventory.routes.ts`):**  
   `POST /api/v1/farms/:farmId/feed-purchases` creates a `FeedPurchase` and calls `tx.feedProduct.update({ where: { id: body.feedProductId } })` **without asserting `feedProduct.farmId === farmId`**. An authenticated owner/manager of Farm A who submits a `feedProductId` belonging to Farm B could increment stock and overwrite unit pricing on Farm B's feed product.
2. **Silent Inventory Balance Clamping (`inventory.routes.ts`, `feed.routes.ts`, `sync.routes.ts`):**  
   - `inventory.routes.ts` (`POST /inventory/adjust`) computes `Math.max(0, Number(product.remainingKg) + body.quantityDeltaKg)` — silently clamping negative stock balances to `0` while still appending the full negative `quantityDeltaKg` to `InventoryMovement`, corrupting ledger-to-balance reconciliation!
   - `feed.routes.ts` (`POST /feed-logs`) clamps `Math.max(0, remaining - body.quantity)` when `overrideReasonBn` is supplied instead of tracking negative/overdrawn adjustment accurately or rejecting unauthorized deficits.
   - `sync.routes.ts` (`FEED_LOG:CREATE`) omits `InventoryMovement` creation, skips the `remainingKg >= quantityKg` stock guard completely, and clamps `Math.max(0, Number(product.remainingKg) - quantityKg)`.
3. **Concurrent Write / Lost-Update Risk (`feed.routes.ts`, `inventory.routes.ts`, `payments.routes.ts`):**  
   Read-then-write updates on `FeedProduct.remainingKg` and `Sale.receivedAmount` / `Sale.dueAmount` do not enforce atomic conditional updates (`updateMany` with guard condition / row-level locking or optimistic `version` check in `where`), allowing concurrent updates to race on balance invariants.
4. **Notification IDOR Vulnerability (`src/modules/notifications/notifications.routes.ts`):**  
   `POST /api/v1/notifications/:notificationId/read` updates `prisma.notification.update({ where: { id } })` without scoping to `userId === req.mobileUser.id` or target ownership, allowing a logged-in user to mark another user's notification as read by UUID.
5. **Cross-Farm Foreign Reference Gaps (`stocking.routes.ts`, `tasks.routes.ts`, `farm-members.routes.ts`):**  
   - `POST /farms/:farmId/transfers` (`stocking.routes.ts`) does not verify that `fromPondId`, `toPondId`, `fromCycleId`, and `toCycleId` belong to `farmId` (or that `fromCycleId.pondId === fromPondId` and `toCycleId.pondId === toPondId`).
   - `POST /farms/:farmId/tasks` (`tasks.routes.ts`) accepts `pondId` and `assigneeMemberId` without confirming both belong to `farmId`.
   - `PATCH /farms/:farmId/members/:memberId/ponds` (`farm-members.routes.ts`) deletes `memberPondScope` for `memberId` without verifying `member.farmId === farmId`.
   - `water-logs`, `mortality-logs`, `growth-samples`, `expenses`, `stocking-events`, and `harvests` store `farmId`/`pondId` copied from `cycle`, which avoids cross-farm pollution on direct endpoints, but lack centralized service invariants reused by `/sync/push`.
6. **Duplicated Logic Between Direct Endpoints & `/sync/push` (`feed`, `expenses`, `ponds`):**  
   `sync.routes.ts` duplicates pond area normalization, feed log cost calculation/stock deduction, and expense voiding logic—and silently diverges (e.g., skipping `AuditEvent` and `InventoryMovement` during synced feed logs).
7. **Direct ORM Exposure (Lack of DTOs & Mappers):**  
   Endpoints return raw Prisma records directly (including Prisma `Decimal` serialization quirks and un-mapped internal keys like `farm.ownerUserId` or raw table fields), making response evolution brittle.
8. **Express Rate-Limit Warning & Legacy Import:**  
   `src/common/middleware/rate-limiter.ts` uses default import triggering Node deprecation warning (`WRN_ERL_DEPRECATED_DEFAULT_EXPORT`).
9. **Missing Module-Level Unit/Integration Tests:**  
   All tests live solely inside top-level `tests/01..04`; individual modules lack focused `__tests__/` service/unit coverage for concurrency guards, stock bounds, transfer validation, and mapper/DTO contracts.

---

## 4. Recommended Sequential Refactoring Plan

1. **Baseline Recovery:** Fix column names in `prisma/migrations/0002_.../migration.sql` matching exact Prisma columns (`"areaValue"`, `"fingerlingCount"`, etc.) and verify Vitest baseline passes cleanly.
2. **Shared Infrastructure Standard:** Add clean response/DTO base types (`BaseApiResponse`, decimal serialization helpers), fix `express-rate-limit` named export, formalize `farm-scope.guard.ts` without inline entity leaks where repository helpers are cleaner, and define transaction helpers.
3. **Mobile Modules Sequential Refactoring (22 Modules):** Refactor into `{module}.routes.ts` + `controllers/` + `services/` + `repositories/` + `validations/` + `dto/` + `mappers/` (+ `__tests__/` where non-trivial):
   - Core Auth & Account: `auth`, `users`, `species`
   - Farm & Pond Core: `farms`, `farm-members`, `ponds`, `culture-cycles`
   - Operations & Stock: `stocking`, `inventory`, `feed` (fixing D2 cross-farm product bug + D3 silent clamping + D4 atomic balance updates!), `water-quality`, `fish-health`, `growth`
   - Finance, Reports & Workflows: `expenses`, `harvest`, `sales`, `payments`, `reports`, `tasks`, `notifications`, `subscriptions`, `sync` (reusing shared module services!)
4. **Admin Modules Sequential Refactoring (`12` Modules):** Refactor `admin/audit-logs`, `admin/auth`, `admin/dashboard`, `admin/users`, `admin/farms`, `admin/subscriptions`, `admin/content`, `admin/support`, `admin/monitoring`, `admin/configuration`, `admin/staff`, `admin/backup` cleanly with thin routes, controllers, services, repositories, validations, DTOs, and privacy-enforcing mappers.
5. **Regression & Security Verification + Target Documentation (`docs/architecture/`):** Re-verify `tsc`, `eslint` (configure ESLint in `backend/` cleanly so lint runs automatically per Section 8!), Vitest unit + integration + regression tests, and generate all 10 architecture reports under `docs/architecture/`.

---

## 5. Post-Refactor Status (Updated 2026-12-18)

All five refactoring stages above have now been executed and verified:

- **Baseline:** `prisma/migrations/0002_security_check_constraints_and_immutable_audit/migration.sql` now matches the actual quoted Prisma column names; Vitest + PGlite runs cleanly.
- **Mobile / core modules (22):** All 22 modules now expose `*.routes.ts` (thin) + `controllers/` + `services/` + `repositories/` + `dto/`, with `validations/` and `mappers/` added where the module has request payloads or entity serialization. Every route file is under 1.5 KB and contains no Prisma, Zod schema or audit logic.
- **Admin modules (12):** All 12 admin modules (`auth`, `dashboard`, `users`, `farms`, `subscriptions`, `content`, `support`, `monitoring`, `configuration`, `staff`, `audit-logs`, `backup`) follow the same layering. The final six (`dashboard`, `support`, `content`, `monitoring`, `configuration`, `backup`) were refactored in Phase 12B without changing endpoint methods, paths or response shapes.
- **Security & invariant fixes:** Cross-farm product injection, silent inventory clamping, non-atomic balance updates, notification IDOR, cross-farm foreign references and duplicated sync logic from Section 3 are resolved and covered by tests.
- **Verification:** `npm run typecheck`, `npm run lint`, `npm run build`, `npm run prisma:validate` and `npm test` (14 files / 33 tests at Phase 12B; 16 files / 43 tests after AB-02) all pass.

---

## 6. AB-02 Platform Refactoring Status (Updated 2026-12-19)

AB-02 applied a second, architecture-focused pass without changing the modular-monolith style, API contracts, or database schema:

- **Bootstrap:** `src/app.ts` reduced to a thin composition root; middleware and route registration extracted to `src/bootstrap/middleware.ts` and `src/bootstrap/routes.ts`.
- **Request lifecycle:** request correlation moved before Helmet/CORS/JSON parsing; caller `x-request-id` values are sanitized; request metrics persist through a `RequestMetricsWriter` port (`database/repositories/request-metrics.repository.ts`).
- **Configuration:** production validation now covers PostgreSQL `DATABASE_URL`, distinct JWT secrets, MFA key, port bounds, IANA timezone, and CORS origin syntax; `loadEnv` is test-injectable.
- **Error handling:** malformed JSON, oversized bodies, and disallowed CORS origins map to explicit `400 INVALID_JSON`, `413 PAYLOAD_TOO_LARGE`, and `403 CORS_ORIGIN_DENIED` responses with request IDs.
- **Ownership & cycles:** guards moved into `auth`, `admin/auth`, `admin/support`, and `farms`; `common/guards/` removed; idempotency moved to `database/transactions/`; shared `BD_PHONE_REGEX` moved to `common/validation/patterns.ts`. The shared admin audit writer (`common/audit/admin-audit-writer.ts`) broke the `admin/audit-logs ↔ admin/auth` cycle, and `admin/dashboard` now reads recent activity via `AuditLogsService`.
- **Transactions:** `AdminAuthRepository.finalizePasswordLogin()` is now transactional.
- **Verification:** backend `typecheck`, `lint`, `prisma:validate`, `build`, and `npm test` (**16 files / 43 tests**) pass; mobile `tsc --noEmit` and **13/13** domain suites pass. No Prisma schema or migration files were changed.
- **Open security debt:** the AB-01 P0 tracked `backend/.env` and P1 authorization/MFA/RBAC findings remain open for AB-03; see `REMAINING_ARCHITECTURE_DEBT.md`.

See sibling reports: [AB-02_ARCHITECTURE_REFACTOR_REPORT.md](./AB-02_ARCHITECTURE_REFACTOR_REPORT.md), [TARGET_ARCHITECTURE.md](./TARGET_ARCHITECTURE.md), [MODULE_STRUCTURE_STANDARD.md](./MODULE_STRUCTURE_STANDARD.md), [MODULE_DEPENDENCY_MAP.md](./MODULE_DEPENDENCY_MAP.md), [API_COMPATIBILITY_REPORT.md](./API_COMPATIBILITY_REPORT.md), [REFACTORING_CHANGELOG.md](./REFACTORING_CHANGELOG.md), [DATABASE_INTEGRITY_REPORT.md](./DATABASE_INTEGRITY_REPORT.md), [SECURITY_ARCHITECTURE_REPORT.md](./SECURITY_ARCHITECTURE_REPORT.md), [TEST_AND_VERIFICATION_REPORT.md](./TEST_AND_VERIFICATION_REPORT.md), [REMAINING_ARCHITECTURE_DEBT.md](./REMAINING_ARCHITECTURE_DEBT.md).
