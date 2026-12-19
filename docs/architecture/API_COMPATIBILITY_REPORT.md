# PukurBondhu Backend — API Compatibility Report

**Verification date:** 2026-12-19 (AB-02 re-verification; original baseline 2026-12-18) · **Baseline:** pre-refactor routes in commits/working tree before Phase 12B refactor.

## 1. Compatibility Verdict

| Area | Result |
|---|---|
| Endpoint paths & HTTP methods | **Preserved** — no route added, removed, renamed or re-verbed during refactor |
| Mobile API surface (`/api/v1/*`) | **Unchanged** — no mobile route or response change |
| Mobile sync contract (`/api/v1/sync/push`, `/pull`) | **Preserved** — existing tests `02` pass unchanged |
| Admin API paths & guards | **Preserved** — each endpoint keeps the same auth + permission code |
| Admin JSON response shapes | **Preserved**; two additive/improved areas documented below |
| HTTP status codes | **Preserved** (incl. 201 vs 200 on backup trigger based on `VERIFIED`) |
| Existing automated tests | **16/16 backend files, 43/43 tests pass**; mobile `tsc --noEmit` and 13/13 domain suites pass |
| AB-02 route/payload compatibility | **Preserved** — no route path, HTTP method, guard, or success response shape changed |

## 2. Additive / Strictness Changes (Documented)

1. **`GET /api/v1/admin/support/tickets`** (module refactored in Phase 12B):
   - New optional query params: `status` (enum), `page` (default 1), `pageSize` (default 50, max 100) — default `pageSize=50` matches the previous hard `take: 50`.
   - Response now also includes `total`, `page`, `pageSize` alongside the unchanged `tickets` array and `requestId`. Additive only.
   - Invalid `status` values now return `422 VALIDATION_ERROR` with `fieldErrors` instead of surfacing a raw Prisma enum error. Mobile clients never call this endpoint.
2. **`POST /api/v1/admin/support/tickets/:ticketId/messages`**:
   - Response (`201 { message, requestId }`) unchanged; an audit row `SUPPORT_TICKET_REPLIED` is now written for every reply/internal note (required by the audit policy).
3. **`GET /api/v1/admin/users` / `GET /api/v1/admin/support/tickets`**:
   - Phone numbers are always masked via `maskPhoneNumber`; raw `phone` remains absent from admin responses.
4. **`maskPhoneNumber` overload** (`common/middleware/redact-sensitive.ts`): TypeScript return type is now `string` for non-null input (runtime identical). Fixes 3 compile errors in `admin/users/mappers/users.mapper.ts`.

### AB-02 Platform Changes (Error Paths Only)

AB-02 did not change any valid-request contract. It made existing invalid-request behavior explicit and typed:

1. Malformed JSON bodies now return `400 { code: "INVALID_JSON", message, requestId }` instead of falling through to a generic 500.
2. Bodies over the existing `1mb` parser limit now return `413 { code: "PAYLOAD_TOO_LARGE", message, requestId }`.
3. Requests from origins outside `CORS_ALLOWED_ORIGINS` now return `403 { code: "CORS_ORIGIN_DENIED", message, requestId }` instead of a generic CORS failure.
4. Caller-supplied `x-request-id` values outside `[A-Za-z0-9._:-]{1,128}` are replaced with a generated UUID; valid caller IDs are still echoed.
5. All responses (including the above errors) carry `x-request-id` and `requestId`.

These changes only affect malformed/unauthorized-by-policy requests; valid mobile and admin requests keep the same status codes and success envelopes.

No breaking contract change was required. No mobile API endpoint was modified.

## 3. Endpoint Inventory (Post-Refactor)

### Health
- `GET /api/v1/health`

### Mobile & Shared (`/api/v1`)
- **Auth/Account:** `POST /auth/request-otp`, `POST /auth/verify-otp`, `POST /auth/refresh`, `POST /auth/logout`, `DELETE /account`
- **Users:** `GET /users/me`, `PATCH /users/me`
- **Farms:** `GET /farms`, `POST /farms`, `GET /farms/:farmId`, `PATCH /farms/:farmId`
- **Farm members:** `GET /farms/:farmId/members`, `POST /farms/:farmId/members`, `PATCH /farms/:farmId/members/:memberId/ponds`
- **Ponds:** `GET /farms/:farmId/ponds`, `POST /farms/:farmId/ponds`, `PATCH /ponds/:pondId`
- **Culture cycles:** `GET /ponds/:pondId/cycles`, `POST /ponds/:pondId/cycles`, `POST /cycles/:cycleId/close`
- **Species:** `GET /species`
- **Stocking:** `POST /cycles/:cycleId/stocking-events`, `POST /farms/:farmId/transfers`
- **Feed & inventory:** `GET /farms/:farmId/feed-products`, `POST /cycles/:cycleId/feed-logs`, `POST /farms/:farmId/feed-products`, `POST /farms/:farmId/feed-purchases`, `POST /farms/:farmId/inventory/adjust`
- **Monitoring:** `POST /cycles/:cycleId/water-logs`, `POST /cycles/:cycleId/mortality-logs`, `POST /cycles/:cycleId/growth-samples`
- **Finance:** `GET /farms/:farmId/expenses`, `POST /cycles/:cycleId/expenses`, `POST /expenses/:expenseId/void`, `POST /cycles/:cycleId/harvests`, `POST /harvests/:harvestId/sales`, `POST /sales/:saleId/payments`
- **Reports:** `GET /cycles/:cycleId/summary`, `GET /farms/:farmId/financial-summary`
- **Tasks:** `GET /farms/:farmId/tasks`, `POST /farms/:farmId/tasks`, `POST /tasks/:taskId/complete`
- **Subscriptions:** `GET /farms/:farmId/subscription`
- **Notifications:** `GET /notifications`, `POST /notifications/:notificationId/read`
- **Sync:** `POST /sync/push`, `GET /sync/pull`

