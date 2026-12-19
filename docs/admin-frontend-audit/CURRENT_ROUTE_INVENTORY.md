# PukurBondhu Admin Console - Current Route Inventory

**Phase:** AF-01  
**Audit date:** 2026-12-18  
**Scope:** All pages, layouts, loading/error files, and Route Handlers under `admin/src/app/`

## 1. Summary

- **Application pages:** 14
- **Live backend-integrated pages:** 2 (`/login` and `/`)
- **Static demo pages:** 1 (`/support`)
- **Placeholder pages:** 11 (`ModulePlaceholder`)
- **BFF Route Handlers:** 6 (auth and dashboard only)
- **Route-level `loading.tsx`:** 1 (`(console)/loading.tsx`)
- **Route-level `error.tsx` / `global-error.tsx` / custom `not-found.tsx`:** 0
- **Detail routes:** 0
- **Server Actions:** 0

## 2. App Router Tree

```text
admin/src/app/
  layout.tsx                                  root layout, fonts, TooltipProvider
  globals.css
  favicon.ico
  login/
    layout.tsx
    page.tsx                                  CLIENT, live auth BFF
  (console)/
    layout.tsx                                SERVER, AdminShellFrame + Suspense
    loading.tsx                               DashboardSkeleton
    page.tsx                                  SERVER wrapper -> CLIENT PukurBondhuOverview
    support/page.tsx                          SERVER, static demo snapshot
    users/page.tsx                            SERVER, ModulePlaceholder
    farms/page.tsx                            SERVER, ModulePlaceholder
    subscriptions/page.tsx                    SERVER, ModulePlaceholder
    content/page.tsx                          SERVER, ModulePlaceholder
    notifications/page.tsx                    SERVER, ModulePlaceholder
    monitoring/page.tsx                       SERVER, ModulePlaceholder
    configuration/page.tsx                    SERVER, ModulePlaceholder
    admins/page.tsx                           SERVER, ModulePlaceholder
    audit-logs/page.tsx                       SERVER, ModulePlaceholder
    backup/page.tsx                           SERVER, ModulePlaceholder
    settings/page.tsx                         SERVER, ModulePlaceholder
  api/admin/
    auth/login/route.ts                       POST
    auth/logout/route.ts                      POST
    auth/me/route.ts                          GET
    auth/mfa/enroll/route.ts                  POST
    auth/mfa/verify/route.ts                  POST
    dashboard/route.ts                        GET
```

No dynamic route segments (`[id]`) exist.

## 3. Page Inventory

All console pages share one server shell. `components/layout/app-shell-wrapper.tsx` reads the `pb_admin_session` cookie and calls backend `/auth/me`; when the session is missing or invalid, it passes `admin = null` and still renders the shell. It does not redirect. The 11 placeholder pages are static and make no API request.

