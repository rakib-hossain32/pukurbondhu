# PukurBondhu Admin Console - API Integration Audit

**Phase:** AF-01  
**Audit date:** 2026-12-18  
**Scope:** Every browser fetch, server-side backend call, BFF Route Handler, and verified backend admin API module

## 1. Executive Summary

The integration surface is narrow:

- **Browser `fetch` call sites:** 3 files (login, overview, logout).
- **BFF Route Handlers:** 6, all under `/api/admin/auth/*` and `/api/admin/dashboard`.
- **Live end-to-end modules:** authentication and overview only.
- **Static demo module:** `/support`.
- **Placeholder modules:** 11.
- **Backend modules without a frontend BFF/UI:** users, farms, subscriptions, content, support, monitoring, configuration, staff/roles, audit logs, backup.

The happy-path overview pipeline is backed by real PostgreSQL aggregates (Phase 12D PGlite 9/9 and live Neon 20/20), but role-based exposure fails: the BFF composes and returns financial, health, and activity data that restricted roles must not receive. The admin console therefore has a working data path but an unsafe authorization envelope.

## 2. Current Call-Site Inventory

### Browser-side fetch

| File | Call | Trigger | Error handling | Notes |
|---|---|---|---|---|
| `app/login/page.tsx` | `POST /api/admin/auth/login` | Sign-in form submit | Manual JSON parse, inline `role="alert"` | On MFA challenge stores `challengeToken` in React state; on success `router.replace(nextPath)` and `router.refresh()` |
| `app/login/page.tsx` | `POST /api/admin/auth/mfa/enroll` | First-time MFA enrollment button | Manual inline error | Sends `x-mfa-challenge-token`; renders `otpauthUri`, `secretBase32`, recovery codes |
| `app/login/page.tsx` | `POST /api/admin/auth/mfa/verify` | MFA verification submit | Manual inline error | Sends JSON `{ code }` plus `x-mfa-challenge-token`; sets session cookie through BFF |
| `features/overview/components/pukurbondhu-overview.tsx` | `GET /api/admin/dashboard?days=<n>` | Initial load, range change, refresh | Status-aware error state (401/403/generic), stale-request counter | `cache: "no-store"`, `credentials: "same-origin"`; no client timeout or abort of prior request |
| `components/layout/nav-user.tsx` | `POST /api/admin/auth/logout` | Sign-out menu action | Redirects to `/login` with `window.location.replace` | Does not inspect response before redirect |

### Server-side backend calls

| File | Upstream call(s) | Purpose |
|---|---|---|
| `lib/server/api-config.ts` | Builds `${PUKURBONDHU_API_ORIGIN}/api/v1/admin` | Shared origin configuration; default `http://localhost:4000`; server env only |
| `lib/server/backend-client.ts` | Single generic `fetch` helper | Bearer token, JSON, `cache: "no-store"`, 8-second `AbortController` timeout, normalized upstream errors (`BACKEND_ERROR`, `BACKEND_TIMEOUT`, `BACKEND_UNREACHABLE`); `callBackendWithSession` adds cookie session lookup |
| `components/layout/app-shell-wrapper.tsx` | `GET /auth/me` | Loads `AdminSessionSummary` for shell; returns `null` on any failure and still renders the shell |
| `server/admin-session.ts` | `/auth/login`, `/auth/mfa/enroll`, `/auth/mfa/verify`, `/auth/logout`, `/auth/me` | Auth BFF handlers; cookie attach/clear |
| `lib/server/dashboard-service.ts` | `/auth/me`, `/dashboard/overview`, `/dashboard/user-analytics`, `/dashboard/farm-analytics`, `/dashboard/subscription-analytics`, `/dashboard/system-health`, `/dashboard/recent-activities?limit=8`, optional `/farms?page=1&pageSize=5` | Parallel dashboard composition; only `/farms` is permission-gated |

### BFF Route Handlers

