# PukurBondhu Backend — Module Dependency Map

**Verified from actual imports** on 2026-12-18. Dependency direction: `routes -> controllers -> services -> repositories -> Prisma`. Cross-module references from services/mappers are listed below.

## 1. Platform Layer (`src/app.ts` -> `/api/v1`)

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
| All admin write services (`auth`, `users`, `farms`, `subscriptions`, `content`, `support`, `configuration`, `staff`, `backup`) | `admin/audit-logs/audit-writer.ts` | Append-only admin audit trail |
| `admin/dashboard/services/dashboard.service.ts` | `admin/audit-logs/mappers/audit-logs.mapper.ts` | Reuse canonical audit DTO in `recent-activities` |
| `admin/guards/admin-permission.guard.ts` (common) | `admin/audit-logs/audit-writer.ts` | Records `PERMISSION_ESCALATION_ATTEMPT` on denial |
| `admin/farms/farms.routes.ts` -> `common/guards/admin-support-access.guard.ts` -> `admin/farms` support grant data | `supportAccessGrants` table | Time-limited, reason-gated farm inspection |

Global (every module): `common/*` guards/errors/validation/security/middleware, `config/env`, `database/prisma-client`, `generated/prisma/client`.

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
- Mobile endpoints scope every farm resource through `requireFarmAction` + `farm-scope.guard.ts` (owner/manager/worker/accountant pond scope + financial blackouts).
- Admin farm data access requires `admin.farms.read`; raw farm inspection additionally requires an unexpired `SupportAccessGrant` with matching admin/ticket and the `x-support-reason` header.
