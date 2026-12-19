# PukurBondhu Admin Console - Authentication and Security Audit

> **AB-03 remediation update (2026-12-19):** Backend MFA token-type/session/revocation defects (`AUTH-11`..`AUTH-13`) and the BFF/console auth-boundary items in this AF-01 snapshot were addressed in AB-03: production cookies are always `Secure`, stale 401 cookies are cleared, unauthenticated/expired console sessions redirect to `/login`, and the post-login redirect sanitizer is hardened. Overall Admin Console release remains **not production-ready** due to out-of-scope Phase 12D RBAC/API/privacy blockers. Full evidence is in `docs/implementation/admin-console/AB-03_ADMIN_AUTHENTICATION_SECURITY_REPORT.md`.

**Phase:** AF-01  
**Audit date:** 2026-12-18  
**Scope:** Admin login, MFA, sessions, logout, revoke/expiry, RBAC presentation, BFF security, browser storage, XSS/CSRF, redirects, privacy boundaries

## 1. Executive Verdict

**FAIL - NOT PRODUCTION-READY.**

The authentication UI and session cookie bridge exist and the core login/MFA/logout flow works on the happy path. However, the Admin Console has confirmed authorization and security failures:

- Critical repository hygiene defect: `backend/.env` is tracked in Git and contains a `DATABASE_URL` credential; `backend/.gitignore` does not ignore `.env`.
- Critical upstream defect: SUPPORT_AGENT can self-grant farm support access and inspect farm data (`API-04`/`API-05`).
- High upstream defects: MFA endpoints accept non-challenge/revoked access tokens (`AUTH-11`..`13`); restricted roles receive financial and audit activity data (`RBAC-POLICY-01`/`02`/`04`); DELETED users can be reactivated (`PRIV-08`). Medium defects include system-health exposure (`RBAC-POLICY-03`) and missing MFA for two roles (`RBAC-POLICY-05`).
- Frontend boundary gap: no server redirect protects the console layout, and navigation is not permission-aware.
- The dashboard BFF unconditionally fetches sensitive sections and the overview hides only two controls.

Frontend permission checks are UX only. Actual authorization must be enforced by the backend, and that enforcement currently fails.

## 2. Current Authentication and Session Flow

```text
1. Browser submits email/password to POST /api/admin/auth/login (BFF).
2. BFF forwards to backend POST /api/v1/admin/auth/login.
   - MFA not required: BFF sets pb_admin_session and returns admin summary.
   - MFA required: BFF returns challengeToken; no session cookie is set.
3. Browser keeps challengeToken in React state.
   - First-time enroll: POST /api/admin/auth/mfa/enroll with x-mfa-challenge-token.
   - Verify: POST /api/admin/auth/mfa/verify with challenge header + code.
4. On verify success BFF sets pb_admin_session.
5. Console server layout reads cookie and calls backend GET /auth/me.
6. Protected BFF handlers read cookie and call backend with Bearer accessToken.
7. Logout calls backend /auth/logout when session exists and clears cookie.
```

## 3. Authentication Controls Checklist

| Control | Current implementation | Frontend/BFF status | Verified Phase 12D result / dependency |
|---|---|---|---|
| Admin login | Email/password form -> auth BFF -> backend | Implemented; inline errors and busy state | Auth suite 12/15 passed; 3 High failures were MFA token checks (`AUTH-11`..`13`) |
| MFA | Challenge token in React state; enroll and verify screens; TOTP/recovery code copy | UI/BFF implemented | `AUTH-11` enroll accepts normal access token; `AUTH-12` verify accepts normal access token; `AUTH-13` revoked token accepted by enroll |
| MFA policy | Backend role catalog controls `requiresMfa`; summary includes `requiresMfa` and `mfaVerified` | No shell/page gate verifies `mfaVerified` | `RBAC-POLICY-05`: SUPPORT_AGENT and CONTENT_MANAGER have `requiresMfa=false` |
| Session expiry | `pb_admin_session` maxAge 8h; `readAdminSession` rejects expired `expiresAt` | Implemented for cookie parsing | Backend token/session enforcement exists; no proactive client expiry timer/refresh |
| Logout | `nav-user` calls BFF logout, then hard redirects to `/login`; BFF clears cookie | Implemented | Normal logout path works; upstream logout failure is ignored after which cookie is still cleared |
| Session revocation | Backend `/auth/sessions` and `DELETE /auth/sessions/:sessionId` exist | Not wired in frontend | `AUTH-13` shows revoked token still accepted by MFA enroll |
| Invalid credentials | Backend failure returned to login page and shown via `role="alert"` | Implemented | Covered by auth suite passing checks |
| Login rate limits | Backend limiter enforced; BFF has no separate limiter | No client/BFF limiter | `RATE-01` passed: attempt 61 returned 429 under test limit 60 |
| Session reuse after logout | Cookie is cleared and redirect occurs | Implemented at browser level | API security suite covers revocation/reuse; separate MFA revocation defect remains as above |

