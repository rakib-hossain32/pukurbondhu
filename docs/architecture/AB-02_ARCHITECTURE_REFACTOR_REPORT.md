# PukurBondhu Backend — AB-02 Production-Grade Architecture Refactoring Report

**Phase:** AB-02 · **Status:** Implemented & Verified · **Date:** 2026-12-19  
**Scope:** `backend/` (Node.js, Express 5, TypeScript, Prisma 7, PostgreSQL)  
**Boundary:** AB-02 stops here. No AB-03 or AB-04 work was started.

## 1. Executive Outcome

AB-02 tightened the existing PukurBondhu backend into a stricter **Modular Monolith** without changing the architecture style, the mobile API surface, the route inventory, or the database schema:

- Application bootstrap is split into `src/bootstrap/middleware.ts` and `src/bootstrap/routes.ts`; `src/app.ts` is now a thin composition root.
- Request correlation runs first and sanitizes caller-supplied `x-request-id` values. Structured HTTP logs and request metrics are written through a small `RequestMetricsWriter` port backed by `PrismaRequestMetricsRepository`.
- Environment configuration is centralized in `src/config/env.ts`, with production validation for PostgreSQL `DATABASE_URL`, distinct JWT secrets, MFA encryption key, port range, IANA timezone, and CORS origin syntax.
- Guards moved into their owning modules (`auth`, `admin/auth`, `admin/support`, `farms`); the cross-domain `common/guards` directory was removed.
- Shared idempotency moved to `src/database/transactions/idempotency.ts`; the shared BD phone pattern moved to `src/common/validation/patterns.ts`.
- Error handling maps malformed JSON to `400 INVALID_JSON`, oversized bodies to `413 PAYLOAD_TOO_LARGE`, and disallowed CORS origins to `403 CORS_ORIGIN_DENIED`, always with a request ID.
- The `admin/audit-logs ↔ admin/auth` module cycle was broken by extracting `common/audit/admin-audit-writer.ts` and `database/repositories/admin-audit.repository.ts`. Dashboard recent activities now call `AuditLogsService.getRecentAuditLogs()` instead of querying the audit table directly.
- Admin password-login finalization now updates the session and admin account atomically in one transaction.
- Architecture guardrails expanded: `tests/06-architecture-boundaries.test.ts` (8 tests) and new `tests/08-ab02-platform-architecture.test.ts` (5 tests).

No microservices, no new endpoints, no Prisma schema or migration changes, no destructive database operations, and no oversized universal services or repositories were introduced.

## 2. Architecture Diagrams

### 2.1 Modular Monolith Overview

```text
┌────────────────────────────── Clients ──────────────────────────────┐
│  Mobile app (future transport)      Platform Admin Console (future) │
└───────────────┬──────────────────────────────┬──────────────────────┘
                │ /api/v1/*                    │ /api/v1/admin/*
                │ mobile JWT                   │ admin JWT + MFA
                ▼                              ▼
┌──────────────────────────────────────────────────────────────────────┐
│                    Express 5 App (src/app.ts)                        │
│  bootstrap/middleware.ts                                             │
│    request-context -> helmet -> CORS -> json(1mb)                    │
│    health -> /api/v1 rate limiter -> terminal 404 + error handler    │
│  bootstrap/routes.ts                                                 │
│    registerMobileRoutes -> registerAdminRoutes                       │
│    -> registerResourceScopedMobileRoutes                             │
└───────────────┬──────────────────────────────┬──────────────────────┘
                │                              │
      ┌─────────▼───────────┐        ┌─────────▼───────────────┐
      │ Mobile / Farm domain│        │ Platform Admin domain   │
      │ 22 feature modules  │        │ 12 feature modules      │
      │ auth, users, farms, │        │ admin/auth, dashboard,  │
      │ ponds, feed, ...    │        │ users, farms, support...│
      └─────────┬───────────┘        └─────────┬───────────────┘
                │                              │
                └───────────────┬──────────────┘
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│ Shared infrastructure                                                │
│  config/env · common/audit · common/middleware · common/security     │
│  common/validation · common/errors · common/dto · common/domain      │
│  database/prisma-client · database/repositories (adapters)           │
│  database/transactions (idempotency) · database/seed-rbac            │
└──────────────────────────────────┬───────────────────────────────────┘
                                   ▼
                            PostgreSQL (Prisma 7)
```