### Admin (`/api/v1/admin/*`)
- **Auth:** `POST /auth/login`, `POST /auth/mfa/enroll`, `POST /auth/mfa/verify`, `GET /auth/me`, `GET /auth/sessions`, `DELETE /auth/sessions`, `POST /auth/logout`, `POST /auth/step-up`, `POST /auth/password/change`, `DELETE /auth/sessions/:sessionId`
- **Dashboard (`platform.dashboard.read` + domain read permissions):** `GET /dashboard/overview`, `/user-analytics`, `/farm-analytics`, `/subscription-analytics`, `/system-health`, `/recent-activities`
- **Users (`platform.users.read` / `platform.users.suspend` / `platform.users.restore` / `platform.users.deletion.review`):** `GET /users`, `GET /users/deletion-requests`, `POST /users/deletion-requests/:requestId/decision`, `PATCH /users/:userId/status`
- **Farms and support grants (`platform.farms.read` / `platform.support.grant.*` / `platform.support.inspect`):** `GET /farms`, `GET/POST /farms/:farmId/support-access-grants`, `POST /farms/:farmId/support-access-grants/:grantId/approve`, `POST /farms/:farmId/support-access-grants/:grantId/revoke`, `GET /farms/:farmId/support-inspect`
- **Subscriptions (`platform.subscriptions.read` / `platform.subscriptions.manage` / `platform.billing.read`):** `GET /subscriptions`, `GET /subscriptions/:farmId`, `GET /subscriptions/:farmId/events`, `PATCH /subscriptions/:farmId`
- **Content (`platform.content.read` / `platform.content.manage` / `platform.notifications.send`):** `GET/POST /content/species`, `GET/POST /content/announcements`, `GET/POST /content/campaigns`, `POST /content/campaigns/:campaignId/dispatch`
- **Support (`platform.support.tickets.*`):** `GET/POST /support/tickets`, `GET/PATCH /support/tickets/:ticketId`, `POST /support/tickets/:ticketId/messages`
- **Monitoring (`platform.monitoring.read`):** `GET /monitoring/overview?hours=1..168`
- **Configuration (`platform.config.read` / `platform.config.manage`):** `GET/PUT /configuration/flags`, `GET/PUT /configuration/settings`
- **Staff (`platform.staff.read` / `platform.staff.manage` / `platform.staff.roles.manage`):** `GET /staff`, `GET /staff/roles`, `POST /staff`, `PATCH /staff/:adminId/role`, `PATCH /staff/:adminId/status`
- **Audit logs (`platform.audit.read` / `platform.audit.details.read`):** `GET /audit-logs`
- **Backup (`platform.backup.read` / `platform.backup.manage`):** `GET /backup/status`, `GET /backup/history`, `POST /backup/trigger`

## 4. Compatibility Evidence

- `tests/01..04` (written against the pre-refactor API) pass unmodified after refactoring all 34 modules and after AB-02.
- New `tests/05-admin-management-api-contracts.test.ts` asserts the exact admin response keys and status codes (`window`, `metrics`, `tickets/total/page/pageSize`, `flag`, `configuration`, `history`, `backupRecord`, etc.).
- `tests/06-architecture-boundaries.test.ts` proves no route file performs Prisma/Zod/audit logic and enforces acyclic, domain-isolated module dependencies.
- `tests/07-dashboard-api-verification.test.ts` cross-checks dashboard KPIs and role restrictions.
- `tests/08-ab02-platform-architecture.test.ts` verifies the AB-02 error-path, correlation, telemetry, and configuration behavior.
- Mobile verification: `npx tsc --noEmit` passes and `node tests/run-tests.mjs` passes 13/13 suites (with the pre-existing non-failing `MODULE_TYPELESS_PACKAGE_JSON` warning).