## 4. Role and Permission Audit (Five Administrative Roles)

| Role | Intended scope | Current authorization result | Frontend presentation |
|---|---|---|---|
| `SUPER_ADMIN` | Full authorized platform administration, including staff management | Backend staff endpoints require `admin.staff.manage` (SUPER_ADMIN only) | All nav visible; no dedicated staff UI yet |
| `OPERATIONS_ADMIN` | Operational management without unrestricted security or financial admin | Endpoint-by-role matrix cells matched expected statuses in Phase 12D; no specific policy failure recorded for this role | Same static nav; dashboard shows all data if permitted by `admin.dashboard.read` |
| `SUPPORT_AGENT` | Support tickets and explicitly authorized limited user assistance | **FAIL** - Critical `API-04`/`API-05` self-grant and farm inspect; High `RBAC-POLICY-02` MRR exposure and `RBAC-POLICY-04` activity exposure; Medium `RBAC-POLICY-05` MFA not required; `PRIV-03` subscription data in farm registry | All nav visible; client checks hide only export/recent farms |
| `CONTENT_MANAGER` | Species and educational content management | **FAIL** - High `RBAC-POLICY-01` MRR/plan exposure and `RBAC-POLICY-04` audit activities; Medium `RBAC-POLICY-03` system health exposure and `RBAC-POLICY-05` MFA not required | All nav visible; content page is placeholder |
| `FINANCE_ADMIN` | Authorized subscription, payment, and financial reporting | Endpoint-by-role matrix cells matched expected statuses; no specific policy failure recorded | All nav visible; subscription page is placeholder |

Frontend permission enforcement is limited to:

- `admin.dashboard.read` hides the Export JSON button;
- `admin.farms.read` triggers the optional `/farms` fetch and hides recent-farm content.

Subscription analytics, health, and recent activities are not permission-gated in the BFF or client. Navigation is sourced from static `navGroups` in `lib/navigation.ts` and is shown to every role.

## 5. API Security Checklist

| Threat / test area | Verified result | Assessment |
|---|---|---|
| Unauthorized API calls | BFF returns 401 `NO_SESSION` when cookie missing; backend guards verified | API layer is protected, but console pages/shell do not redirect unauthenticated users |
| Cross-role access | Phase 12D RBAC matrix: 155 endpoint/role cells matched expected status; 5 policy failures remain | Endpoint status matrix is mostly correct, but data/policy leakage still fails acceptance |
| Privilege escalation | Staff endpoints are SUPER_ADMIN-only; however SUPPORT_AGENT can self-grant support access (`API-04`) | **Critical failure** |
| Cross-farm data access / IDOR | API security suite: 25 checks, 20 passed, 5 failed (2 Critical, 3 Medium) | Not acceptable; `API-04`/`API-05` allow unauthorized farm inspection |
| Mass assignment | Auth BFF manually selects fields (`email`, `password`, `code`); no operation BFF routes exist | Good pattern in auth BFF; future BFF routes must validate/select fields explicitly |
| Invalid request payloads | Auth handlers return 400 for invalid JSON/missing fields; malformed/oversized upstream JSON returns 500 (`API-17`/`API-18`) | Medium failure; parser/error-handler hardening required upstream |
| Repeated write operations | Campaign repeated dispatch duplicates notifications (`API-21`) | Medium failure; idempotency required for future dispatch/mutations |
| Session reuse after logout | Logout clears cookie; backend revocation endpoints exist | `AUTH-13` shows revoked token accepted by MFA enrollment; must be fixed |
| Server-side enforcement | Backend guards exist on routes, but dashboard route grouping and support self-grant are too broad | Frontend must not compensate with UX-only checks; backend must be corrected |

