# PukurBondhu - API Contract and OpenAPI Audit

**Phase:** AB-01 (Principal Backend Architecture and Admin API Audit)
**Audit date:** 2026-12-18
**Scope:** Admin API design standards, request/response contracts, pagination, errors, idempotency, rate limits, timeouts, and documentation
**Mode:** Read-only audit. No mobile contract was changed and no endpoint was invented.

## 1. Executive Verdict

The Admin API has a **recognizable REST foundation** under `/api/v1/admin`, with Zod validation, DTOs, request IDs, a central error handler, and a human-written contract in `docs/implementation/admin-console/ADMIN_API_CONTRACT.md`. It is **not contract-governed or production-ready**:

- No OpenAPI/Swagger specification file or documentation route exists.
- The manual contract is not machine-validated and does not prevent drift from implementation.
- Pagination is inconsistent across four patterns; sorting is absent; several lists are fixed at 50 rows.
- Malformed JSON and oversized payloads return 500 instead of 400/413 (`API-17`/`API-18`); CORS rejection is not mapped precisely.
- Admin writes have no idempotency mechanism; repeated campaign dispatch and terminal deletion decisions are defective (`API-21`, `PRIV-09`).
- There is no server request/query timeout policy.
- Rate limiting is in-memory with no shared store or `trust proxy`.
- Some endpoints use action-style `POST` or collection-level `PUT` for single-key upserts without a documented contract convention.
- Dashboard validation is intentionally lenient (`z.record`) and monitoring clamps invalid input silently, while other endpoints return 422.

## 2. Design Standards Assessment

| Standard | Classification | Verified behavior | Gap |
|---|---|---|---|
| API versioning | `IMPLEMENTED AND VERIFIED` | All routes are under `/api/v1`; Admin under `/api/v1/admin` | No deprecation/sunset policy, version header, or compatibility matrix beyond `v1` |
| HTTP methods | `PARTIALLY IMPLEMENTED` | CRUD mostly uses GET/POST/PATCH/DELETE; creates return 201 | Action endpoints (`POST /campaigns/:id/dispatch`, `POST /backup/trigger`, `POST /deletion-requests/:id/decision`) and collection `PUT /flags`/`PUT /settings` upserting one key need documented conventions |
| Resource naming | `PARTIALLY IMPLEMENTED` | Plural resources and kebab-case paths are mostly consistent | Mixed action/resource style; `recent-activities` is an RPC-like view; no canonical naming guide |
| Request validation | `PARTIALLY IMPLEMENTED` | Zod body/query/param validation returns 422 with field errors | Dashboard uses `z.record(z.string(), z.unknown())`; monitoring silently normalizes invalid values; UUID validation is inconsistent in places |
| Response contracts | `PARTIALLY IMPLEMENTED` | DTOs/mappers prevent most raw Prisma leakage; `requestId` is generally included | No single success envelope; lists use different keys (`users`, `farms`, `logs`, `tickets`, `history`); some endpoints return arrays directly inside varying wrappers |
| DTO-based boundaries | `IMPLEMENTED AND VERIFIED` | Admin modules define DTOs/mappers; services map entities | `recent-activities` exposes full audit DTO including before/after; audit DTO is intentionally broad |
| Pagination | `PARTIALLY IMPLEMENTED` | Users/farms use `page/pageSize` max 50; support/audit max 100; `limit` used for recent activities | Fixed `take: 50` on subscriptions/announcements/campaigns/backup/deletion requests; no cursor pagination or `totalPages` consistently |
| Filtering | `PARTIALLY IMPLEMENTED` | Users status/name, farms q/district, support status, audit action/targetType/result | No date filters, targetId/actor/requestId filters, subscription filters, or farm verification/owner filters |
| Sorting | `MISSING` | No sort query parameters found | Ordering is hardcoded (mostly `createdAt desc` or `updatedAt desc`) |
| Error formats | `PARTIALLY IMPLEMENTED` | `AppError`, Zod, Prisma P2002/P2003/P2023/P2025, audit immutability mapped in `error-handler.ts` | Malformed JSON -> 500 (`API-17`), oversized JSON -> 500 (`API-18`), CORS rejection -> generic error; no published error-code catalogue |
| Request IDs | `IMPLEMENTED AND VERIFIED` | `x-request-id` accepted or UUID generated; response header and `requestId` field | Caller-supplied value is trusted without charset/length validation; async metric/audit correlation is manual |
| Idempotency | `PARTIALLY IMPLEMENTED` | `runWithIdempotency` exists for mobile expenses/feed/farms | No Admin idempotency; repeat dispatch and terminal deletion decisions cause duplicate effects/audit |
| Rate limiting | `PARTIALLY IMPLEMENTED` | General 180/min; Admin auth 15/15min; mobile OTP 10/10min (`rate-limiter.ts`) | In-memory per process; no shared store; no `trust proxy`; no sensitive Admin mutation-specific limits |
| Timeout handling | `MISSING` | No server/body/query timeout configuration | Expensive analytics and slow clients can hold resources |
| API documentation | `PARTIALLY IMPLEMENTED` | Manual `ADMIN_API_CONTRACT.md` and implementation reports exist | No OpenAPI/Swagger, no generated client, no contract tests, no live docs route |
| Mobile contract preservation | `IMPLEMENTED AND VERIFIED` | AB-01 made no mobile API or mobile app changes | Future refactors must preserve mobile `/api/v1` contracts |

