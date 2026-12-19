# PukurBondhu Admin Console — Phase 12C Dashboard Integration Report

**Phase:** 12C — Efferd Dashboard → Live PukurBondhu API Integration  
**Date:** 2026-12-18  
**Status:** Complete — the Overview dashboard (`/`) is wired to live backend aggregates. Production build, API-vs-database verification, RBAC checks and 40-check headless-Chrome E2E all pass.

---

> **AB-04/AB-05 update (2026-12-19):** Dashboard authorization now uses route-specific `platform.*` permissions with per-domain metric/section filtering and BFF capability flags. Historical 12C integration evidence remains valid for data accuracy; current authorization is in `AB-04_PLATFORM_RBAC_AUTHORIZATION_REPORT.md` and current analytics semantics in `AB-05_ADMIN_ANALYTICS_REPORT.md`.

## 1. Outcome

- The Overview page (`admin/src/app/(console)/page.tsx`) now renders `PukurBondhuOverview`, a client view backed exclusively by the Next.js server route `GET /api/admin/dashboard`.
- That route acts as a server-only Backend-for-Frontend (BFF): it reads the HTTP-only admin session cookie, calls the Express admin API with the bearer token, and returns one typed `DashboardViewModel` plus the admin summary/permissions.
- All visible KPIs, charts, health rows, recent farm rows and recent audit activities come from live PostgreSQL aggregates or explicit `NOT_CONFIGURED` / `Unavailable` / empty states. No demo telemetry, sample figures or client-invented financial math remains.
- The Efferd Dashboard-3 shell (inset sidebar, header, breadcrumbs, card surfaces, typography, spacing, Recharts primitives) is preserved; only data wiring, honest state copy and production bug fixes were applied.
- Scope is the Overview dashboard only. The other 12 console routes remain Phase 12A placeholders / views (Phase 12D). `/support` continues to render the Phase 12A support view.

---

## 2. Architecture & Request Flow

```text
Browser (/)
  └─ (console)/layout.tsx  [Suspense fallback: AdminShellFallback]
       └─ AdminShellFrame   [server-only, streams AdminSessionProvider + AppShell]
            ├─ readAdminSession() → pb_admin_session cookie (httpOnly, SameSite=Lax)
            └─ GET /api/v1/admin/auth/me  → header badge / account menu identity
  └─ PukurBondhuOverview    [client component]
       ├─ useEffect / Refresh / range change
       └─ GET /api/admin/dashboard?days=30   [Next route handler, server-only]
            ├─ 401 NO_SESSION when cookie is missing/expired/invalid
            ├─ loadDashboardData() → parallel calls to Express /api/v1/admin/*:
            │     /auth/me
            │     /dashboard/overview?days=N&tz=Asia/Dhaka
            │     /dashboard/user-analytics?days=N&tz=Asia/Dhaka
            │     /dashboard/farm-analytics?days=N&tz=Asia/Dhaka
            │     /dashboard/subscription-analytics
            │     /dashboard/system-health
            │     /dashboard/recent-activities?limit=8
            │     /farms?page=1&pageSize=5   (only if admin.farms.read is granted)
            └─ { ok: true, admin, data: DashboardViewModel }  or  { ok: false, status, code, message }
```

Key implementation files:

| File | Role |
| :--- | :--- |
| `admin/src/app/api/admin/dashboard/route.ts` | Next route handler entry point (`GET`). |
| `admin/src/server/dashboard.ts` | Reads the session cookie, normalizes `days`, returns 401 or the aggregated payload. |
| `admin/src/lib/server/dashboard-service.ts` | Server-only fan-out to the 7 backend dashboard/auth endpoints + conditional `/farms`; builds `DashboardViewModel`. |
| `admin/src/lib/server/backend-client.ts` | `server-only` fetch wrapper: bearer token, `cache: "no-store"`, 8 s `AbortController` timeout, maps failures to `BACKEND_TIMEOUT` (504) / `BACKEND_UNREACHABLE` (0). |
| `admin/src/lib/server/dashboard-types.ts` | Shared response and view-model types for the BFF and client. |
| `admin/src/components/layout/app-shell-wrapper.tsx` | Server component that streams the admin summary into `AdminSessionProvider`, removing the client-side "Signed out" hydration flash. |
| `admin/src/app/(console)/layout.tsx` | Wraps the server shell in `<Suspense>` (Cache Components compliant). |
| `admin/src/features/overview/components/pukurbondhu-overview.tsx` | Client dashboard: range state from URL, fetch lifecycle, race protection, error mapping, export, view-model assembly. |