| Route | File | Rendering | Data source | Auth / permission behavior | State | Notes |
|---|---|---|---|---|---|---|
| `/login` | `app/login/page.tsx` | Client (`LoginForm` wrapped in Suspense) | BFF `/api/admin/auth/login`, `/mfa/enroll`, `/mfa/verify` | Public; sanitized `next` redirect after login/MFA | **Live auth** | Email/password, MFA challenge, first-time MFA enrollment display, manual busy/error states |
| `/` | `app/(console)/page.tsx` + `features/overview/components/pukurbondhu-overview.tsx` | Server page + large client feature | Browser fetch to BFF `/api/admin/dashboard?days=N` -> 7 dashboard endpoints plus optional `/farms` | No server redirect; BFF returns 401/403; UI hides export without `admin.dashboard.read` and recent farms without `admin.farms.read` | **Live, permission exposure risk** | URL `days` drives range; client export; skeleton and 401/403/generic error states |
| `/support` | `app/(console)/support/page.tsx` | Server page rendering static demo view | `services/support-service.ts` snapshot | No backend call; no permission check | **Static demo** | Shows `DemoDataNotice`; charts/tickets/team widgets use hardcoded demo data |
| `/users` | `app/(console)/users/page.tsx` | Server | `services/modules-service.ts` placeholder spec | No backend call or role check | **Placeholder** | Directory, detail, verification, suspension, deletion workflows absent |
| `/farms` | `app/(console)/farms/page.tsx` | Server | placeholder spec | No backend call or role check | **Placeholder** | Farm directory/detail/verification/support inspection absent |
| `/subscriptions` | `app/(console)/subscriptions/page.tsx` | Server | placeholder spec | No backend call or role check | **Placeholder** | Plans, billing history, payments, refunds, analytics absent |
| `/content` | `app/(console)/content/page.tsx` | Server | placeholder spec | No backend call or role check | **Placeholder** | Species/feed/water-quality/education/publishing/versioning absent |
| `/notifications` | `app/(console)/notifications/page.tsx` | Server | placeholder spec | No backend call or role check | **Placeholder** | Templates, targeting, broadcast, scheduling, delivery history absent |
| `/monitoring` | `app/(console)/monitoring/page.tsx` | Server | placeholder spec | No backend call or role check | **Placeholder** | API health, errors, jobs, sync, storage views absent |
| `/configuration` | `app/(console)/configuration/page.tsx` | Server | placeholder spec | No backend call or role check | **Placeholder** | Feature flags/settings UI absent |
| `/admins` | `app/(console)/admins/page.tsx` | Server | placeholder spec | No backend call or role check | **Placeholder** | Staff, roles, role assignment, status management absent |
| `/audit-logs` | `app/(console)/audit-logs/page.tsx` | Server | placeholder spec | No backend call or role check | **Placeholder** | Immutable audit history UI absent |
| `/backup` | `app/(console)/backup/page.tsx` | Server | placeholder spec | No backend call or role check | **Placeholder** | Backup status/history/trigger UI absent |
| `/settings` | `app/(console)/settings/page.tsx` | Server | placeholder spec | No backend call or role check | **Placeholder** | No operator-preference backend endpoint exists; must not be mocked |

## 4. BFF Route Handler Inventory

Base backend URL: `${PUKURBONDHU_API_ORIGIN}/api/v1/admin`. All handlers are dynamic Route Handlers under `app/api/admin/`.

| Frontend Route | Method | Server handler | Upstream path | Session / cookie behavior | Notes |
|---|---|---|---|---|---|
| `/api/admin/auth/login` | POST | `server/admin-session.ts` `handleLogin` | `/auth/login` | Sets `pb_admin_session` only when MFA is not required | Forwards manual email/password body; returns `challengeToken` for MFA without setting session cookie |
| `/api/admin/auth/mfa/enroll` | POST | `handleMfaEnroll` | `/auth/mfa/enroll` | Uses `x-mfa-challenge-token` header; no session cookie | Token is supplied by login challenge in browser memory |
| `/api/admin/auth/mfa/verify` | POST | `handleMfaVerify` | `/auth/mfa/verify` | Uses `x-mfa-challenge-token`; sets `pb_admin_session` on success | Manual `code` body validation only |
| `/api/admin/auth/me` | GET | `handleMe` | `/auth/me` | Reads cookie; clears cookie when upstream returns 401 | Used by shell; not called by login page |
| `/api/admin/auth/logout` | POST | `handleLogout` | `/auth/logout` (when session exists) | Always clears cookie after attempting upstream logout | Upstream logout result is ignored after await; cookie is cleared regardless |
| `/api/admin/dashboard` | GET | `server/dashboard.ts` `handleDashboard` | `/auth/me`, 6 `/dashboard/*` endpoints, optional `/farms` | Returns 401 `NO_SESSION` when cookie absent; does not clear cookie on upstream 401 | Composes dashboard view model; all permission-gating is in `dashboard-service.ts` and currently incomplete |

There are **no BFF handlers** for users, farms, subscriptions, content, notifications, support, monitoring, configuration, staff, audit logs, or backups.

## 5. Layout, Loading, and Error File Inventory

