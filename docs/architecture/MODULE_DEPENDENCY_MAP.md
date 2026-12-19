# PukurBondhu Backend — Module Dependency Map

**Verified from actual imports** on 2026-12-19 (AB-02). Dependency direction: `routes -> guards + validations + controllers -> services -> repositories -> Prisma`. Cross-module references from services, guards, and mappers are listed below.

## 1. Platform Layer (`src/bootstrap/routes.ts` -> `/api/v1`)

```text
/api/v1/health                       (inline)
/api/v1/auth                         modules/auth
/api/v1/account                      modules/auth (account router)
/api/v1/users                        modules/users
/api/v1/farms                        modules/farms
/api/v1/species                      modules/species
/api/v1/reports                      modules/reports
/api/v1/notifications                modules/notifications
/api/v1/sync                         modules/sync
/api/v1/admin/auth                   modules/admin/auth
/api/v1/admin/dashboard              modules/admin/dashboard
/api/v1/admin/users                  modules/admin/users
/api/v1/admin/farms                  modules/admin/farms
/api/v1/admin/subscriptions          modules/admin/subscriptions
/api/v1/admin/content                modules/admin/content
/api/v1/admin/support                modules/admin/support
/api/v1/admin/monitoring             modules/admin/monitoring
/api/v1/admin/configuration          modules/admin/configuration
/api/v1/admin/staff                  modules/admin/staff
/api/v1/admin/audit-logs             modules/admin/audit-logs
/api/v1/admin/backup                 modules/admin/backup
/api/v1 (resource-scoped routers)    farm-members, ponds, culture-cycles, stocking, feed,
                                     inventory, water-quality, fish-health, growth, expenses,
                                     harvest, sales, payments, tasks, subscriptions
```

## 2. Cross-Module Dependencies (Services & Mappers)

| Consumer | Depends on | Reason |
|---|---|---|
| `sync/services/sync.service.ts` | `ponds` (`pondsService`, `toPondDto`), `feed` (`feedService`), `expenses` (`expensesService`, `toExpenseDto`), `water-quality` (`waterQualityService`), `culture-cycles` (`toCultureCycleDto`), `sales` (`toSaleDto`) | Offline sync push reuses the exact direct-endpoint business rules and pulls DTO-mapped collections |
| `feed/mappers/feed.mapper.ts` | `inventory/mappers/inventory.mapper.ts` | Re-exports `toFeedProductDto` so feed views share the inventory product contract |
| `payments/mappers/payments.mapper.ts` | `sales/mappers/sales.mapper.ts` | Re-exports `toSaleDto` / `toPaymentDto` for payment responses |
| All admin write services (`auth`, `users`, `farms`, `subscriptions`, `content`, `support`, `configuration`, `staff`, `backup`) | `common/audit/admin-audit-writer.ts` | Append-only admin audit trail; shared writer avoids the former `admin/audit-logs ↔ admin/auth` cycle |
| `admin/dashboard/services/dashboard.service.ts` | `admin/audit-logs/services/audit-logs.service.ts` (`getRecentAuditLogs`) | Reuse canonical audit DTO in `recent-activities` without querying `adminAuditLog` directly |
| `admin/auth/guards/admin-permission.guard.ts` | `common/audit/admin-audit-writer.ts` | Records `PERMISSION_ESCALATION_ATTEMPT` on denial |
| `admin/farms/farms.routes.ts` -> `admin/support/guards/admin-support-access.guard.ts` -> `admin/support/repositories/support.repository.ts` | `supportAccessGrants` table | Time-limited, reason-gated farm inspection |
| `auth/guards/mobile-auth.guard.ts` | `auth/repositories/auth.repository.ts` (`findSessionForAuth`) | Session/user validation for mobile tokens |
| `admin/auth/guards/admin-auth.guard.ts` | `admin/auth/repositories/admin-auth.repository.ts` (`findSessionWithAdminAndMfa`) | Session/admin/MFA validation for admin tokens |
| `farms/guards/farm-scope.guard.ts` | `farms/repositories/farm-scope.repository.ts` | Farm membership, pond scope, and financial action authorization |
| `farms`, `expenses`, `feed` services | `database/transactions/idempotency.ts` | Transaction-scoped `Idempotency-Key` replay/conflict handling |

Global (every module): `common/*` errors/validation/security/middleware/audit, `config/env`, `database/prisma-client`, `generated/prisma/client`. Module-owned guards/repositories use their own module's data access; `common/*` never imports the Prisma client directly.

## 3. Module Groups

**Identity & tenancy:** `auth`, `users`, `farms`, `farm-members`
**Pond lifecycle:** `ponds`, `culture-cycles`, `species`, `stocking`
**Operations & stock:** `feed`, `inventory`, `water-quality`, `fish-health`, `growth`
**Finance & reporting:** `expenses`, `harvest`, `sales`, `payments`, `reports`, `subscriptions`
**Workflow & platform:** `tasks`, `notifications`, `sync`
**Admin console (isolated auth & permissions):** `admin/auth`, `admin/dashboard`, `admin/users`, `admin/farms`, `admin/subscriptions`, `admin/content`, `admin/support`, `admin/monitoring`, `admin/configuration`, `admin/staff`, `admin/audit-logs`, `admin/backup`

## 4. Isolation Rules Confirmed

- Admin tokens (`audience: pukurbondhu-admin`, `ADMIN_JWT_SECRET`) are rejected on mobile endpoints and vice versa (test `03`).
- Admin routes never mount mobile guards; mobile routes never accept admin tokens.
- Mobile endpoints scope every farm resource through `requireFarmAction` + `modules/farms/guards/farm-scope.guard.ts` (owner/manager/worker/accountant pond scope + financial blackouts).
- Admin farm data access requires `platform.farms.read`; raw farm inspection additionally requires `platform.support.inspect`, recent step-up, `x-support-reason`, and an independently approved, unexpired, unrevoked, ticket-bound `SupportAccessGrant` matching the admin and farm.
- Module dependencies are acyclic, and no admin module imports a mobile/farm module (or vice versa); both rules are enforced by `tests/06-architecture-boundaries.test.ts`.

## 5. Cross-Module Edge List (Verified 2026-12-19)

```text
admin/audit-logs -> admin/auth
admin/backup -> admin/auth
admin/configuration -> admin/auth
admin/content -> admin/auth
admin/dashboard -> admin/audit-logs, admin/auth
admin/farms -> admin/auth, admin/support
admin/monitoring -> admin/auth
admin/staff -> admin/auth
admin/subscriptions -> admin/auth
admin/support -> admin/auth
admin/users -> admin/auth
culture-cycles -> auth, farms
expenses -> auth, farms
farm-members -> auth, farms
farms -> auth
feed -> auth, farms, inventory
fish-health -> auth, farms
growth -> auth, farms
harvest -> auth, farms
inventory -> auth, farms
notifications -> auth
payments -> auth, farms, sales
ponds -> auth, farms
reports -> auth, farms
sales -> auth, farms
stocking -> auth, farms
subscriptions -> auth, farms
sync -> auth, culture-cycles, expenses, farms, feed, ponds, sales, water-quality
tasks -> auth, farms
users -> auth
water-quality -> auth, farms
```

`admin/auth` is now a leaf module: it depends on `common/audit/admin-audit-writer.ts` and its own repository, not on `admin/audit-logs`. The compatibility shim at `modules/admin/audit-logs/audit-writer.ts` re-exports the shared writer for any existing internal import.