## 6. Frontend/BFF Security Audit

### Controls present

- Session cookie is `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=8h`; `Secure` defaults to true in production.
- No `localStorage`/`sessionStorage` usage and no access token returned to browser JS by auth BFF responses.
- Backend access token is attached only in server-side `backend-client.ts`.
- Server-only modules import `server-only`; browser uses same-origin BFF routes.
- Backend requests use an 8-second timeout and `cache: "no-store"`.
- React escaping is used; no user-supplied HTML injection was found. `chart.tsx` uses `dangerouslySetInnerHTML` only for static chart CSS variables and must stay static.
- `next` redirect accepts relative paths beginning with `/` and rejects `//`.

### Findings

| ID | Priority | Finding | Evidence | Impact | Recommendation |
|---|---|---|---|---|---|
| AF-X-01 | **P0** | Dashboard BFF and overview expose restricted financial, health, and audit activity data. | `dashboard-service.ts` fetches all sections; only export/recent farms gated; Phase 12D `RBAC-POLICY-01`..`04`. | Cross-role confidentiality breach in live console. | Fix backend endpoint guards and permission-gate each BFF fetch/render; return minimal view model per role. |
| AF-X-02 | **P0** | Upstream Critical/High security failures block console release. | `API-04`/`API-05`, `AUTH-11`..`13`, `PRIV-08`, acceptance denied. | Account takeover/unauthorized farm access/data-integrity risk cannot be mitigated by UI. | Close Phase 12D blockers, rerun all security suites, and require zero Critical/high failures before release. |
| AF-X-14 | **P0** | Backend environment file with a database credential is tracked in Git. | `git ls-files --stage backend/.env` shows a tracked index entry; `backend/.gitignore` ignores only `.env*.local`; key name `DATABASE_URL` is present (value not reproduced). | Credential exposure to anyone with repository or history access; deleting the working copy alone would not remove the committed secret. | Rotate the credential immediately; remove `backend/.env` from the index and purge history per repository policy; add `.env` ignore rules while keeping `.env.example`; store secrets in deployment secret storage. |
| AF-X-03 | **P1** | Console layout does not redirect unauthenticated or expired sessions. | `app-shell-wrapper.tsx` returns `admin = null` and still renders `AppShell`; header shows `Signed out`. | Unauthenticated users see internal skeleton/navigation/static routes; inconsistent auth boundary. | Redirect server-side to `/login?next=<safe>` when cookie/session invalid; keep only `/login` public. |
| AF-X-04 | **P1** | Navigation is not role-aware and exposes placeholder modules. | `lib/navigation.ts` static `navGroups`; all roles see all modules. | Users can navigate to unauthorized/unimplemented areas; increases accidental misuse. | Build a route-permission map and filter/disable nav from verified permissions; show unavailable state explicitly. |
| AF-X-05 | **P1** | Sensitive support-farm workflow exists in backend but is critically broken. | `API-04` self-grant; `API-05` inspect; `admin.support.manage` guards both. | Direct privilege escalation and farm privacy breach if UI is added now. | Do not build support-inspection UI until grant and inspect require separate, properly scoped permissions and audit checks. |
| AF-X-06 | **P2** | No explicit Origin/CSRF verification on state-changing BFF routes. | `admin-session.ts` login/logout/MFA handlers do not inspect Origin or Sec-Fetch-Site. | `SameSite=Lax` reduces cross-site risk, but application-level CSRF defense is missing; JSON endpoints are partially protected by content type. | Add shared Origin/Sec-Fetch-Site validation for all mutations; consider CSRF token if deployment needs it. |
| AF-X-07 | **P2** | Cookie stores raw backend access token as unsigned JSON; `ADMIN_COOKIE_SECURE=false` can disable Secure. | `lib/server/session.ts` stringifies `{accessToken, sessionId, expiresAt}`; `isSecureCookie` honors override. | A stolen cookie is directly replayable; misconfiguration could send cookie over HTTP in production. Tampering is rejected only by backend token validation. | Prefer an opaque server-side session reference or sealed cookie; forbid `ADMIN_COOKIE_SECURE=false` in production and enforce HTTPS. |
| AF-X-08 | **P2** | BFF 401 cookie clearing is inconsistent. | `/auth/me` clears cookie on upstream 401; `/dashboard` returns 401 without clearing cookie. | Stale cookie causes repeated errors instead of clean re-login. | Centralize 401 invalidation in shared BFF handler. |
| AF-X-09 | **P2** | Redirect sanitizer does not explicitly reject backslashes, encoded slashes, or control characters. | `sanitizeNextPath` checks only leading `/` and not `//`. | Potential same-origin/open-redirect edge cases depending on router normalization. | Parse with `new URL(raw, origin)`, require same origin, reject backslashes/control chars, and return `pathname + search + hash`. |
| AF-X-10 | **P2** | `mfaVerified` is not enforced as a UI/BFF gate, and two roles do not require MFA. | Shell summary includes `mfaVerified`; no usage as access gate; `RBAC-POLICY-05`. | MFA policy relies entirely on backend token issuance and role config. | Enforce MFA server-side for every admin role (except explicitly approved exceptions) and have shell handle unverified state. |
| AF-X-11 | **P2** | Session management/revocation UI is absent; BFF adds no rate limiting. | Backend `/auth/sessions`; no frontend route; rate limiting tested at backend only. | Users cannot review/revoke sessions from console; BFF relies on upstream throttling. | Add own-session list/revoke UI; preserve backend rate limits and consider edge/BFF throttling for auth endpoints. |
| AF-X-12 | **P2** | Privacy workflows are not wired and have backend defects. | No deletion-request UI; `PRIV-07` residual data, `PRIV-09` repeated EXECUTED, `PRIV-08` reactivation, `PRIV-03` farm subscription exposure. | Privacy/account deletion requirements cannot be met from console yet. | Fix privacy defects before building deletion-review UI; enforce redaction server-side. |
| AF-X-13 | **P3** | Minor metadata/boundary hygiene. | `api-config.ts` lacks direct `server-only`; root metadata lacks `robots: noindex`. | Future import mistake or admin indexing risk. | Add `import "server-only"` and noindex metadata/headers. |