| File | Exists | Purpose / limitation |
|---|---|---|
| `app/layout.tsx` | Yes | Root HTML, local fonts, metadata, `TooltipProvider`; metadata has no admin `noindex` directive |
| `app/login/layout.tsx` | Yes | Login route layout |
| `app/(console)/layout.tsx` | Yes | Suspense-wrapped server `AdminShellFrame`; no auth redirect |
| `app/(console)/loading.tsx` | Yes | One `DashboardSkeleton` used for every console route |
| `app/login/loading.tsx` | No | No route-specific login loading file |
| Any `error.tsx` | No | No route or segment error boundary |
| `app/global-error.tsx` | No | Relies on framework fallback |
| `app/not-found.tsx` | No | Uses generated `/_not-found` |
| `app/(console)/<module>/loading.tsx` | No | No per-module skeleton |

`Suspense` appears only in:

- `app/(console)/layout.tsx` for the shell;
- `app/(console)/page.tsx` for the overview wrapper;
- `app/login/page.tsx` for `useSearchParams`.

## 6. Missing Routes and Boundaries

The following are required by the AF-01 product brief but are not implemented. Proposed route shapes are suggestions, not existing routes.

### User Management

- User detail route (for example `/users/[userId]`) with status, verification, linked farms, and activity history.
- Account suspension/restoration workflow with reason and confirmation.
- PDPA deletion request review workflow (`GET /users/deletion-requests`, decision endpoint exists).
- Session management route/section; backend `GET /auth/sessions` lists the caller's sessions and `DELETE /auth/sessions/:sessionId` supports self or `admin.staff.manage`, but no cross-user session list endpoint or frontend UI is verified.
- User verification and user activity-history backend endpoints are not present in the verified admin API; these require backend work.

### Farm Management

- Farm detail route (for example `/farms/[farmId]`) with owner/member, ponds, status, verification, and operational information.
- Farm support-access grant/inspection workflow; backend endpoints exist but are blocked by Critical `API-04`/`API-05`.
- Farm activity and verification backend endpoints are not present.

### Subscription & Billing

- Subscription list/detail and history views.
- Subscription plan management and subscription configuration screens; no verified admin plan/configuration endpoints exist.
- Payment records, refunds, and billing analytics; no verified subscription billing endpoints exist (the Prisma `Payment` model is for farm sales payments, not subscription billing).

### Aquaculture Content

- Species edit/detail workflow using `/content/species`.
- Feed categories, water-quality references, educational content, expert-review workflow, and content version history; no verified endpoints exist for these.
- Announcement/campaign UI; backend endpoints exist, with known Medium defects `OPS-10` (targeting ignored) and `API-21` (duplicate dispatch) to resolve first.

### Notifications

- Notification templates, target audience builder, broadcast composer, scheduled queue, delivery status, and history screens.
- No verified template/scheduling/delivery endpoints exist; campaign endpoints cover only part of the requirement.

### Customer Support

- Ticket list and detail route (for example `/support/[ticketId]`).
- Assignment, priority, status, internal notes, response history, and CSAT workflow using existing `/support/tickets` endpoints.
- Current `/support` is static demo data only.

### Platform Monitoring

- Monitoring overview wired to `/monitoring/overview`.
- System error list and background-job endpoints are not present in the verified admin API; only monitoring overview telemetry exists.

### Administration & Security

- Staff/detail/role/status screens using `/staff` endpoints.
- Security-event view (security events are recorded as audit actions; no separate endpoint was verified).
- Operator settings/preferences: no backend endpoint exists.
- Audit-log detail/filter view using `GET /audit-logs`.
- Backup history/status/trigger view using `/backup/*`; cloud backup provider is currently `NOT_CONFIGURED`.

### Global

- `error.tsx`, `global-error.tsx`, `not-found.tsx`, and per-route loading files.
- Detail routes and authenticated route protection.

## 7. Route-Level Acceptance Rule

No route may be treated as complete until it has a feature-specific page, verified backend contract, server-enforced authorization, loading/error/empty/permission states, and—where relevant—search, filtering, pagination, form validation, and destructive-action confirmation. A placeholder route is recorded as **not implemented**, not as partial functionality.
