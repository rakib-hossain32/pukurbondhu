# PukurBondhu Admin Console - Target API Client Architecture

**Phase:** AF-01  
**Audit date:** 2026-12-18  
**Status:** Architecture blueprint only. None of this layer is implemented in AF-01.

## 1. Goals

The target architecture must:

- keep backend access tokens and credentials strictly server-side;
- centralize URL construction, headers, timeouts, cancellation, parsing, and error normalization;
- provide typed, feature-owned API service functions with runtime validation at trust boundaries;
- use Next.js Server Components and Route Handlers only where they add a real security or rendering benefit;
- use TanStack Query for client-side server state and React Hook Form + Zod for complex forms when those dependencies are approved;
- avoid hardcoded API URLs in pages and avoid duplicated fetch logic;
- never invent endpoints or mock production behavior when a backend contract does not exist.

## 2. Proposed Directory Structure

```text
admin/src/
  lib/
    api/
      client/
        api-config.ts          # browser base URL and shared constants
        api-error.ts           # normalized AdminApiError taxonomy
        api-response.ts        # discriminated success/failure result + helpers
        http-client.ts         # runtime-agnostic request engine
      services/
        auth.api.ts
        dashboard.api.ts
        users.api.ts
        farms.api.ts
        subscriptions.api.ts
        content.api.ts
        notifications.api.ts
        support.api.ts
        monitoring.api.ts
        configuration.api.ts
        staff.api.ts
        audit.api.ts
        backup.api.ts
    server/
      api-config.ts            # existing server-only backend origin resolution
      backend-client.ts        # existing server adapter; migrate onto http-client
      session.ts               # existing cookie/session helpers
  server/
    bff/
      handler.ts               # shared Route Handler wrapper (auth, Origin, errors)
    admin-session.ts           # existing auth BFF handlers
    dashboard.ts               # existing dashboard BFF handler
  features/
    users/
      api/
        query-keys.ts          # domain query keys
        hooks.ts               # TanStack Query hooks (client only)
      components/
      schemas/
      types/
      utils/
```

### Ownership rule

- `lib/api/client/*` owns transport mechanics only. It does not know domain business rules.
- `lib/api/services/*.api.ts` owns the canonical typed operation definitions for each backend domain.
- Feature folders own UI, feature-specific hooks, forms, schemas, mapping, and query keys. Feature `api/` files use the canonical service functions rather than creating a second transport path.
- `lib/server/*` and `server/*` are server-only adapters for the Next.js BFF/session bridge.

## 3. Layer Responsibilities

### 3.1 `api-config.ts`

- Browser code uses only the same-origin BFF prefix: `/api/admin`.
- Server code reads `PUKURBONDHU_API_ORIGIN` and constructs `${origin}/api/v1/admin`; this remains in `lib/server/api-config.ts` and must import `server-only`.
- No backend origin or credential may be exposed through a `NEXT_PUBLIC_*` variable.
- Default timeout, accepted content type, and request ID header names are defined centrally.

### 3.2 `api-response.ts` and `api-error.ts`

Every API operation returns one normalized outcome, conceptually:

```ts
type ApiResult<T> =
  | { ok: true; data: T; status: number; requestId?: string }
  | { ok: false; error: AdminApiError };
```

`AdminApiError` should carry: `status`, `code`, `message`, optional `fieldErrors`, optional `requestId`, and `retryable`. UI code maps error codes to presentation, not raw backend strings.

Recommended error mapping:

| Status / condition | UI behavior |
|---|---|
| 400 invalid request | Form-level error with field mapping when available |
| 401 unauthenticated / expired | Clear session state, redirect to `/login?next=<safe>` |
| 403 forbidden | Render permission-denied state; do not retry |
| 404 not found | Render route/item not-found state |
| 409 conflict / stale state | Explain conflict and require refresh/confirmation |
| 422 validation | Map `fieldErrors` to React Hook Form fields |
| 429 rate limited | Show retry-after guidance; no automatic tight loop |
| 500 / 502 / 503 | Show service error state with request ID; safe retry for reads |
| 504 / network / aborted | Distinguish timeout/cancellation from server error |

### 3.3 `http-client.ts`

The request engine should provide:

- one `request<T>()` function with method, path, query, body, headers, timeout, and `AbortSignal`;
- JSON encode/decode with safe handling of empty and non-JSON responses;
- `Accept: application/json`, `Content-Type: application/json` when a body is present;
- `cache: "no-store"` for protected admin data unless a deliberate policy says otherwise;
- per-request timeout using `AbortController` and composition with caller cancellation;
- status/body parsing into `ApiResult<T>`, including backend `code`, `message`, `fieldErrors`, and `requestId`;
- no automatic retry inside the transport for mutations; retries belong to query/mutation policy and only for safe operations;
- no token access in browser mode. In server mode the adapter receives a session-bound token supplier; browser mode relies on same-origin cookies (`credentials: "same-origin"`).