### 2.2 Request Lifecycle & Middleware Order

```text
Incoming HTTP request
 1. requestContextMiddleware      sanitize/generate requestId, set x-request-id, start timer
 2. helmet                        security headers
 3. CORS allowlist                unknown origin -> 403 CORS_ORIGIN_DENIED
 4. express.json({ limit: 1mb })  malformed -> 400 INVALID_JSON; >1mb -> 413 PAYLOAD_TOO_LARGE
 5. GET /api/v1/health            inline liveness (requestId + timezone)
 6. apiGeneralRateLimiter         /api/v1 rate limit (429 RATE_LIMITED)
 7. registerMobileRoutes          mobile JWT + farm-scope authorization
 8. registerAdminRoutes           admin JWT + MFA + admin permission checks
 9. registerResourceScoped...     /farms/:farmId/..., /ponds/:pondId/..., etc.
10. terminal 404                  ROUTE_NOT_FOUND + requestId
11. errorHandlerMiddleware        AppError / parser / Zod / Prisma / fallback 500

On response "finish":
   structured http_request log + ApiRequestMetricLog persistence via RequestMetricsWriter
```

Correlation runs before Helmet, CORS, and the JSON parser so early rejections still carry a `requestId`.

### 2.3 Module Dependency Direction

```text
bootstrap/*            -> module routes
module routes          -> guards + validations + controllers
controllers            -> services
services               -> repositories + mappers + DTOs
                       -> allowed peer module services/mappers (one-way)
                       -> common/audit/admin-audit-writer
guards                 -> own module repository + common/audit writer
repositories           -> database/prisma-client
common/*               -> database/repositories adapters only (never prisma-client)
database/*             -> generated Prisma client / PostgreSQL
```

### 2.4 Platform Admin vs Mobile Domain Isolation

```text
Mobile / Farm domain                      Platform Admin domain
────────────────────                      ─────────────────────
JWT audience: pukurbondhu-mobile          JWT audience: pukurbondhu-admin
Secret: MOBILE_JWT_SECRET                 Secret: ADMIN_JWT_SECRET
Guard: modules/auth/guards/               Guards: modules/admin/auth/guards/
Scope: farm membership + pond scope       Scope: admin role permissions + MFA
Routes: /api/v1/*                         Routes: /api/v1/admin/*

No mobile module imports an admin module and no admin module imports a mobile module.
Enforced by tests/06-architecture-boundaries.test.ts.
```

## 3. Before / After Module Structure

### Before AB-02

```text
backend/src/
  app.ts                                  # all middleware, health, rate limit, 34 route mounts
  config/env.ts                           # partial env validation; no port/tz/CORS validation
  common/
    guards/                               # mobile + admin + farm guards mixed together
      mobile-auth.guard.ts
      admin-auth.guard.ts
      admin-permission.guard.ts
      admin-support-access.guard.ts
      farm-scope.guard.ts
      farm-scope.repository.ts
    middleware/
      idempotency.ts                      # transaction helper under generic middleware
      request-context.ts                  # unsanitized request ID, direct Prisma metric write
      error-handler.ts                    # parser errors fell through to 500
  modules/
    admin/audit-logs/audit-writer.ts      # shared by admin/auth, creating a module cycle
    admin/dashboard/repositories/         # queried adminAuditLog directly
    farm-members/validations/             # imported BD phone regex from auth module
    ...34 modules (routes/controllers/services/repositories/...)
```