### Date range semantics

- UI options: `Last 7 / 14 / 30 / 60 / 90 days` (default 30). Selecting a range updates the URL to `/?days=N` with `router.replace(..., { scroll: false })`; `rangeDays` is derived from `useSearchParams`, so reloading or sharing the URL preserves the window.
- The BFF normalizes `days` to an integer in `1..365` (default 30) and always forwards `tz=Asia/Dhaka`, matching the backend validation schema.
- Each range change triggers a fresh network read. A monotonically increasing `requestCounter` discards out-of-order responses, so a slow 90-day response cannot overwrite a newer 7-day selection.

---

## 3. Endpoint Wiring

All endpoints below require `requireAdminAuth` and `admin.dashboard.read` on the backend; `/farms` additionally requires `admin.farms.read`.

| BFF call | Backend path | Used for |
| :--- | :--- | :--- |
| `/auth/me` | `GET /api/v1/admin/auth/me` | Admin identity, role code, permissions; permission gating of export and farm registry. |
| `/dashboard/overview` | `GET /api/v1/admin/dashboard/overview` | KPI metrics, `isEmpty`, failed sync count, API error rate/samples for the window. |
| `/dashboard/user-analytics` | `GET /api/v1/admin/dashboard/user-analytics` | Daily `registrations` and `activeSessions` series. |
| `/dashboard/farm-analytics` | `GET /api/v1/admin/dashboard/farm-analytics` | Daily new-farm series and district aggregates. |
| `/dashboard/subscription-analytics` | `GET /api/v1/admin/dashboard/subscription-analytics` | `byPlan`, `byStatus`, total subscriptions, active MRR (BDT). |
| `/dashboard/system-health` | `GET /api/v1/admin/dashboard/system-health` | DB ping, 1-hour API latency/error rate/samples, sync failures, backups, external-provider configuration. |
| `/dashboard/recent-activities` | `GET /api/v1/admin/dashboard/recent-activities?limit=8` | 8 newest audit-ledger entries with actor and outcome. |
| `/farms` | `GET /api/v1/admin/farms?page=1&pageSize=5` | 5 newest farm registrations + total; skipped entirely when the role lacks `admin.farms.read`. |

Failure propagation: the first failing upstream call short-circuits the BFF response with the upstream HTTP status and `{ code, message }` (e.g. `403 ADMIN_PERMISSION_DENIED`, `401 NO_SESSION`), and the client renders the matching state. If the cookie is missing or expired client-side checks, the BFF returns `401 NO_SESSION` without calling the backend.

---

## 4. Dashboard Wiring Summary

| Area | Live source | Notes |
| :--- | :--- | :--- |
| 8 KPI cards | `/dashboard/overview` + `/dashboard/subscription-analytics` | Registered Users, Active Users (24h), Active Farms, Total Ponds (+ active cycles footnote), Active Subscriptions (+ trialing footnote), New Registrations (window), Monthly Active Users, Monthly Recurring Revenue (BDT). |
| Active sessions / New registrations chart | `/dashboard/user-analytics` + overview DAU/MAU | Area chart with metric selector; gaps are zero-filled across the selected date range (Asia/Dhaka). |
| Subscription mix | `/dashboard/subscription-analytics` | Donut by plan counts; MRR shown as backend-computed BDT total; no per-plan revenue is invented. |
| Farm growth | `/dashboard/farm-analytics` | Daily new active farms in the window. |
| API error rate | `/dashboard/system-health` | Live last-hour HTTP 5xx rate, sample count and health tone. Daily history is not exposed by the backend, and the card says so instead of drawing a fake line. |
| Platform health list | `/dashboard/system-health` | API status, API latency, Error rate, Database status, Sync queue, Failed sync jobs, Crash & ANR telemetry, Backup status, Cloud backup provider. |
| Recent farm registrations | `/farms?page=1&pageSize=5` | Table of newest farms with district, pond count, plan, status; permission-aware. |
| Recent administrative activities | `/dashboard/recent-activities?limit=8` | Actor name/role, action, target type, relative timestamp, result badge. |
| Header / account menu | `/auth/me` via SSR shell | Role badge (e.g. `SUPER ADMIN`) and identity rendered in the streamed server shell. |