Two runtime adapters should be explicit:

- **Browser adapter:** base `/api/admin`, same-origin credentials, no bearer token in JavaScript.
- **Server adapter:** server-only, base upstream `/api/v1/admin`, bearer token from `pb_admin_session`; replaces or wraps the current `callBackendWithToken` behavior without exposing it to client bundles.

### 3.4 Domain services (`*.api.ts`)

Each service exports small, typed operation functions and runtime schemas:

- Authentication: login, MFA enroll, MFA verify, me, logout, list/revoke own sessions (only verified endpoints).
- Dashboard: range summary, and permission-scoped fragments rather than one omnibus view model.
- Users, farms, subscriptions, content, notifications, support, monitoring, configuration, staff, audit, backup: create services only for endpoints confirmed in `ADMIN_API_CONTRACT.md` or later verified backend work.

Request/response types should be inferred from Zod schemas at the boundary or shared contract schemas where practical. Do not rely on unchecked TypeScript casts for API payloads.

## 4. BFF and Route Handler Policy

Route Handlers remain the secure session bridge. They are appropriate when:

1. Browser code must call an upstream admin API without receiving the access token.
2. The server must read the HTTP-only session cookie and attach a bearer token.
3. A controlled proxy must enforce a strict route/method allowlist and payload schema.
4. The server must normalize upstream errors and clear stale cookies on 401.

Route Handlers must **not** become a generic `/api/admin/[...path]` pass-through. Each BFF route should be explicit or backed by an allowlisted route map so the browser cannot reach arbitrary backend paths.

### Shared BFF handler responsibilities

- Verify session presence and optionally decode the session summary for early UX checks.
- Validate the HTTP method, path parameters, query parameters, and JSON body with Zod.
- For state-changing requests, verify same-origin `Origin`/`Sec-Fetch-Site` and apply CSRF protection. `SameSite=Lax` alone is defense in depth, not the only check.
- Read a new session/token from cookie, call the server HTTP client, and return the normalized result.
- On upstream 401, clear `pb_admin_session` consistently for every protected handler.
- Do not treat client-supplied permissions as authorization. Backend authorization remains authoritative; the BFF may early-reject for UX only after permission semantics are verified.
- Forward an audit/support reason only when the verified backend contract requires it (for example, `x-support-reason` on farm inspection).
- Map timeout/network failures to 504/502 with stable error codes.

### Route surface proposal

```text
/api/admin/auth/login
/api/admin/auth/mfa/enroll
/api/admin/auth/mfa/verify
/api/admin/auth/me
/api/admin/auth/logout
/api/admin/auth/sessions
/api/admin/auth/sessions/[sessionId]
/api/admin/dashboard
/api/admin/users
/api/admin/users/[userId]/status
/api/admin/users/deletion-requests
/api/admin/users/deletion-requests/[requestId]/decision
/api/admin/farms
/api/admin/farms/[farmId]/support-access-grants
/api/admin/farms/[farmId]/support-inspect
/api/admin/subscriptions
/api/admin/subscriptions/[farmId]
/api/admin/content/species
/api/admin/content/announcements
/api/admin/content/campaigns
/api/admin/content/campaigns/[campaignId]/dispatch
/api/admin/support/tickets
/api/admin/support/tickets/[ticketId]
/api/admin/support/tickets/[ticketId]/messages
/api/admin/monitoring/overview
/api/admin/configuration/flags
/api/admin/configuration/settings
/api/admin/staff
/api/admin/staff/roles
/api/admin/staff/[adminId]/role
/api/admin/staff/[adminId]/status
/api/admin/audit-logs
/api/admin/backup/status
/api/admin/backup/history
/api/admin/backup/trigger
```

Only routes backed by a verified backend endpoint should be implemented. User detail, farm detail, subscription payments/plans, notification templates/delivery, system errors, jobs, and operator settings remain absent until their backend contracts exist.

## 5. State Management Rules

### Server state