### After AB-02

```text
backend/src/
  app.ts                                  # thin composition root
  bootstrap/
    middleware.ts                         # global + terminal middleware registration
    routes.ts                             # mobile / admin / resource-scoped route registration
  config/
    env.ts                                # strict centralized env validation
  common/
    audit/
      types.ts                            # WriteAdminAuditParams contract
      admin-audit-writer.ts               # shared audit writer (redaction + IP hash)
    middleware/
      request-context.ts                  # sanitized correlation + RequestMetricsWriter port
      error-handler.ts                    # typed parser/CORS/domain error mapping
      rate-limiter.ts
      redact-sensitive.ts
    validation/
      patterns.ts                         # shared BD_PHONE_REGEX
      params.ts
      validate.ts
    ...errors, logging, security, dto, domain
  database/
    repositories/
      admin-audit.repository.ts           # Prisma adapter for admin audit writes
      request-metrics.repository.ts       # Prisma adapter for request metrics
    transactions/
      idempotency.ts                      # runWithIdempotency(tx, ...)
    prisma-client.ts
    migrator.ts
    seed-rbac.ts
  modules/
    auth/guards/mobile-auth.guard.ts
    farms/guards/farm-scope.guard.ts
    farms/repositories/farm-scope.repository.ts
    admin/auth/guards/admin-auth.guard.ts
    admin/auth/guards/admin-permission.guard.ts
    admin/support/guards/admin-support-access.guard.ts
    ...34 modules (34 routes, 34 controllers, 34 services, 35 repositories,
       29 validations, 34 DTOs, 31 mappers, 5 guards, 8 module unit tests)
```

## 4. File Inventory

### 4.1 New Source Files

| File | Purpose |
|---|---|
| `backend/src/bootstrap/middleware.ts` | Registers request context, Helmet, CORS allowlist, JSON parser, terminal 404, and error handler. |
| `backend/src/bootstrap/routes.ts` | Registers mobile, admin, and resource-scoped mobile routers in preserved order. |
| `backend/src/common/audit/types.ts` | `WriteAdminAuditParams` contract shared by admin services and guards. |
| `backend/src/common/audit/admin-audit-writer.ts` | Shared admin audit writer with payload redaction and IP hashing. |
| `backend/src/common/validation/patterns.ts` | Shared `BD_PHONE_REGEX` pattern. |
| `backend/src/database/repositories/admin-audit.repository.ts` | Prisma adapter for `adminAuditLog` inserts. |
| `backend/src/database/repositories/request-metrics.repository.ts` | `RequestMetricsWriter` port + Prisma implementation. |
| `backend/src/database/transactions/idempotency.ts` | Transaction-scoped idempotency helper moved from generic middleware. |
| `backend/src/modules/auth/guards/mobile-auth.guard.ts` | Mobile JWT/session guard owned by auth module. |
| `backend/src/modules/admin/auth/guards/admin-auth.guard.ts` | Admin JWT/session/MFA guard owned by admin auth module. |
| `backend/src/modules/admin/auth/guards/admin-permission.guard.ts` | Admin RBAC guard; writes escalation audit entries. |
| `backend/src/modules/admin/support/guards/admin-support-access.guard.ts` | Time-limited, reason-gated support inspection guard. |
| `backend/src/modules/farms/guards/farm-scope.guard.ts` | Farm membership / pond scope / financial action authorization. |
| `backend/src/modules/farms/repositories/farm-scope.repository.ts` | Farm-scope lookup queries owned by farms module. |

### 4.2 Moved Files