| Route | Method | Handler | Upstream | Session behavior |
|---|---|---|---|---|
| `/api/admin/auth/login` | POST | `handleLogin` | `/auth/login` | Challenge response returns `challengeToken` without cookie; non-MFA sets `pb_admin_session` |
| `/api/admin/auth/mfa/enroll` | POST | `handleMfaEnroll` | `/auth/mfa/enroll` | Requires `x-mfa-challenge-token`; no session cookie |
| `/api/admin/auth/mfa/verify` | POST | `handleMfaVerify` | `/auth/mfa/verify` | Requires challenge header and JSON code; sets cookie on success |
| `/api/admin/auth/me` | GET | `handleMe` | `/auth/me` | Reads cookie; clears cookie on upstream 401 |
| `/api/admin/auth/logout` | POST | `handleLogout` | `/auth/logout` | Calls upstream if session exists; always clears cookie |
| `/api/admin/dashboard` | GET | `handleDashboard` | 7 endpoints plus optional `/farms` | Returns 401 `NO_SESSION` without cookie; does not clear cookie on upstream 401 |

## 3. Verified Backend Admin API Capability Matrix

Base path: `/api/v1/admin`. "Frontend status" describes what exists in `admin/` today, not what should exist.

| Module | Verified backend capabilities | Verified gaps / risks | Frontend integration status |
|---|---|---|---|
| Authentication | `POST /auth/login`; `POST /auth/mfa/enroll`; `POST /auth/mfa/verify`; `GET /auth/me`; `GET /auth/sessions`; `POST /auth/logout`; `DELETE /auth/sessions/:sessionId` | `AUTH-11`/`12`/`13` High MFA token validation failures; `RBAC-POLICY-05` MFA not mandatory for SUPPORT_AGENT/CONTENT_MANAGER; no admin session-management UI | BFF for login, MFA enroll/verify, me, logout; sessions not wired |
| Dashboard | `GET /dashboard/overview`, `/user-analytics`, `/farm-analytics`, `/subscription-analytics`, `/system-health`, `/recent-activities` | All six are guarded only by `admin.dashboard.read`, causing `RBAC-POLICY-01`..`04` data exposure | Live `/` via BFF; permission envelope unsafe |
| Users | `GET /users` (`q`, `status`, `page`, `pageSize`, max 50); `GET /users/deletion-requests`; `POST /users/deletion-requests/:requestId/decision`; `PATCH /users/:userId/status` (`ACTIVE`/`SUSPENDED` + reason) | No user detail, verification, activity-history, or cross-user session-management endpoint; `PRIV-08` DELETED reactivation; deletion residual data `PRIV-07` and repeat EXECUTED `PRIV-09` | None; `/users` placeholder |
| Farms | `GET /farms` (`q`, `district`, `page`, `pageSize`, max 50; returns subscription plan/status); `POST /farms/:farmId/support-access-grants`; `GET /farms/:farmId/support-inspect` (permission + grant + `x-support-reason`, redacted) | Critical `API-04`/`API-05` SUPPORT_AGENT self-grant and inspect; `PRIV-03` subscription details exposed in farm registry; no farm detail/owner/member/verification/activity endpoint | None; `/farms` placeholder. Overview fetches `/farms?page=1&pageSize=5` only when `admin.farms.read` exists |
| Subscriptions | `GET /subscriptions` (latest 50; no query schema); `PATCH /subscriptions/:farmId` (`plan`, `status`, `endAt`, `monthlyPriceBdt`, `reason`) | No subscription-plan management, subscription history, payment, refund, or subscription-billing endpoint; `Payment` model is farm sale payments, not subscription billing | None; `/subscriptions` placeholder; overview consumes subscription analytics |
| Content | `GET/POST /content/species` (upsert by code; pH/DO reference thresholds, advisory notes/source, `isPublished`); `GET/POST /content/announcements` (bilingual, `isPublished`/`publishAt`); `GET/POST /content/campaigns`; `POST /content/campaigns/:campaignId/dispatch` | No feed categories, no dedicated water-quality reference endpoint, no announcement update/review/version history, no campaign scheduling write contract; `OPS-10` campaign targeting ignored; `API-21` repeated dispatch duplicates notifications | None; `/content` and `/notifications` placeholders |
| Support | `GET/POST /support/tickets`; `GET /support/tickets/:ticketId`; `PATCH /support/tickets/:ticketId` (`assignedAdminId`, `priority`, `status`, `csatScore`, `reason`); `POST /support/tickets/:ticketId/messages` (`body`, `isInternalNote`) | Contract is comparatively complete; support access logging and internal-note visibility must remain server-enforced; self-grant defect affects farm inspection used by support | None; `/support` renders static demo snapshot |
| Monitoring | `GET /monitoring/overview?hours=` (1-168, default 24) returning API latency/error rate, DB health, sync queue/failed sync list, backup status, storage usage, crash-free/ANR provider states | No background-jobs or system-error-list endpoint verified; external providers report `NOT_CONFIGURED` | None; `/monitoring` placeholder; overview uses `/dashboard/system-health` |
| Configuration | `GET/PUT /configuration/flags`; `GET/PUT /configuration/settings` (all `admin.config.manage`) | App configuration only; no operator preference/settings endpoint | None; `/configuration` placeholder |
| Staff & Roles | `GET /staff`; `GET /staff/roles`; `POST /staff`; `PATCH /staff/:adminId/role`; `PATCH /staff/:adminId/status` | All `admin.staff.manage` (SUPER_ADMIN only); fixed role catalog, no permission-editing endpoint; no staff-detail endpoint verified | None; `/admins` placeholder |
| Audit Logs | `GET /audit-logs` only; append-only with database immutability trigger | No separate security-events endpoint; security events are audit actions; dashboard activity bypasses `admin.audit.read` (`RBAC-POLICY-04`) | None; `/audit-logs` placeholder; overview pulls 8 recent activities |
| Backup | `GET /backup/status`; `GET /backup/history`; `POST /backup/trigger` | Provider reports `NOT_CONFIGURED`; requires `CLOUD_BACKUP_BUCKET`; no restore endpoint | None; `/backup` placeholder |