## 3. Route Convention Audit

### 3.1 Versioning and Namespace

- Mobile/shared APIs: `/api/v1/*`.
- Admin APIs: `/api/v1/admin/*`, mounted in `backend/src/app.ts:85-96`.
- Health: `GET /api/v1/health`.
- This is consistent for `v1`. A written deprecation/compatibility policy is still needed before external consumers depend on the Admin API.

### 3.2 Methods and Paths

Examples requiring a documented convention:

- `POST /api/v1/admin/content/campaigns/:campaignId/dispatch` — action endpoint, not resource creation.
- `POST /api/v1/admin/backup/trigger` — action endpoint.
- `POST /api/v1/admin/users/deletion-requests/:requestId/decision` — workflow transition.
- `PUT /api/v1/admin/configuration/flags` and `PUT /api/v1/admin/configuration/settings` — collection path, but body contains `key` and upserts a single item. A resource path such as `/flags/:key` or `PATCH` semantics would be clearer.
- `POST /api/v1/admin/farms/:farmId/support-access-grants` — creation under a farm resource; good once approval/revoke lifecycle is modeled.

### 3.3 Response Envelope Examples

Observed success shapes include:

- `{ users, total, page, pageSize, requestId }`
- `{ farms, total, page, pageSize, requestId }`
- `{ logs, total, page, pageSize, requestId }`
- `{ tickets, total, page, pageSize, requestId }`
- `{ subscriptions, requestId }` (fixed 50, no pagination metadata)
- `{ species, requestId }` / `{ announcement, requestId }` / `{ campaign, requestId }`
- `{ success: true, requestId }` for logout/session revoke
- `{ flag, requestId }` / `{ configuration, requestId }`
- `{ ...result, requestId }` for dashboard and monitoring

The common requirement is `requestId`; there is no standard success envelope or list metadata contract. A target contract should define reusable `ItemResponse<T>`, `ListResponse<T>`, `PageMeta`, and `ErrorEnvelope` schemas.

## 4. Error Handling Audit

Reference: `backend/src/common/middleware/error-handler.ts`, `backend/src/app.ts:115-123`.

Verified behavior:

- `AppError` -> its status/code/message, optional `fieldErrors`/`details`, `requestId`.
- `ZodError` -> 422 `VALIDATION_ERROR` with field map.
- Prisma `P2002` -> 409 `UNIQUE_CONFLICT`; `P2003`/`P2025` -> 404 `REFERENCE_NOT_FOUND`; `P2023` -> 422 `INVALID_IDENTIFIER`.
- Audit immutability message -> 403 `AUDIT_IMMUTABLE`.
- Unknown errors -> logged and 500 `INTERNAL_ERROR` with generic message.
- Unmatched route -> 404 `ROUTE_NOT_FOUND` (`app.ts:115-122`).

Defects:

- Body-parser `SyntaxError` (malformed JSON) is not handled -> 500 instead of 400 `INVALID_JSON` (`API-17`).
- Body-parser `entity.too.large` (>1 MB) is not handled -> 500 instead of 413 `PAYLOAD_TOO_LARGE` (`API-18`).
- CORS callback errors are passed to the generic handler -> 500 rather than a controlled 403/400 error with CORS context.
- No published list of stable error codes/statuses or retryability metadata.

## 5. Pagination, Filtering, and Sorting

| Resource | Current query contract | Ordering | Gap |
|---|---|---|---|
| Users | `q`, `status`, `page`, `pageSize` max 50 default 20 | `createdAt desc` | No sort, date/role/farm filters; search display names only |
| Farms | `q`, `district`, `page`, `pageSize` max 50 default 20 | `createdAt desc` | No status filter; no owner/subscription/verification filters |
| Support tickets | `status`, `page`, `pageSize` max 100 default 50 | likely `createdAt desc` | No assignee/priority/date/SLA filters; no sort |
| Audit logs | `action`, `targetType`, `result`, `page`, `pageSize` max 100 default 25 | `createdAt desc` | No `targetId`, actor, date range, requestId, farm/tenant; no sort |
| Subscriptions | None | `updatedAt desc`, fixed 50 | No pagination/search/filter |
| Deletion requests | None | `requestedAt desc`, fixed 50 | No pagination/status filter |
| Announcements/campaigns | None | fixed 50 | No pagination/status/date filters |
| Backup history | None | fixed 50 | No pagination/date/status filters |
| Recent activities | `limit` 1..50 default 10 | `createdAt desc` | No cursor, no date filter |
| Monitoring | `hours` 1..168 | n/a | No route-level paging for failed sync beyond top 25 |