| Previous path | New path |
|---|---|
| `backend/src/common/guards/mobile-auth.guard.ts` | `backend/src/modules/auth/guards/mobile-auth.guard.ts` |
| `backend/src/common/guards/admin-auth.guard.ts` | `backend/src/modules/admin/auth/guards/admin-auth.guard.ts` |
| `backend/src/common/guards/admin-permission.guard.ts` | `backend/src/modules/admin/auth/guards/admin-permission.guard.ts` |
| `backend/src/common/guards/admin-support-access.guard.ts` | `backend/src/modules/admin/support/guards/admin-support-access.guard.ts` |
| `backend/src/common/guards/farm-scope.guard.ts` | `backend/src/modules/farms/guards/farm-scope.guard.ts` |
| `backend/src/common/guards/farm-scope.repository.ts` | `backend/src/modules/farms/repositories/farm-scope.repository.ts` |
| `backend/src/common/middleware/idempotency.ts` | `backend/src/database/transactions/idempotency.ts` |

### 4.3 Removed Legacy Paths

- `backend/src/common/guards/` — removed after moving all guards/repositories into owning modules.
- `backend/src/common/middleware/idempotency.ts` — removed after moving to `database/transactions/`.

### 4.4 New Tests

- `backend/tests/08-ab02-platform-architecture.test.ts` — 5 tests covering env validation, request ID sanitization, metric persistence, parser error mapping, and CORS rejection.

### 4.5 Key Modified Files

| Area | Files |
|---|---|
| Bootstrap composition | `src/app.ts`, `src/bootstrap/middleware.ts`, `src/bootstrap/routes.ts` |
| Configuration | `src/config/env.ts` |
| HTTP infrastructure | `src/common/middleware/request-context.ts`, `error-handler.ts`, `rate-limiter.ts`, `src/common/logging/logger.ts` |
| Shared validation | `src/common/validation/patterns.ts`, `modules/auth/validations/auth.validation.ts`, `modules/farm-members/validations/farm-members.validation.ts` |
| Auth repositories | `modules/auth/repositories/auth.repository.ts` (`findSessionForAuth`), `modules/admin/auth/repositories/admin-auth.repository.ts` (`findSessionWithAdminAndMfa`, transactional `finalizePasswordLogin`) |
| Guard imports | 33 route files and 4 services (`feed`, `sync`, `tasks`, `water-quality`) updated to module-owned guard paths |
| Idempotency imports | `modules/farms/services/farms.service.ts`, `modules/expenses/services/expenses.service.ts`, `modules/feed/services/feed.service.ts` |
| Admin audit decoupling | `common/audit/*`, `database/repositories/admin-audit.repository.ts`, `modules/admin/audit-logs/{audit-writer.ts,dto/audit-logs.dto.ts,repositories/audit-logs.repository.ts,services/audit-logs.service.ts,audit-logs.routes.ts}` |
| Admin dashboard | `modules/admin/dashboard/services/dashboard.service.ts`, `modules/admin/dashboard/repositories/dashboard.repository.ts` (recent activities via `AuditLogsService`) |
| Admin support | `modules/admin/support/repositories/support.repository.ts` (`findActiveAccessGrant`) |
| Admin audit consumers | Admin services and guards import `common/audit/admin-audit-writer.ts` |
| Architecture tests | `tests/06-architecture-boundaries.test.ts` expanded to 8 tests |

## 5. Dependency Analysis

### 5.1 Enforced Direction

```text
routes -> guards + validations + controllers
controllers -> services
services -> repositories + mappers + DTOs + peer services/mappers + common audit writer
repositories -> prisma-client
common/* -> database/repositories adapters (no direct Prisma client)
```

`tests/06-architecture-boundaries.test.ts` enforces:

- routes contain no Prisma/Zod/audit/query logic and always delegate to controllers;
- controllers contain no Prisma/Zod/audit/query logic;
- services contain no Express or direct Prisma access;
- repositories contain no Express/HTTP concerns;
- every module exposes routes, controllers, services, and repositories;
- `common/` has no direct Prisma client access;
- no `common/guards` imports remain and guards live in their owning modules;
- the module dependency graph is acyclic and admin/mobile domains do not import each other.