## 4. Current End-to-End Data Flow

```text
Efferd / Admin UI
  |
  +-- /login (client)
  |     -> /api/admin/auth/login | mfa/enroll | mfa/verify (BFF)
  |     -> backend /api/v1/admin/auth/*
  |     -> auth service + PostgreSQL
  |
  +-- / (console overview)
  |     -> (console)/layout.tsx (server)
  |          -> pb_admin_session cookie
  |          -> backend GET /auth/me
  |     -> PukurBondhuOverview (client)
  |          -> GET /api/admin/dashboard?days=N (BFF)
  |               -> cookie session
  |               -> backend /auth/me + 6 /dashboard/* endpoints in parallel
  |               -> optional GET /farms when admin.farms.read exists
  |               -> PostgreSQL aggregates
  |               -> composed DashboardViewModel returned to browser
  |
  +-- /support
  |     -> getSupportSnapshot() static TypeScript data
  |     -> NO BFF / NO backend / NO PostgreSQL
  |
  +-- 11 other console modules
        -> ModulePlaceholder static text
        -> NO BFF / NO backend / NO PostgreSQL
```

## 5. Verified Phase 12D Integration Evidence

Phase 12D executed against the existing codebase on 2026-12-18. AF-01 did not rerun the live backend suites; these are the recorded upstream verification results used as dependencies.

| Verification | Result | Interpretation |
|---|---|---|
| Automated Phase 12D audit | **237 checks: 219 passed, 18 failed** (2 Critical, 7 High, 9 Medium) | Acceptance denied; security defects remain |
| PGlite dashboard integration | **9/9 passed** | Dashboard composition works against deterministic local database data |
| Live Neon dashboard verification | **20/20 passed** | Live overview values are backed by actual PostgreSQL records on the happy path |
| Headless E2E verification | **40/40 passed** | Auth/overview presentation and existing shell flows work as tested |
| Live BFF role check (CONTENT_MANAGER) | **8/14 passed; 6 exposure failures** | The BFF forwards restricted data to a role that should not receive it |
| Backend validation | Typecheck, lint, Prisma validate, build, `npm test` (15 files / 35 tests) passed | Existing defects are policy/contract gaps, not compilation failures |

The overview's data-match claim is therefore supported for authorized happy-path data, but not for role isolation: the data is real but exposed too broadly.