Full field-level mapping and database sources are in `DASHBOARD_DATA_SOURCE_MATRIX.md`.

---

## 5. Interactions

- **Date range:** `TimeRangeSelect` (7/14/30/60/90 days) rewrites the `days` query param, re-fetches and keeps the scroll position. Changing the range shows the in-flight refresh state without a full-page reload.
- **Refresh:** explicit button triggers a live `no-store` read, disables itself and spins while in flight, and updates the `Updated HH:MM` timestamp shown in the toolbar.
- **Export JSON:** available only when the admin holds `admin.dashboard.read`; downloads the currently loaded `DashboardViewModel` as `pukurbondhu-dashboard-{days}d.json`. It never calls the backend independently and never exposes the session token.
- **Navigation:** Support Tickets header button → `/support`; sidebar/breadcrumb navigation; health card → `/monitoring`; farms card → `/farms` (hidden when permission is missing); activities card → `/audit-logs`; account menu → profile/role, settings, notifications, support desk, audit ledger, backup & security, sign out.
- **Auth flow:** `/login` (email + password) → TOTP/recovery verification when the role requires MFA → session cookie → `router.replace(nextPath)` with `next` sanitized to a single-leading-slash path. Sign out calls `/api/admin/auth/logout`, clears the cookie and hard-navigates to `/login` (`window.location.replace`) so cached client router state (including a stale MFA step) cannot reappear.

---

## 6. Production States

| State | Behaviour |
| :--- | :--- |
| Initial loading | `DashboardSkeleton` (Efferd 4-column skeleton) while the first BFF request is in flight. |
| Refreshing / range change | Toolbar buttons disabled, refresh icon spins; existing layout stays stable until the response arrives. |
| Empty platform | `isEmpty: true` banner ("No users, farms, ponds or subscriptions exist…") with honest zero KPIs; no sample numbers. |
| Backend/network failure | Error card "Dashboard data unavailable" with `code · HTTP status · message`, Retry button, and no KPI/chart figures. Retained data is cleared so stale numbers are never shown as live. |
| Permission denied (403) | Error card "Permission denied" with the backend message and audit note; toolbar remains available for refresh. |
| Auth expiry / missing session (401) | Error card "Administrator sign-in required" with Sign in + Retry actions. |
| Retry recovery | Successful retry replaces the error card with the live dashboard and clears the error state. |
| Role-restricted sections | When `admin.farms.read` is missing, the BFF skips `/farms`; the card explains that farm registry access is not granted and hides the table and "View all farms". |
| Missing telemetry | API error-rate card shows an explicit "Daily error-rate history is not exposed by the backend…" message when samples exist; "No API telemetry samples…" when none exist. |
| Caching | No stale client cache is kept: browser fetch and backend calls use `cache: "no-store"`; SSR shell streams per request. |
| Pagination scope | Overview lists are bounded snapshots (`limit=8` activities, `pageSize=5` farms) that link to the full list routes; full paginated tables belong to Phase 12D. |

---

## 7. Security & Validation