### 5.2 Cross-Module Edges (Verified From Imports, 2026-12-19)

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

Observations:

- The graph is acyclic. `admin/auth` is now a leaf module; it no longer depends on `admin/audit-logs` because the audit writer moved to `common/audit`.
- `admin/dashboard -> admin/audit-logs` is a service-to-service dependency through `AuditLogsService`, not a direct table query.
- `admin/farms -> admin/support` is the support access guard using the support module repository.
- `sync ->` multiple mobile modules is the intentional reuse of direct-endpoint services and DTO mappers.
- Admin modules have zero imports from mobile/farm modules, and mobile modules have zero imports from admin modules.

### 5.3 Shared Infrastructure Ports & Adapters

| Concern | Port / owner | Implementation |
|---|---|---|
| Request metrics | `RequestMetricsWriter` in `database/repositories/request-metrics.repository.ts` | `PrismaRequestMetricsRepository` (`apiRequestMetricLog`) |
| Admin audit | `AdminAuditRepository` in `database/repositories/admin-audit.repository.ts` | Prisma `adminAuditLog.create` |
| Mobile auth session | `authRepository.findSessionForAuth` | Auth module repository |
| Admin auth session | `adminAuthRepository.findSessionWithAdminAndMfa` | Admin auth repository |
| Support inspection grant | `adminSupportRepository.findActiveAccessGrant` | Admin support repository |
| Farm scope resolution | `farmScopeRepository` | Farms module repository |
| Idempotency | `runWithIdempotency(tx, ...)` | `database/transactions/idempotency.ts` |

`common/audit/admin-audit-writer.ts` and `common/middleware/request-context.ts` depend on repository adapters, not on the Prisma client. This keeps shared infrastructure testable (injectable metrics writer/logger/ID generator) while avoiding direct database access from `common/`.

## 6. Verification Results

**Run date:** 2026-12-19 · **Working tree:** `E:\Rakib Hossain\python\ui-design`

| Workspace | Command | Result |
|---|---|---|
| `backend/` | `npm run typecheck` | **PASS** (exit 0) |
| `backend/` | `npm run lint` | **PASS** (exit 0) |
| `backend/` | `npm run prisma:validate` | **PASS** — schema valid |
| `backend/` | `npm test` | **PASS** — 16 test files, 43 tests (~18.7 s) |
| `backend/` | `npm run build` | **PASS** (exit 0) |
| `mobile/` | `npx tsc --noEmit` | **PASS** (exit 0) |
| `mobile/` | `node tests/run-tests.mjs` | **PASS** — 13/13 domain/SQLite/offline suites (non-failing `MODULE_TYPELESS_PACKAGE_JSON` warning) |

No Prisma schema or migration files were changed. No route path, HTTP method, or mobile success response shape was changed.

### Backend Test Inventory (16 files / 43 tests)

| File | Tests | Focus |
|---|---:|---|
| `tests/01-database-and-immutability.test.ts` | 3 | Migrations, CHECK constraints, immutable audit triggers |
| `tests/02-mobile-auth-rbac-and-sync.test.ts` | 2 | Mobile auth, isolation, sync, financial invariants |
| `tests/03-admin-auth-mfa-and-sessions.test.ts` | 3 | Cross-domain token rejection, MFA challenge, lockout, session revocation |
| `tests/04-admin-rbac-audit-and-monitoring.test.ts` | 1 | Admin RBAC, audit, dashboard aggregation, support grants, privacy |
| `tests/05-admin-management-api-contracts.test.ts` | 4 | Dashboard, content, support, configuration/backup/monitoring contracts |
| `tests/06-architecture-boundaries.test.ts` | 8 | Layering, shared-infra isolation, guard ownership, acyclic graph, domain isolation |
| `tests/07-dashboard-api-verification.test.ts` | 2 | Dashboard KPI cross-checks and role restrictions |
| `tests/08-ab02-platform-architecture.test.ts` | 5 | Env validation, request IDs, metrics persistence, parser errors, CORS errors |
| `src/modules/**/__tests__/*.test.ts` | 15 (8 files) | Module service invariants (farm-members, feed, inventory, notifications, payments, ponds, stocking, tasks) |