## 6. Integration Gaps and Findings

| ID | Priority | Finding | Evidence | Impact | Recommendation |
|---|---|---|---|---|---|
| AF-I-01 | **P0** | Dashboard BFF returns restricted financial, health, and audit activity data to roles without corresponding permissions. | `dashboard-service.ts` unconditional calls; `RBAC-POLICY-01`..`04`; live BFF 8/14. | Role-level confidentiality failure through the admin UI. | Fix backend guards and permission-gate BFF composition; return 403 or omit sections for unauthorized roles. |
| AF-I-02 | **P0** | Critical/High upstream API defects affect console workflows. | `API-04`/`05`, `AUTH-11`..`13`, `PRIV-08`, `PRIV-03`. | Support/farm access, MFA, account restoration, and farm registry cannot be safely exposed. | Close Phase 12D blockers and rerun the full suite before building affected UIs. |
| AF-I-03 | **P1** | Only 6 BFF handlers exist; 11 modules have no API integration. | Route inventory; no operation handlers under `app/api/admin`. | Admin console cannot perform user, farm, subscription, content, support, monitoring, config, staff, audit, or backup operations. | Add typed BFF handlers per verified feature, starting with modules whose backend contracts are ready. |
| AF-I-04 | **P1** | `/support` uses static demo data despite existing backend support endpoints. | `app/(console)/support/page.tsx` calls `getSupportSnapshot()`. | Staff cannot view or action real tickets from the console. | Replace demo snapshot with paginated live support services and detail route. |
| AF-I-05 | **P1** | Several product requirements have no backend endpoint at all. | Missing user detail/verification/activity, farm detail/owners/members/verification/activity, subscription plans/payments/refunds/history, feed/education/content versioning, notification templates/delivery, jobs/system errors, operator settings. | Frontend work cannot complete these areas without backend design; mock UIs would be misleading. | Split roadmap into "backend ready" and "backend dependency required"; do not invent contracts. |
| AF-I-06 | **P2** | Browser calls use ad hoc fetch with no timeout, cancellation, or shared error model. | `login/page.tsx`, `pukurbondhu-overview.tsx`, `nav-user.tsx`; no shared client module. | Inconsistent errors and duplicated logic as modules grow; stale network requests can linger. | Adopt the target client and service architecture; add AbortController/timeouts and normalized errors. |
| AF-I-07 | **P2** | Duplicate `/auth/me` call and unoptimized dashboard fan-out. | Layout and `dashboard-service.ts` both call `/auth/me`; 6 dashboard calls always run. | Extra latency and backend load for every overview load and range change. | Reuse session summary or consolidate endpoint calls; fetch only datasets allowed and needed. |
| AF-I-08 | **P2** | 401 handling is inconsistent across BFF routes. | `/api/admin/auth/me` clears cookie on upstream 401; `/api/admin/dashboard` returns the error without clearing cookie. | Expired/revoked sessions can remain as stale cookies and produce repeated failures. | Centralize session invalidation in a shared server helper used by all protected BFF handlers. |
| AF-I-09 | **P2** | No runtime request/response validation at BFF boundaries. | Manual `if` checks for email/password/code only; no Zod schemas. | Invalid payloads and contract drift can cause inconsistent 400/500 behavior. | Add shared Zod schemas and consistent field-error serialization. |
| AF-I-10 | **P3** | Backend integration evidence is not automated in the admin repository. | No admin tests; Phase 12D evidence lives in backend/manual scripts and docs. | Future frontend changes can silently break integration. | Add admin integration/E2E tests covering BFF and role visibility. |

## 7. Integration Acceptance Criteria

The integration layer is acceptable for production only when:

1. All Phase 12D Critical/High defects are fixed and verified.
2. Dashboard endpoints and BFF composition enforce each section's permission server-side.
3. Every implemented page has a verified endpoint and a matching BFF/service contract.
4. 401 responses invalidate session state consistently; 403 renders permission-denied state.
5. No admin operation relies on client-only permission checks.
6. Dashboard values are reconciled against PostgreSQL in an automated integration check.
7. No production page renders demo data or a placeholder as if it were live.
