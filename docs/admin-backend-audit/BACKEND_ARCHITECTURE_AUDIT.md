# PukurBondhu - Backend Architecture Audit

**Phase:** AB-01 (Principal Backend Architecture and Admin API Audit)
**Audit date:** 2026-12-18
**Scope:** Existing backend under `backend/` and its ability to support a production-grade multi-tenant aquaculture SaaS platform plus the Web Admin Console
**Mode:** Read-only audit. No source code, Prisma schema, migration, mobile contract, or dependency was modified.

## 1. Executive Verdict

The backend is a real modular monolith with Express 5, Prisma 7, PostgreSQL, feature modules, and a generally consistent `routes -> controllers -> services -> repositories -> Prisma` direction for the Admin modules. It is **not production-ready** for a multi-tenant SaaS administration console.

Verified verdict drivers:

- **P0 release blocker:** `backend/.env` is tracked in Git (`git ls-files --stage backend/.env` returns mode `100644`) and contains a `DATABASE_URL` credential. The credential value was not printed or copied into any audit file.
- **P0/Critical authorization defect:** a `SUPPORT_AGENT` can self-grant farm support access (`API-04`) and then inspect that farm (`API-05`) because `admin.support.manage` authorizes grant creation and is held by `SUPPORT_AGENT`.
- **P1 security defects:** MFA challenge token type confusion, access-token acceptance on MFA endpoints, and revoked-session MFA enrollment (`AUTH-11`..`AUTH-13`); dashboard financial/health/audit data leakage to restricted roles (`RBAC-POLICY-01/02/04`); deleted account reactivation (`PRIV-08`).
- **P1 product blockers:** missing Admin password recovery/change, privileged step-up verification, farm/user detail and verification, subscription billing/payment/refund models, real backup execution, notification templates/scheduling/retry/history, and background-job monitoring.
- **P2 architecture/reliability debt:** Prisma queries in common guards/middleware, partial duplication between `/sync` and direct module flows, in-memory JS aggregation over full tables, unbounded API metric storage, in-memory rate limiter with no `trust proxy`, no request/body timeout policy, no OpenAPI artifact, inconsistent pagination/filtering, and post-transaction non-atomic audit writes.

Phase 12D acceptance evidence independently reports **237 checks: 219 pass, 18 fail (2 Critical, 7 High, 9 Medium)** and **acceptance denied** in `docs/implementation/admin-console/ADMIN_FINAL_ACCEPTANCE_REPORT.md`.

### Classification Legend

| Label | Meaning |
|---|---|
| `IMPLEMENTED AND VERIFIED` | Code and verification evidence confirm the requirement. |
| `PARTIALLY IMPLEMENTED` | Some implementation exists, but required capability or completeness is missing. |
| `MISSING` | No implementation was found. |
| `IMPLEMENTED BUT DEFECTIVE` | An implementation exists, but verified behavior violates the requirement. |
| `NOT APPLICABLE` | Requirement does not apply to this backend or phase. |

Priority legend: **P0** critical security/data integrity; **P1** production blocker; **P2** architecture/performance/reliability; **P3** optional enhancement.

## 2. Verification Baseline

Safe checks executed from `backend/` during this audit:

| Check | Command | Result | Evidence |
|---|---|---|---|
| TypeScript | `npm run typecheck` | **PASS** | `backend/package.json`; exit 0 |
| Lint | `npm run lint` | **PASS** | `backend/package.json`; exit 0 |
| Prisma schema validation | `npm run prisma:validate` | **PASS** | `backend/prisma/schema.prisma`; exit 0 |
| Automated tests | `npm test` | **PASS** | 15 test files, 35 tests via Vitest + PGlite |
| Production build | `npm run build` | **NOT RUN** | Pre-existing modified `backend/dist` working tree; avoided changing build artifacts |
| Git hygiene | `git ls-files --stage backend/.env` | **FAIL** | Tracked file mode `100644`, contains `DATABASE_URL` key (secret not printed) |
| OpenAPI artifacts | `rg --files` search for OpenAPI/Swagger | **MISSING** | No `openapi.yaml`, `openapi.json`, or Swagger route found |

No runtime production database query or live external integration test was executed in this pass. Claims below are based on static inspection plus the existing Phase 12D test evidence.

## 3. Runtime, Stack, and Bootstrap