### AB-02-Specific Test Coverage

- `tests/06` added: shared infrastructure must not access Prisma directly; guards must live in owning modules with no `common/guards` imports; module graph must be acyclic with no admin/mobile cross-imports.
- `tests/08` covers: production env validation; request ID sanitization and metric path normalization; request correlation and metric persistence; malformed/oversized JSON mapping to `400 INVALID_JSON` / `413 PAYLOAD_TOO_LARGE`; disallowed CORS origin mapping to `403 CORS_ORIGIN_DENIED`.

## 7. Unresolved Issues

These items remain open after AB-02 and are intentionally not addressed in this phase:

1. **AB-01 P0 — tracked `backend/.env`:** `backend/.env` is tracked in git. Do not print or revert it casually; rotate affected secrets and remove it from tracking/history in a dedicated security remediation step.
2. **Support self-grant / inspection authorization:** AB-01 authorization findings around support access grants remain open.
3. **MFA token/session defects:** AB-01 findings around MFA token/session handling remain open.
4. **Dashboard RBAC leakage:** AB-01 findings around dashboard permission/role leakage remain open.
5. **No OpenAPI contract:** API documentation is still Markdown; no machine-readable OpenAPI spec exists.
6. **Rate limiter store:** default in-memory store; multi-instance deployments need a shared store and trusted-proxy configuration.
7. **Timeouts:** no explicit request or database query timeout policy.
8. **Background jobs / real backup:** no job runner and backup trigger remains an honest `NOT_CONFIGURED` intent record until cloud storage is configured.
9. **Audit atomicity:** post-transaction admin audit writes are not atomic with the business transaction.
10. **Analytics aggregation:** dashboard analytics still aggregate in JavaScript rather than SQL.
11. **Shared adapter singletons:** `common/audit/admin-audit-writer.ts` and `common/middleware/request-context.ts` import concrete repository singletons. This is an explicit adapter boundary (no direct Prisma in `common/`); composition-root injection can be added later if multiple implementations are needed.

## 8. AB-03 Readiness Assessment

| Dimension | Assessment |
|---|---|
| Module boundaries | **Ready** — feature-based modules with thin routes/controllers and cohesive services; cycle-free graph enforced by tests. |
| Bootstrap / composition | **Ready** — middleware and route registration extracted from `app.ts`; order is explicit and tested. |
| Configuration | **Ready** — centralized Zod validation with production invariants and test-injectable `loadEnv`. |
| Error handling | **Ready** — typed `AppError` plus parser/CORS mapping, correlation IDs, headers-sent guard. |
| Correlation & logging | **Ready** — sanitized request IDs, structured `http_request` logs, adapter-based metrics persistence. |
| Database conventions | **Ready** — repositories own Prisma; transaction-scoped idempotency; login finalization is transactional; no schema changes. |
| Validation & DTO ownership | **Ready** — validation/DTOs/mappers live with their modules; shared patterns live in `common/validation`. |
| Admin vs mobile isolation | **Ready** — separate guards, JWT audiences/secrets, namespaces, and enforced no-cross-import rule. |
| Architecture guardrails | **Ready** — `tests/06` and `tests/08` protect the boundaries and platform infrastructure. |
| Security prerequisites for production | **Not complete** — AB-01 P0/P1 findings (tracked `.env`, support self-grant, MFA session defects, dashboard RBAC leakage) must be resolved before production exposure. |

**Verdict:** The architectural foundation is ready for AB-03. AB-03 should start with the AB-01 P0/P1 security and authorization findings before any production exposure. No AB-03 or AB-04 functionality was implemented in this phase.