## 7. Data Privacy Impact

- **Financial data:** MRR/plan/status data is returned to CONTENT_MANAGER and SUPPORT_AGENT through subscription analytics and dashboard composition.
- **Audit/activity data:** recent activities include `beforeJson`/`afterJson` and admin actions, exceeding what `admin.dashboard.read` alone should grant.
- **Farm data:** support self-grant enables farm inspection; farm registry exposes subscription plan/status to support (`PRIV-03`).
- **Redaction:** `support-inspect` redacts output server-side, but the frontend must render only server-redacted DTOs. Audit diff exposure is currently over-broad (`RBAC-POLICY-04`).
- **Support access logging:** backend contract includes support reason/access logging, but the frontend has no support-access UI and Phase 12D privacy acceptance remains failed.
- **Account deletion:** backend has request/decision endpoints, but deletion-state and residual-data defects block safe UI implementation.

## 8. Security Release Gate

The Admin Console must remain **not production-ready** until:

1. All Phase 12D Critical and High findings are fixed and re-verified.
2. Tracked secrets are rotated and removed from Git, with ignore rules preventing recurrence.
3. Server-side console redirect blocks unauthenticated access.
4. Dashboard endpoint and BFF authorization matches each role's scope.
5. Support farm access cannot be self-granted and is audited with redaction.
6. MFA challenge validation and revocation checks pass.
7. CSRF/Origin checks, redirect hardening, and production cookie policy are verified.
8. Navigation and page actions reflect role permissions without exposing unsupported operations.
9. Privacy/deletion workflows pass backend and UI verification.