| Concern | Verified implementation | Reference |
|---|---|---|
| Runtime | Node.js ESM (`type: module`), TypeScript strict project | `backend/package.json`, `backend/tsconfig.json` |
| HTTP framework | Express `5.3` | `backend/package.json`, `backend/src/app.ts` |
| Data layer | Prisma `7.10` with `@prisma/adapter-pg` and `pg` Pool | `backend/package.json`, `backend/src/database/prisma-client.ts` |
| Validation | Zod request body/query/param validation | `backend/src/common/validation/validate.ts`, `backend/src/common/validation/params.ts` |
| Auth primitives | `jose` JWT, `otpauth` TOTP, scrypt password hash, AES-256-GCM MFA secret encryption | `backend/src/common/security/crypto.ts` |
| Security headers | `helmet()` applied globally | `backend/src/app.ts:47` |
| CORS | Origin allowlist from `env.corsAllowedOrigins`, `credentials: true` | `backend/src/app.ts:48-59`, `backend/src/config/env.ts:19-25` |
| Body parser | `express.json({ limit: 1mb })` | `backend/src/app.ts:60` |
| Request context | `x-request-id` accepted or UUID generated; response header set; request metric written asynchronously | `backend/src/common/middleware/request-context.ts` |
| Health endpoint | `GET /api/v1/health` returns status, service, timezone, requestId; does not ping DB | `backend/src/app.ts:63-70` |
| Rate limiting | General limiter mounted at `/api/v1`; dedicated Admin auth and mobile OTP limiters | `backend/src/common/middleware/rate-limiter.ts` |
| Error handling | Central error middleware for `AppError`, Zod, Prisma codes, audit immutability, unknown 500 | `backend/src/common/middleware/error-handler.ts` |
| Graceful shutdown | `SIGINT`/`SIGTERM` -> `server.close` -> `closePrisma` -> `process.exit(0)` | `backend/src/server.ts:18-25` |
| Config loading | `process.loadEnvFile()` then Zod validation; production requires DB/JWT/MFA secrets and distinct mobile/admin JWT secrets | `backend/src/config/env.ts:5,39-52` |
| Trust proxy | **NOT SET** anywhere in app bootstrap | `backend/src/app.ts` (no `trust proxy`) |
| Server request timeout | **NOT SET**; no `requestTimeout`/`headersTimeout` policy | `backend/src/server.ts` |
| OpenAPI/Swagger | **ABSENT** from app routes and repository artifacts | `backend/src/app.ts`, file search |

## 4. Module and Layering Assessment

### 4.1 Verified Dependency Direction

Admin modules generally follow the required dependency direction:

`*.routes.ts -> controllers -> services -> repositories -> getPrisma() -> PostgreSQL`

The architecture boundary test `backend/tests/06-architecture-boundaries.test.ts` enforces route/controller/service/repository boundaries and requires the standard module layers. All 12 Admin modules, plus the mobile/shared modules listed in `backend/src/app.ts:75-113`, have the expected files.

Admin modules verified:

| Module | Route focus | Service/repository ownership |
|---|---|---|
| `auth` | login, MFA, profile, sessions, logout | `admin-auth.service.ts`, `admin-auth.repository.ts` |
| `dashboard` | overview, user/farm/subscription analytics, system health, recent activities | `dashboard.service.ts`, `dashboard.repository.ts` |
| `users` | user registry, deletion queue/decision, status | `users.service.ts`, `users.repository.ts` |
| `farms` | farm registry, support grant, support inspection | `farms.service.ts`, `farms.repository.ts` |
| `subscriptions` | subscription registry and plan/status update | `subscriptions.service.ts`, `subscriptions.repository.ts` |
| `content` | species, announcements, campaigns, dispatch | `content.service.ts`, `content.repository.ts` |
| `support` | tickets, messages, assignments, status/priority/CSAT | `support.service.ts`, `support.repository.ts` |
| `monitoring` | operational overview | `monitoring.service.ts`, `monitoring.repository.ts` |
| `configuration` | feature flags and application settings | `configuration.service.ts`, `configuration.repository.ts` |
| `staff` | admin staff, roles, role/status changes | `staff.service.ts`, `staff.repository.ts` |
| `audit-logs` | append-only audit read/search | `audit-logs.service.ts`, `audit-logs.repository.ts` |
| `backup` | status, history, trigger record | `backup.service.ts`, `backup.repository.ts` |

### 4.2 Layering Exceptions (Verified)

The architecture boundary is not absolute. Common guards and middleware directly call `getPrisma()`:

- `backend/src/common/guards/admin-auth.guard.ts` loads `adminSession` with role, permissions, and MFA relationships.
- `backend/src/common/guards/mobile-auth.guard.ts` loads `userSession` and user status.
- `backend/src/common/guards/admin-support-access.guard.ts` queries `supportAccessGrant` and writes an audit row directly through `writeAdminAuditLog`.
- `backend/src/common/middleware/request-context.ts` writes `apiRequestMetricLog` on response finish.
- `backend/src/common/guards/farm-scope.repository.ts` is a dedicated repository used by the mobile farm-scope guard.

This is pragmatic for authentication and request telemetry, but it means authorization and metrics logic bypass module services and is harder to unit test in isolation. It also creates hidden write paths outside module transactions (audit writes from guards).

### 4.3 Module Ownership and Duplication

- Mobile/shared routers are mounted both as direct resource routers and under `/api/v1/sync`; the sync path reuses service/mapper logic from ponds, feed, expenses, water-quality, culture-cycles, and sales. This reduces duplication but couples the sync module to multiple domain modules.
- Notification campaign creation (`content`) and mobile notification read/state flows (`notifications`) share the same `Notification` table through separate module paths. Delivery behavior is only partially implemented and uses a first-500-users dispatch.
- Support ticket inspection of a farm is implemented in `farms` with `SupportAccessGrant`, while ticket assignment and messages live in `support`. The relationship between a grant's optional `ticketId`, the ticket's `farmId`, and the grant target admin is not validated in one service boundary.