Mobile shared `PaginationQuerySchema` (`backend/src/common/dto/api-response.ts:6-11`) uses `limit` max 100, not `page/pageSize`, adding a third pagination convention across the backend.

## 6. Idempotency, Rate Limiting, and Timeouts

### 6.1 Idempotency

- `runWithIdempotency` (`backend/src/common/middleware/idempotency.ts`) hashes the request payload, stores `IdempotencyRecord`, replays a prior response, and returns 409 on hash mismatch.
- Verified usage is limited to mobile `expenses`, `feed`, and `farms` routes. No Admin route uses idempotency.
- There is no expiry/cleanup for `IdempotencyRecord`.
- Verified Admin duplicate risks:
  - `POST /content/campaigns/:campaignId/dispatch` creates duplicate notifications on repeat (`API-21`).
  - `POST /users/deletion-requests/:requestId/decision` accepts repeated `EXECUTED` and writes duplicate audit (`PRIV-09`).
  - No `Idempotency-Key` handling or natural idempotency guard for grant creation, backup trigger, or support ticket creation.

Target: support `Idempotency-Key` on all non-idempotent Admin mutations, with bounded TTL, actor+route+key scoping, payload hash conflict detection, and state-machine checks (for example, only one terminal deletion decision, campaign dispatch transition).

### 6.2 Rate Limiting

Current limits (`backend/src/common/middleware/rate-limiter.ts`):

| Limiter | Window | Production max | Test max | Scope |
|---|---|---:|---:|---|
| `adminAuthRateLimiter` | 15 min | 15 | 60 | Admin login/MFA enroll/verify |
| `mobileOtpRateLimiter` | 10 min | 10 | 50 | Mobile OTP |
| `apiGeneralRateLimiter` | 1 min | 180 | 500 | All `/api/v1` |

Gaps: in-memory store per process; no `trust proxy`; no separate limits for expensive analytics, exports, or sensitive Admin mutations; no account-level/device-level throttling beyond login lockout; no `Retry-After` policy documented.

### 6.3 Timeout Handling

- No `server.headersTimeout`, `server.requestTimeout`, or socket timeout configuration in `backend/src/server.ts`.
- No route/query timeout or `statement_timeout` policy in Prisma/repository calls.
- No maximum span enforcement on dashboard `from`/`to` or analytics queries.
- Graceful shutdown has no forced-exit deadline; a stuck connection can delay `server.close`.

## 7. Manual Contract vs OpenAPI

### 7.1 Existing Manual Contract

`docs/implementation/admin-console/ADMIN_API_CONTRACT.md` (Phase 12B) documents base URL, auth, common conventions, and module endpoints. It is useful human documentation but:

- Is not machine-readable and cannot generate clients or validate responses.
- Does not define a complete schema/component library, permission extension, or error catalogue.
- Is not enforced by tests; known defects (MFA token type, support self-grant, dashboard permission leakage, JSON parser errors, duplicate dispatch) contradict the intended contract.
- Does not cover future required domains (billing, verification, details, templates, jobs, etc.).
- Is stored separately from route definitions and can drift.

### 7.2 Verified Absence of OpenAPI

- `rg --files` found no `openapi.yaml`, `openapi.json`, Swagger spec, or generated API docs.
- `backend/src/app.ts` has no Swagger UI or `/docs` route.
- `backend/package.json` has no OpenAPI generation/validation dependency or script.

### 7.3 Target OpenAPI Structure

Proposed location: `backend/openapi/admin-v1.yaml` (or `docs/api/openapi-admin-v1.yaml`), OpenAPI 3.1, generated/maintained from explicit contracts and validated in CI.

Recommended structure:

```text
openapi: 3.1.0
info: PukurBondhu Admin API v1
servers: [production, staging, local]
security: bearerAuth (admin_access JWT)
tags: Auth, Dashboard, Users, Farms, Subscriptions, Billing, Content,
      Notifications, Support, Monitoring, Configuration, Staff, Audit, Backup
paths: exact 48 current Admin routes, plus approved future routes only
components:
  securitySchemes: bearerAuth
  schemas: ErrorEnvelope, FieldErrors, PageMeta, AdminProfile,
           UserSummary, UserDetail, FarmSummary, FarmDetail,
           Subscription, BillingRecord, Ticket, AuditEvent, ...
  parameters: page, pageSize, cursor, sort, dateFrom, dateTo
  responses: 400, 401, 403, 404, 409, 413, 422, 429, 500
```

