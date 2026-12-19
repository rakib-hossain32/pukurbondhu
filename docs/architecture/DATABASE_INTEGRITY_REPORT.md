# PukurBondhu Backend — Database Integrity Report

**Schema:** `backend/prisma/schema.prisma` · **Engine:** PostgreSQL · **ORM:** Prisma 7.10.1  
**Verified:** 2026-12-19 (AB-02 re-verification; original 2026-12-18) via `npm run prisma:validate` and Vitest + PGlite integration tests. AB-02 made no Prisma schema or migration changes.

> **AB-04 migration update (2026-12-19):** AB-04 added `0004_ab04_platform_rbac` (support-grant status, requester/approver/revoker columns, separation CHECK constraints, indexes, and legacy-grant invalidation). Concurrent work added `0005_ab05_analytics_indexes` and `0006_ab07_billing_domain`; `tests/01` now includes `0006` and the full backend suite passes 77/77. See `docs/implementation/admin-console/AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md`.

## 1. Schema Inventory

- **47 models**, **29 enums**, UUID primary keys, UTC timestamps, `NUMERIC(14,2)` money columns, explicit indexes on tenant/date/status paths.
- **2 forward-only SQL migrations:**
  - `0001_pukurbondhu_ecosystem` — complete ecosystem + admin schema (1,488 lines).
  - `0002_security_check_constraints_and_immutable_audit` — CHECK constraints + append-only audit triggers.
- **Seed:** `prisma/seed.ts` → `seedRbacAndCatalog()` seeds 15 admin permissions, 5 admin roles, role-permission mappings and 4 default species; optional super-admin creation requires `SEED_SUPER_ADMIN_EMAIL` + 12+ char `SEED_SUPER_ADMIN_PASSWORD`.

### Mobile / Tenant Models
`User`, `OtpChallenge`, `UserSession`, `Farm`, `FarmMember`, `MemberPondScope`, `Species`, `Pond`, `CultureCycle`, `StockingEvent`, `FishTransfer`, `FeedProduct`, `FeedPurchase`, `FeedLog`, `InventoryMovement`, `WaterQualityLog`, `MortalityLog`, `GrowthSample`, `Expense`, `Harvest`, `Sale`, `Payment`, `Task`, `Approval`, `Notification`, `AuditEvent`, `SyncOperation`, `IdempotencyRecord`, `Attachment`, `Subscription`.

### Admin-Specific Models (all genuinely required; no duplicate User/Farm/Subscription tables)
`AdminRole`, `AdminPermission`, `AdminRolePermission`, `AdminAccount`, `AdminMFA`, `AdminSession`, `AdminAuditLog`, `SupportTicket`, `SupportTicketMessage`, `SupportAccessGrant`, `Announcement`, `NotificationCampaign`, `FeatureFlag`, `AppConfiguration`, `AccountDeletionRequest`, `ApiRequestMetricLog`, `BackupRecord`.

## 2. Database-Level Constraints (Migration 0002)

| Table | Constraint(s) |
|---|---|
| `ponds` | `areaValue > 0`, `areaDecimal > 0` |
| `stocking_events` | `fingerlingCount > 0`, `initialBiomassKg > 0`, `totalCost >= 0` |
| `feed_purchases` | `quantityKg > 0`, `unitCost >= 0`, `totalCost >= 0` |
| `feed_logs` | `quantityKg > 0`, `costSnapshot >= 0` |
| `expenses` | `amount > 0` |
| `harvests` | `totalWeightKg > 0`, `fishCount > 0`, `grossTotal >= 0` |
| `sales` | `weightKg > 0`, `netTotal >= 0`, `receivedAmount >= 0`, `dueAmount >= 0` |
| `payments` | `amount > 0` |
| `feature_flags` | `rolloutPercent BETWEEN 0 AND 100` |
| `support_tickets` | `csatScore IS NULL OR csatScore BETWEEN 1 AND 5` |

## 3. Immutable Audit Ledger

Migration 0002 installs `pukurbondhu_prevent_audit_mutation()` and triggers `trg_admin_audit_logs_immutable` / `trg_audit_events_immutable` as `BEFORE UPDATE OR DELETE` on `admin_audit_logs` and `audit_events`:

- Any UPDATE/DELETE raises PostgreSQL exception `42501` (`append-only and cannot be modified or deleted`).
- The API error handler maps that message to HTTP `403 AUDIT_IMMUTABLE`.
- No application role can edit/delete audit history; ordinary admins have read-only API access (`GET /api/v1/admin/audit-logs`).

## 4. Transactional & Concurrency Invariants

| Invariant | Enforcement |
|---|---|
| Stock balance correctness | `updateMany({ where: { id, farmId, version: expectedVersion }, data: { ..., version: { increment: 1 } } })`; zero rows → `ConflictError` 409 |
| No negative stock | Service computes next balance; negative rejected with `InsufficientStockError` 422 (never clamped) |
| Feed ledger reconciliation | Every consumption/purchase/adjustment creates an `InventoryMovement` inside the same transaction |
| Cross-farm references | Purchases/adjustments resolve `FeedProduct` scoped by `farmId`; transfers validate pond/cycle membership in the same farm |
| Payment/sale totals | Payment insertion + sale `receivedAmount`/`dueAmount`/status update inside one transaction |
| Expense voiding | Soft-void + audit event inside one transaction; amount excluded from P&L while expense row stays immutable |
| Duplicate mobile mutations | `clientMutationId` unique + `IdempotencyRecord` |
| Sync conflicts | `baseVersion` optimistic check → `CONFLICT` result without overwriting newer server state |
| Farm isolation | All farm-scoped queries filter `farmId` validated by `modules/farms/guards/farm-scope.guard.ts` |

## 5. Verification Evidence

- `tests/01-database-and-immutability.test.ts`: verifies both migrations apply in order, CHECK constraint rejects `rolloutPercent=120`, and direct SQL UPDATE/DELETE on `admin_audit_logs` raises the append-only error.
- `tests/02-mobile-auth-rbac-and-sync.test.ts`: verifies financial math, feed double-count avoidance, stock guards, cross-farm isolation, sync conflict detection.
- Module unit tests (`feed`, `inventory`, `payments`, `ponds`, `stocking`, `tasks`, `farm-members`, `notifications`): verify atomic-guard behavior with mocked repositories.
- `npm run prisma:validate`: "The schema at prisma\\schema.prisma is valid".
- AB-02 verification: `npm test` passes **16 files / 43 tests** with the same schema and migrations.

## 6. Preservation Notes

- No table or column was dropped or renamed during the refactor.
- AB-02 added no Prisma schema or migration changes; only TypeScript application structure and transactions were adjusted (`AdminAuthRepository.finalizePasswordLogin` now runs in a single transaction).
- Migration 0001/0002 are already applied to the test database and remain valid forward migrations for fresh PostgreSQL instances (`prisma migrate deploy`).
