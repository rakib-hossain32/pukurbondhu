# PukurBondhu Backend — Refactoring Changelog

**Date:** 2026-12-18 · **Scope:** architectural refactor + Phase 12B admin backend completion. No new business features were introduced.

## Stage 1 — Baseline Recovery & Test Harness
- Fixed migration `0002_security_check_constraints_and_immutable_audit` column casing to match Prisma's quoted camelCase columns; Vitest + PGlite (PostgreSQL 16) harness became reliable across all suites.
- Verified DB-level CHECK constraints and immutable audit triggers (`admin_audit_logs`, `audit_events`).

## Stage 2 — Shared Infrastructure & Linting
- Added shared response/pagination helpers (`common/dto/api-response.ts`), standardized validation middleware (`validateBody` / `validateQuery` / `validateParams`), UUID param guard, error handler, and `express-rate-limit` named import.
- Added ESLint flat config; `npm run lint` passes with zero errors.
- Added `maskPhoneNumber` overload for non-null string inputs (typed fix, no runtime change).

## Stage 3 — Core Mobile & Farm Modules
Refactored to routes/controllers/services/repositories/validations/dto/mappers:
`auth`, `users`, `farms`, `farm-members`, `ponds`, `culture-cycles`, `species`.

## Stage 4 — Aquaculture Operations Modules
Refactored: `stocking`, `feed`, `inventory`, `water-quality`, `fish-health`, `growth`.
Security/invariant fixes completed and unit-tested:
- Cross-farm feed product reference check in feed purchases.
- Atomic optimistic-version stock updates (`updateMany` + `expectedVersion`).
- Inventory adjustments reject negative balances instead of silently clamping to 0.
- Feed consumption stock guard + ledger movement creation in both direct and sync paths.

## Stage 5 — Financial, Reporting, Workflow & Sync Modules
Refactored: `expenses`, `harvest`, `sales`, `payments`, `reports`, `tasks`, `subscriptions`, `notifications`, `sync`.
- Idempotency + expense void immutability + atomic payment allocation.
- Notification mark-read ownership check (IDOR fix).
- Sync service reuses the public services/mappers of ponds/feed/expenses/water-quality rather than duplicating queries.

## Stage 6 — Admin Console Backend Modules (Completed in this session)
Refactored the final six monolithic route files into the standard layering:

| Module | New files | Preserved contract |
|---|---|---|
| `admin/dashboard` | `validations/dashboard.validation.ts`, `dto/dashboard.dto.ts`, `mappers/dashboard.mapper.ts`, `repositories/dashboard.repository.ts`, `services/dashboard.service.ts`, `controllers/dashboard.controller.ts`, thin `dashboard.routes.ts` | 6 endpoints: overview, user-analytics, farm-analytics, subscription-analytics, system-health, recent-activities; lenient date-window & limit parsing unchanged |
| `admin/support` | validation/dto/mapper/repository/service/controller + thin routes | ticket list/create/detail/update/reply; masked phones; added pagination fields (`total/page/pageSize`) & status enum validation; new `SUPPORT_TICKET_REPLIED` audit action |
| `admin/content` | validation/dto/mapper/repository/service/controller + thin routes | species upsert/list, announcements list/create, campaigns list/create/dispatch with existing FCM `NOT_CONFIGURED` honesty |
| `admin/configuration` | validation/dto/mapper/repository/service/controller + thin routes | flags & settings GET/PUT with before/after audit records |
| `admin/monitoring` | validation/dto/repository/service/controller + thin routes | overview with unchanged `hours` clamping, measured DB/API/sync/storage metrics, honest `NOT_CONFIGURED` external providers |
| `admin/backup` | dto/mapper/repository/service/controller + thin routes | status/history/trigger, `BigInt`→number conversion, 201 vs 200 trigger semantics, honest `NOT_CONFIGURED` |

All 12 admin modules now match the layered standard. Every route file in the backend is <= 1.5 KB and free of Prisma/Zod/audit logic.

## Stage 7 — Tests Added
- `tests/05-admin-management-api-contracts.test.ts` (4 tests): dashboard date-range/timezone aggregation & fallbacks, content validation/audit, support lifecycle/pagination/masking/reply audit, configuration/backup/monitoring contracts.
- `tests/06-architecture-boundaries.test.ts` (5 tests): static enforcement of layer boundaries for all 34 modules.
- Test totals grew from 12 files / 24 tests to **14 files / 33 tests** — all passing.

## Stage 8 — Verification & Documentation
- Backend: `typecheck`, `lint`, `build`, `prisma:validate`, `test` — all pass.
- Mobile: `tsc --noEmit` pass; 13/13 domain & offline test suites pass.
- Admin: `tsc --noEmit`, `lint`, `next build` (16 static pages) pass.
- Prototype: `node tests/verify-pukurbondhu.mjs` 15/15 suites pass.
- Published 10 architecture documents and 7 Phase 12B admin-console documents.

## Files Changed (source)
- `src/modules/admin/{backup,configuration,content,dashboard,monitoring,support}/**` — layered split (new `controllers/`, `services/`, `repositories/`, `validations/`, `dto/`, `mappers/`).
- `src/common/middleware/redact-sensitive.ts` — overload.
- `tests/05-admin-management-api-contracts.test.ts`, `tests/06-architecture-boundaries.test.ts` — new tests.

Existing mobile/Admin frontend/prototype/token files were not modified.