- **Session storage:** `pb_admin_session` cookie is `httpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=28800` (8 h) and `Secure` by default in production. Local HTTP verification sets `ADMIN_COOKIE_SECURE=false`; this override must not be used in production.
- **Token isolation:** the backend access token, session id and expiry are only read inside `server-only` modules (`admin/src/lib/server/*`, `admin/src/server/*`); they are never sent to client components or exposed through the BFF payload.
- **Server-side permission checks:** the BFF gates `/farms` on permissions returned by `/auth/me`, and the backend independently enforces `admin.dashboard.read` / `admin.farms.read` on every call (verified: CONTENT_MANAGER receives 403 `ADMIN_PERMISSION_DENIED` on `/admin/farms`).
- **Redirect validation:** `/login?next=` accepts only paths starting with `/` and not `//`.
- **Logout hardening:** logout clears the cookie and performs a full document navigation to `/login`, preventing client route-cache reuse of the previous session/MFA UI.
- **Validation:** `days` is normalized in the BFF and validated by the backend Zod schema; backend `tz` defaults to/accepts `Asia/Dhaka`.
- **No client financial logic:** MRR and plan aggregates are computed on the backend; the browser only formats BDT values for display.
- **Error hygiene:** upstream error payloads expose `code`/`message` only; tokens, password hashes and MFA secrets are never part of responses.

---

## 8. Known Limitations (Deliberately Not Fabricated)

1. **No comparison periods/deltas:** the Phase 12B dashboard contracts return current values only. KPI cards show live values and descriptive footnotes; the former "No comparison period" affordance was removed rather than faking a delta.
2. **No daily error-rate time series:** only last-hour samples/rate are exposed. The API error-rate card states this explicitly and shows the live badge; no synthetic trend line is drawn.
3. **No revenue or subscription time-series:** `/dashboard/subscription-analytics` returns plan/status counts and total MRR only, so the dashboard renders the subscription mix and MRR badge instead of fabricated "Revenue Trends" / "Subscription Trends" charts.
4. **User analytics series scope:** the backend buckets registrations and active sessions only for users created inside the requested window (`findUsersCreatedInWindow`). The chart zero-fills the remaining dates of the range; historical activity for older users is not reconstructed.
5. **Farm analytics scope:** backend `/dashboard/farm-analytics` aggregates `ACTIVE` farms only; archived farms are excluded from the growth chart and district totals by contract.
6. **External providers:** Crash-free sessions (Sentry), Android ANR (Play Vitals) and cloud backup are reported as `NOT_CONFIGURED` until credentials are provisioned; backup status is `NOT_CONFIGURED` when no backup record exists. The UI displays these honestly.
7. **Remaining console modules:** `/users`, `/farms`, `/subscriptions`, `/content`, `/notifications`, `/monitoring`, `/configuration`, `/admins`, `/audit-logs`, `/backup`, `/settings` are Phase 12A placeholders and `/support` is the Phase 12A view; live wiring for them is Phase 12D.
8. **Verification fixtures:** the live Neon database contains temporary verification data and test admin accounts created for Phase 12C checks (see `DASHBOARD_API_VERIFICATION.md`). They must be rotated/removed before production.

---

## 9. Verification Summary

- Admin: `npx tsc --noEmit` PASS, `npm run lint` PASS (0 warnings/errors), `npm run build` PASS (Next.js 16.5.3, 23/23 pages, Cache Components + Partial Prefetching enabled).
- Backend: `npm run typecheck` PASS, `npm run lint` PASS, `npm run prisma:validate` PASS, `npm run build` PASS, `npm test` 15 files / 35 tests PASS.
- Live API vs DB: `backend/tests/manual/verify-dashboard-live.ts` — ALL PASS (20 checks against Neon PostgreSQL through the Next BFF).
- RBAC: `backend/tests/manual/verify-role-restrictions.ts` — ALL PASS (7 checks).
- Browser E2E: 40/40 checks PASS in headless Chrome (1440×900) — see `DASHBOARD_API_VERIFICATION.md` and `DASHBOARD_VISUAL_REGRESSION.md`.
- Mobile: untouched; `npx tsc --noEmit` PASS and 13/13 mobile domain/offline suites PASS.