- Use TanStack Query for client-side server state once approved and installed.
- Define query keys per domain (for example `["users", "list", filters]`, `["users", "detail", userId]`).
- Use sensible `staleTime` by domain (telemetry shorter, reference data longer); invalidate affected list/detail keys after mutations.
- Do not copy server data into unrelated global stores.
- Use Server Components for initial reads where the route is authentication-gated and data is needed for first paint. Hydrate client query cache only where interactive filtering/pagination requires it.
- Keep a single session context sourced from the server shell; do not fetch `/auth/me` again in dashboard BFF if the same request can safely carry it.

### Client UI state

- Local `useState` for dialogs, open tabs, transient panel state, and simple input state.
- No Zustand/Redux unless a concrete cross-feature client-state need appears.
- Confirmation dialogs own their open/close state; destructive mutations clear it only after success.

### URL state

- Search text, status filters, pagination, sort, and date range belong in URL search params for shareable/back-button-safe views.
- Validate and normalize URL params with the same schemas used by the BFF/service.
- Debounce search input before updating URL and issuing a query.

### Forms

- Use React Hook Form + Zod for mutation forms and multi-field filters when approved.
- Keep simple read-only filters lightweight if RHF adds no value.
- Map backend `fieldErrors` to form fields and preserve entered data on failure.
- Require explicit confirmation and reason capture for destructive or high-impact actions (suspension, role change, deletion decision, backup trigger, config changes).

## 6. Security Requirements

1. **Token confidentiality:** access tokens stay in HTTP-only server cookies; never in browser storage, JS globals, query keys, or client API responses.
2. **Server-only boundary:** `lib/server/*`, `server/*`, `PUKURBONDHU_API_ORIGIN`, and token helpers import `server-only`.
3. **Authorization:** backend checks every privileged action; frontend permissions only hide/disable UI and prevent unnecessary fetches.
4. **Redaction:** UI displays only fields returned by the server for the caller's role. Never reconstruct restricted fields client-side.
5. **CSRF/origin:** state-changing BFF routes validate Origin/Sec-Fetch-Site and use SameSite cookies; add CSRF token strategy only if deployment requires cross-site flows.
6. **Redirect safety:** allow only same-origin relative paths for `next`; reject absolute URLs, protocol-relative paths, backslashes, encoded bypasses, and control characters.
7. **Payload validation:** do not forward raw client JSON to upstream; validate with Zod and serialize expected fields only (prevents mass assignment).
8. **Audit reasons:** support access and sensitive changes must send only the documented reason fields to verified endpoints; audit logging stays server-side.
9. **No sensitive errors:** map backend errors to safe user-facing messages; never expose stack traces or tokens.

## 7. Migration Plan from Current Code

| Step | Work | Why |
|---|---|---|
| 1 | Add `api-error.ts`, `api-response.ts`, and `http-client.ts`; wrap the existing server `backend-client.ts` behavior without changing routes | Establishes normalization with low migration risk |
| 2 | Fix auth/session boundary: redirect unauthenticated console requests; centralize cookie clear on 401; add CSRF/Origin checks; harden redirect sanitization | Closes the highest frontend security gaps before building screens |
| 3 | Fix dashboard composition after backend RBAC repairs: permission-gate each dashboard fetch; remove duplicate `/auth/me`; add runtime parsing | Stops data exposure through the BFF/UI and reduces load |
| 4 | Add user/farm/support services and BFF routes that map only to verified endpoints; add Zod schemas | Unlocks highest-value operational modules without backend assumptions |
| 5 | Introduce TanStack Query provider and query hooks; migrate overview and new modules one at a time | Provides caching, invalidation, and mutation state consistently |
| 6 | Introduce React Hook Form + Zod for module forms; add shared error/confirmation components | Meets form validation and destructive-action UX requirements |
| 7 | Add remaining modules only after their backend contracts and Phase 12D dependency fixes are verified | Prevents mock/fake implementations |
| 8 | Remove demo services/components and update README after replacement modules pass tests | Eliminates dead/demo code safely |

## 8. Target Verification Rules

Before a module is considered integrated:

- Every browser request goes through a typed service and same-origin BFF route.
- No component contains a hardcoded upstream URL.
- Unauthenticated, forbidden, not-found, validation, conflict, rate-limit, and server-error paths are covered.
- Mutating actions require explicit confirmation where destructive and invalidate affected queries.
- A role-visibility test proves forbidden controls/data are absent for each role.
- A live/automated integration test proves displayed values match backend records.
- Accessibility checks cover labels, focus order, dialogs, tables, and keyboard navigation.

## 9. Constraints for Implementation

This blueprint does not authorize installing dependencies by itself. TanStack Query, React Hook Form, and Zod adoption must be explicitly included in the next implementation instruction. No endpoint should be created in code or docs as if it were available; each route must trace to a verified backend contract.