Each operation should include `operationId`, summary, permission extension (for example `x-required-permission`), request schema, response schema, error responses, and examples. CI should run an OpenAPI linter and contract tests against Zod/DTO schemas; the Admin frontend may generate typed clients only after the spec is stable.

## 8. Findings

| ID | Priority | Finding | Evidence | Required action |
|---|---|---|---|---|
| `AB-API-01` | P1 | No OpenAPI/Swagger specification | `rg --files`; `app.ts` | Add OpenAPI 3.1 spec, lint/contract tests, docs route or published artifact |
| `AB-API-02` | P1 | Malformed and oversized JSON return 500 | `error-handler.ts`; `API-17`/`API-18` | Map parser errors to 400 `INVALID_JSON` and 413 `PAYLOAD_TOO_LARGE` |
| `AB-API-03` | P1 | No Admin idempotency; duplicate dispatch/terminal deletion | `idempotency.ts`; `content.service.ts`; `users.service.ts`; `API-21`/`PRIV-09` | Add `Idempotency-Key` and state-machine guards |
| `AB-API-04` | P2 | Inconsistent pagination schemes and fixed 50-row lists | User/farm/support/audit validations; subscription/content/backup repositories | Standardize page/cursor contract and add pagination metadata |
| `AB-API-05` | P2 | No sorting parameters | Route validations | Add bounded sort allowlists |
| `AB-API-06` | P2 | Inconsistent success envelopes and list keys | Controllers | Define shared `ItemResponse`/`ListResponse` schemas in OpenAPI |
| `AB-API-07` | P2 | No request/query timeout policy | `server.ts`; Prisma usage | Configure server timeouts, statement timeout, query limits |
| `AB-API-08` | P2 | In-memory rate limiter, no shared store/trust proxy | `rate-limiter.ts`; `app.ts` | Configure trusted proxy and distributed store; add sensitive-route limits |
| `AB-API-09` | P2 | Manual contract is unvalidated and has drifted from behavior | `ADMIN_API_CONTRACT.md`; known defects | Treat OpenAPI as source of truth and run contract tests |
| `AB-API-10` | P2 | Action endpoints and collection-level PUT upserts lack documented convention | `content.routes.ts`, `backup.routes.ts`, `configuration.routes.ts` | Document action/upsert conventions or normalize paths in v2 |
| `AB-API-11` | P2 | Caller-supplied `x-request-id` accepted without format/length validation | `request-context.ts:11-16` | Validate charset/length and generate server ID when invalid |
| `AB-API-12` | P2 | Lenient dashboard and monitoring validation inconsistent with 422 contract | `dashboard.validation.ts`; `monitoring.validation.ts` | Validate strictly or explicitly document legacy coercion |
| `AB-API-13` | P2 | No published error-code catalogue or retryability metadata | `error-handler.ts` | Document stable error codes, status, and retry semantics |
| `AB-API-14` | P3 | No conditional requests/ETag/cache headers for read APIs | Controllers | Add only where freshness requirements justify |

## 9. Requirement Classification

| Requirement | Classification |
|---|---|
| Consistent API versioning | `IMPLEMENTED AND VERIFIED` (v1 prefix; deprecation policy missing) |
| HTTP methods | `PARTIALLY IMPLEMENTED` |
| Resource naming | `PARTIALLY IMPLEMENTED` |
| Request validation | `PARTIALLY IMPLEMENTED` |
| Response contracts | `PARTIALLY IMPLEMENTED` |
| DTO-based API boundaries | `IMPLEMENTED AND VERIFIED` |
| Pagination | `PARTIALLY IMPLEMENTED` |
| Filtering | `PARTIALLY IMPLEMENTED` |
| Sorting | `MISSING` |
| Error formats | `PARTIALLY IMPLEMENTED` |
| Request IDs | `IMPLEMENTED AND VERIFIED` |
| Idempotency | `PARTIALLY IMPLEMENTED` |
| Rate limiting | `PARTIALLY IMPLEMENTED` |
| Timeout handling | `MISSING` |
| API documentation / OpenAPI | `PARTIALLY IMPLEMENTED` (manual only; OpenAPI `MISSING`) |
| Do not silently change mobile API contracts | `IMPLEMENTED AND VERIFIED` (no mobile changes in AB-01) |

## 10. Release Decision

The Admin API is **not contract-complete**. Close `AB-API-01` through `AB-API-03` before frontend integration hardens, then standardize pagination, error envelopes, timeouts, rate limits, and contract tests. No mobile contract should be changed as part of Admin API remediation.


