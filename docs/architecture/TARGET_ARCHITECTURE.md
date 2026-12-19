# PukurBondhu Backend — Target Architecture

**Status:** Implemented · **Date:** 2026-12-18 · **Scope:** `backend/` (Node.js 26, Express 5, TypeScript, Prisma 7, PostgreSQL)

## 1. Architectural Style

PukurBondhu uses a **Modular Monolith** with **Feature-based Modules** and **Layered Architecture**. A single Express application (`src/app.ts`) mounts 34 modules under `/api/v1`: 22 mobile/ecosystem modules and 12 dedicated admin modules. There are no microservices, no shared collection repositories across modules, and no direct cross-module database writes.

```text
HTTP request
  -> helmet, CORS, JSON body parser (app.ts)
  -> requestContextMiddleware (requestId, x-request-id, structured log, ApiRequestMetricLog)
  -> apiGeneralRateLimiter (/api/v1)
  -> module router (e.g. /api/v1/admin/dashboard)
  -> auth guard (requireAdminAuth | requireMobileAuth)
  -> authorization guard (requireAdminPermission | requireFarmAction | requireSupportFarmAccessGrant)
  -> validation middleware (validateBody | validateQuery | getUuidParam in controller)
  -> controller (HTTP only: extract input, call service, return JSON)
  -> service (business rules, transactions, audit writes, cross-module orchestration)
  -> repository (Prisma queries only)
  -> PostgreSQL
  -> mapper -> DTO -> controller response { ..., requestId }
  -> errorHandlerMiddleware (AppError / ZodError / Prisma errors / fallback 500)
```

## 2. Layer Responsibilities

| Layer | Owns | Must not contain |
|---|---|---|
| `*.routes.ts` | Endpoint paths, HTTP verbs, guard + validation middleware wiring, controller binding | Prisma, Zod schemas, business rules, audit writes, `res.json` |
| `controllers/` | Reading validated input, calling one service method, status code + JSON envelope, `next(err)` | Prisma access, Zod schemas, business rules, transactions |
| `services/` | Business invariants, transaction boundaries, cross-module coordination, audit logging calls, domain calculations | Express types/imports, Prisma client access |
| `repositories/` | Prisma queries, transactions (`$transaction`), atomic conditional updates | HTTP concepts, `res.*`, validation messages |
| `validations/` | Zod schemas + inferred input types + lenient query normalization helpers | Prisma, services |
| `dto/` | Explicit request/response contract interfaces | Runtime logic |
| `mappers/` | Prisma entity -> DTO transformation, PII masking, sensitive-field exclusion | Database access |
| `__tests__/` | Module-level unit tests for services / critical guards | — |

## 3. Shared Infrastructure (`src/common/`, `src/database/`, `src/config/`)

- **Config:** `config/env.ts` validates environment with Zod; production requires `DATABASE_URL`, distinct 32+ char `MOBILE_JWT_SECRET` / `ADMIN_JWT_SECRET`, and `MFA_ENCRYPTION_KEY`. Integration flags (`smsOtpConfigured`, `objectStorageConfigured`, `fcmConfigured`, `sentryConfigured`, `playVitalsConfigured`, `cloudBackupConfigured`) are derived from env and never fabricated.
- **Errors:** `common/errors/app-error.ts` (`AppError`, `ValidationError` 422, `UnauthorizedError` 401, `ForbiddenError` 403, `NotFoundError` 404, `ConflictError` 409, `InsufficientStockError` 422) and `common/middleware/error-handler.ts`.
- **Guards:** `mobile-auth.guard.ts`, `admin-auth.guard.ts`, `admin-permission.guard.ts`, `admin-support-access.guard.ts`, `farm-scope.guard.ts` + `farm-scope.repository.ts`.
- **Validation:** `validateBody` / `validateQuery` / `validateParams`, UUID helper `getUuidParam`, shared pagination schema in `common/dto/api-response.ts`.
- **Security:** `common/security/crypto.ts` (scrypt passwords, SHA-256 opaque token hashes, HMAC IP hashing, AES-256-GCM MFA secret encryption, hs256 JWT for isolated mobile/admin audiences and secrets, TOTP via `otpauth`).
- **Redaction:** `common/middleware/redact-sensitive.ts` (`maskPhoneNumber`, recursive `redactSensitiveObject`).
- **Telemetry:** `common/middleware/request-context.ts` writes `ApiRequestMetricLog` rows on response finish for every `/api/v1` request (route group, method, path pattern with UUIDs normalised to `:id`, status, duration).
- **Identifiers & money:** UUID primary keys; PostgreSQL `NUMERIC(14,2)` for money; ISO UTC timestamps; `Asia/Dhaka` default business timezone.

## 4. Data Integrity & Transaction Invariants

- Feed purchases and stock adjustments run inside `$transaction` and use optimistic version guards (`updateMany` with `expectedVersion`) so concurrent writes cannot lose updates.
- Feed consumption decrements stock atomically only when sufficient balance exists; deficits are rejected rather than clamped.
- Expense voiding is immutable: void flags + audit event; no destructive update/delete.
- Payments and sale receipt updates are atomic; `dueAmount` is derived consistently.
- `clientMutationId` uniqueness + `IdempotencyRecord` prevent duplicate mobile mutations.
- Admin audit tables are append-only at the database engine level (triggers in migration `0002`), not just by application convention.
- Every write path validates farm ownership/scope before touching related entities.

## 5. Module Boundaries & Cross-Module Communication

- A module owns its tables and only its repositories query them.
- Cross-module flows call the other module's **public service or mapper**, never its repository or Prisma client directly (e.g. `sync` orchestrates `pondsService`, `feedService`, `expensesService`, `waterQualityService`; all admin write services call `writeAdminAuditLog` from `admin/audit-logs`).
- Sync push is intentionally implemented by reusing the direct-endpoint services so behavior cannot diverge between online and offline paths.

## 6. API Response & Error Envelope

- Successful responses: module-specific payload + `requestId` (and pagination fields where applicable).
- Error responses: `{ code, message, fieldErrors?, details?, requestId }` with HTTP 422 for validation, 401 unauthenticated, 403 forbidden/permission denied, 404 not found, 409 conflict, 429 rate limited, 500 internal.
- Admin auth failures and permission denials write audit entries (`ADMIN_LOGIN_FAILED`, `PERMISSION_ESCALATION_ATTEMPT`, `FARM_SUPPORT_INSPECT_DENIED`).

## 7. Testing Strategy

- **Integration (PGlite PostgreSQL 16):** `tests/01..05` exercise real SQL migrations, triggers, check constraints, auth, RBAC, isolation, financial math, sync, dashboard aggregation and admin CRUD contracts through Supertest.
- **Module unit tests:** `src/modules/**/__tests__/*.service.test.ts` mock repositories to pin service-level guards (stock, payments, transitions, notifications).
- **Architecture guard:** `tests/06-architecture-boundaries.test.ts` statically enforces the layering rules in this document.

## 8. Deliberate Non-Goals (Phase 12B Boundary)

- No microservices, message brokers, or separate admin database.
- No fabricated metrics: external providers report `NOT_CONFIGURED` until real credentials are configured and tested.
- Frontend wiring of the Next.js Admin Console and mobile HTTP transport remain subsequent phases (see `REMAINING_ARCHITECTURE_DEBT.md`).