### 4.4 Domain Rules and HTTP Boundaries

- Controllers are thin and delegate to services; services generally avoid Express request/response objects and receive explicit context (`requestId`, `ip`, actor).
- Most Admin modules have explicit DTO/mapper files; farms and monitoring define DTOs and select fields directly, so raw Prisma records are not returned directly.
- Exception: Admin request-context metrics and some guard audit paths are not mediated by a feature service.
- Domain calculation helpers exist under `backend/src/common/domain/calculations.ts` for mobile financial/pond calculations; Admin analytics does its own aggregation in service code.

## 5. Admin Capability Architecture Verdict

| Capability area | Classification | Verified evidence |
|---|---|---|
| Modular monolith with feature modules | `IMPLEMENTED AND VERIFIED` | 12 Admin modules plus mobile/shared modules under `backend/src/modules/`; boundary test `backend/tests/06-architecture-boundaries.test.ts` |
| Layered Admin routes/controllers/services/repositories | `IMPLEMENTED AND VERIFIED` | Module layer files and route imports; exception is common guards/middleware below |
| Strict separation of domain rules from HTTP | `PARTIALLY IMPLEMENTED` | Controllers are thin; some notification/content dispatch and analytics rules remain in services but guard/middleware direct writes bypass feature boundaries |
| DTO-based Admin API boundaries | `PARTIALLY IMPLEMENTED` | Admin DTOs/mappers exist for most modules; farms/monitoring return selected DTO-shaped fields; `recent-activities` exposes full audit DTO including `beforeJson`/`afterJson`, and no consistent response envelope |
| Centralized error handling | `PARTIALLY IMPLEMENTED` | `backend/src/common/middleware/error-handler.ts` handles known errors; malformed/oversized JSON becomes 500 (`API-17`/`API-18`) |
| Explicit module ownership | `PARTIALLY IMPLEMENTED` | Feature folders are clear; cross-module sync reuse and guard-side Prisma/audit writes blur ownership |
| Testable business logic | `PARTIALLY IMPLEMENTED` | Services are injectable and unit/integration tested; guards and request telemetry are coupled directly to Prisma |
| Admin authentication foundation | `IMPLEMENTED BUT DEFECTIVE` | Password login, sessions, logout, MFA exist; challenge token type and blocked-session enforcement fail (`AUTH-11`..`AUTH-13`) |
| Production Admin domain completeness | `PARTIALLY IMPLEMENTED` | Many core lists/actions exist; user/farm details, verification, billing, real backup, and notification lifecycle are missing |
| Production readiness | `MISSING` | Phase 12D acceptance denied; P0 tracked secret and Critical support self-grant remain open |

## 6. Architecture Findings

| ID | Priority | Finding | Evidence | Impact |
|---|---|---|---|---|
| `AB-ARCH-01` | P0 | Tracked `backend/.env` contains a database credential | `git ls-files --stage backend/.env`; `backend/.gitignore` does not ignore `.env` | Secret exposure and release blocker; requires untrack, rotation, and history review |
| `AB-ARCH-02` | P0 | Support privilege model is bypassable by self-grant | `backend/src/modules/admin/farms/farms.routes.ts:23-29`; `backend/src/modules/admin/farms/services/farms.service.ts:32-78` | Critical tenant privacy breach (`API-04`/`API-05`) |
| `AB-ARCH-03` | P1 | MFA endpoints do not enforce token type or challenge-session binding | `backend/src/modules/admin/auth/services/admin-auth.service.ts:40-47,198-246` | High auth bypass/confusion risk (`AUTH-11`..`AUTH-13`) |
| `AB-ARCH-04` | P1 | Dashboard routes expose financial, health, and audit data under one permission | `backend/src/modules/admin/dashboard/dashboard.routes.ts:10-35` | Restricted roles receive data beyond least privilege (`RBAC-POLICY-01/02/04`) |
| `AB-ARCH-05` | P1 | Production domain APIs missing | `backend/src/modules/admin/*` route inventory | Blocks production operations: password recovery, details/verification, billing, backup execution, notification lifecycle |
| `AB-ARCH-06` | P2 | Common guards/middleware call Prisma directly | `backend/src/common/guards/*.ts`, `backend/src/common/middleware/request-context.ts` | Bypasses service/repository ownership and transaction boundaries |
| `AB-ARCH-07` | P2 | No request/body timeout policy | `backend/src/server.ts`, `backend/src/app.ts` | Slow clients and expensive report queries can hold connections |
| `AB-ARCH-08` | P2 | In-memory metrics growth and JS aggregation | `backend/src/common/middleware/request-context.ts`; `backend/src/modules/admin/dashboard/repositories/dashboard.repository.ts` | Unbounded storage and degraded dashboard performance |


