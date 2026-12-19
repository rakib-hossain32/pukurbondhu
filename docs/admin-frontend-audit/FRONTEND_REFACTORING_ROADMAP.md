# PukurBondhu Admin Console - Frontend Refactoring Roadmap

**Phase:** AF-01  
**Audit date:** 2026-12-18  
**Status:** Audit complete. No application code was modified and no dependencies were installed. Implementation begins only after the next instruction.

## 1. Guiding Rules

1. Preserve the approved Efferd Dashboard-3 visual foundation and shell.
2. Treat backend authorization as authoritative; frontend permissions are UX only.
3. Do not build UI against unverified or missing endpoints and do not substitute mock data for missing backend capability.
4. Do not mark any module or the Admin Console production-ready while Critical or High security tests fail.
5. Prefer feature-specific pages and components over one generic auto-generated page.
6. Use Server Components by default; use Client Components only for charts, tables with client interaction, forms, and browser APIs.
7. Keep access tokens server-side through the HTTP-only session cookie and BFF; never expose backend credentials to browser code.
8. Define loading, error, empty, permission-denied, validation, confirmation, and success states with every workflow.
9. Keep changes incremental and verify each phase with lint, build, unit/component tests, and integration/E2E checks.

## 2. Current Release Gate

**Verdict: NOT PRODUCTION-READY.**

Phase AF-01 found that authentication and overview happy-path integration exist, while:

- 11 routes are placeholders and `/support` is static demo data;
- only 6 BFF Route Handlers exist;
- the console shell has no server-side login redirect;
- the live overview exposes restricted financial, health, and audit activity data;
- Phase 12D remains failed with 2 Critical, 7 High, and 9 Medium findings.
- `backend/.env` is tracked in Git with a `DATABASE_URL` credential and must be rotated and untracked before release.

Implementation must start with security and dependency closure, not with more placeholder screens.

## 3. Prioritized Backlog

| ID | Priority | Workstream | Scope | Dependencies | Relative effort | Acceptance criteria |
|---|---|---|---|---|---|---|
| RB-00 | **P0** | Repository secret hygiene | Rotate the credential in tracked `backend/.env`; remove `backend/.env` from the Git index and history per policy; add `.env` ignore rules while keeping `.env.example` | Repo owner; backend team; history-rewrite policy | S | Credential rotated; `backend/.env` no longer tracked; ignore rule prevents recurrence |
| RB-01 | **P0** | Upstream security closure | Fix Phase 12D `API-04`/`API-05` support self-grant/inspect; `AUTH-11`..`13` MFA challenge/revocation validation; `RBAC-POLICY-01`..`04` dashboard endpoint permissions; `PRIV-08` DELETED reactivation; Medium privacy/parser/idempotency defects | Backend team; Phase 12D test suites | L | Phase 12D rerun has 0 Critical and 0 High failures; all affected policy/privacy tests pass |
| RB-02 | **P0** | Dashboard data minimization | Refactor `dashboard-service.ts` to fetch only sections allowed by the session permissions; remove restricted data from BFF payload and DOM; keep backend guards as primary control | RB-01 | M | CONTENT_MANAGER/SUPPORT_AGENT BFF payload contains no MRR/health/audit sections; live role checks pass 14/14 |
| RB-03 | **P1** | Authenticated route boundary | Redirect unauthenticated/expired server requests from `(console)` to `/login?next=<safe>`; centralize 401 cookie clearing; consistent session-expired UX; harden `next` sanitizer | RB-01 auth contract; session helper | S-M | Direct unauthenticated requests to all console routes redirect; expired/revoked cookie clears and re-authenticates cleanly |
| RB-04 | **P1** | Permission-aware shell and navigation | Add route-permission map; filter or disable nav by role; remove hardcoded `PHASE 12C` copy and CTAs to placeholder/demo routes; show honest unavailable state | Permission catalog; auth summary; RB-03 | S | Each of five roles sees only authorized/available navigation; no fake CTAs remain |
| RB-05 | **P1** | API/BFF foundation | Implement `lib/api/client/*` transport, normalized errors/results, server adapter migration, shared BFF handler wrapper with Zod validation, Origin/CSRF checks, allowlisted routing, and timeout/cancellation | RB-01; dependency approval for Zod; Next.js 16 docs review | M | New modules use one shared client; invalid payloads return normalized 400/422; mutations pass Origin checks; browser has no token access |
| RB-06 | **P1** | Users module (ready scope) | Build `/users` with live `GET /users`, URL search/status filters, server pagination, table states; status suspension/restoration using `PATCH /users/:userId/status` with confirmation/reason; deletion-request queue/decision using verified endpoints | RB-01 (`PRIV-08`, deletion defects), RB-05; `admin.users.*` permissions | M-L | List reflects live records; filters/pagination work; allowed roles can suspend/reactivate safely; forbidden roles receive 403 UI; audit reason captured |
| RB-07 | **P1** | Support module | Replace `/support` demo with live ticket queue and `/support/[ticketId]` detail; assignment, priority, status, messages, internal notes, response history, CSAT display | RB-05; support backend endpoints; staff lookup permission; support logging policy | M-L | Ticket queue/detail match PostgreSQL; internal notes and replies work; role/visibility enforced server-side; demo notice/actions removed |
| RB-08 | **P1** | Farms module (ready scope) | Build `/farms` with live `GET /farms`, URL district/search filters, pagination, redacted columns; do not expose support-inspect until grant security is fixed | RB-01 (`PRIV-03`, `API-04`/`05`), RB-05 | M | Farm list matches live records and hides subscription data for unauthorized roles; no support inspection UI exists before backend fix |
| RB-09 | **P1** | Content module (species ready scope) | Build `/content` species management using `GET/POST /content/species`, validation, publish toggle, empty/error states; include announcements/campaigns only after targeting/idempotency fixes | RB-05; `admin.content.manage`; backend `OPS-10`/`API-21` fixes for campaigns | M | Species list/upsert works with Zod validation and audit feedback; campaign UI not enabled while targeting/idempotency fail |
| RB-10 | **P1** | Monitoring page (verified scope) | Build `/monitoring` using `GET /monitoring/overview?hours=`, API/DB/sync/storage/backup/provider cards, explicit `NOT_CONFIGURED` states, time-range URL state | RB-05; `admin.monitoring.read` | M | Monitoring data matches backend; provider-not-configured states are explicit; no invented jobs/error data |
| RB-11 | **P1** | Configuration page | Build `/configuration` for feature flags and app settings using verified GET/PUT endpoints with RHF/Zod validation, confirmations, and refresh/invalidation | RB-05; `admin.config.manage`; RHF/Zod approval | M | Flag/settings changes persist through BFF; validation and conflict/error handling work; confirmation/audit reasons captured |
| RB-12 | **P1** | Staff and roles page | Build `/admins` staff list and role/status controls using verified `/staff` endpoints; SUPER_ADMIN-only; no fake permission editor | RB-05; `admin.staff.manage`; RB-01 | M | Staff list/role/status changes work for SUPER_ADMIN; other roles see permission denied; MFA/policy rules visible |
| RB-13 | **P1** | Audit and backup modules | Build `/audit-logs` with filters/pagination/redacted diffs using `GET /audit-logs`; build `/backup` with status/history/trigger using verified endpoints and `NOT_CONFIGURED` handling | RB-05; `admin.audit.read`; backup permissions; `RBAC-POLICY-04` fix | M | Audit entries are immutable/read-only and redacted by role; backup operations reflect provider state and require confirmation |
| RB-14 | **P1** | Subscription operations (ready scope) | Build `/subscriptions` list with status filters/pagination using verified `GET /subscriptions` and plan/status/end-date/price edit via `PATCH /subscriptions/:farmId`; finance-role isolation | RB-01 (`RBAC-POLICY-01`/`02`), RB-05; backend query/pagination enhancement | M-L | Authorized finance roles see live subscriptions and can make audited changes; unauthorized roles receive 403; no payment/refund controls until backend exists |
| RB-15 | **P2** | Shared state and UI primitives | Extract shared `EmptyState`, `ErrorState`, `PermissionDenied`, `PageHeader`, `DataTable`, `FilterBar`, `ConfirmActionDialog`, `FormField`, `StatusBadge`; add missing dialog/textarea/tabs/switch/checkbox/pagination/toast/date primitives as consumed | Feature pilots; design approval | M | Modules use consistent states/dialogs/forms; route-level `error.tsx` and `not-found.tsx` exist; no duplicated one-off state logic |
| RB-16 | **P2** | TanStack Query and RHF/Zod adoption | Add approved dependencies; provide query client; migrate overview and each new module to query keys/invalidation; migrate forms to RHF+Zod; URL-backed filter state | Dependency approval; RB-05 | M | Mutations invalidate correct views; forms validate client/server; no duplicated server state in global stores |
| RB-17 | **P2** | Overview refactor and performance | Split 560-line overview into sections/hooks; cancel stale requests; remove duplicate `/auth/me`; evaluate server-prefetched initial data; lazy-load heavy charts after measurement; measure bundle/Web Vitals | RB-02, RB-05, RB-16 | M | Duplicate auth call removed; stale requests abort; client component reduced; measured route budget met |
| RB-18 | **P2** | Accessibility and responsive verification | Add skip link, focus management/route announcements, accessible chart alternatives, table/form/dialog keyboard patterns, 200% zoom/reflow checks, axe automation | Shared primitives; Playwright/Vitest setup | M | Critical routes pass automated and manual keyboard/screen-reader checks; no contrast/reflow blockers |
| RB-19 | **P2** | Test and CI foundation | Add Vitest/RTL unit/component tests and Playwright E2E for auth, redirects, role visibility, BFF errors, forms, confirmations, and live/record parity; add lint/build/test CI | Framework approval; stable modules | M | CI gates lint, type/build, unit, integration/E2E; role exposure regression tests fail before fixes |
| RB-20 | **P3** | Cleanup and metadata | Remove orphaned/demo services/components after replacement; correct README; add admin `noindex` metadata/headers; apply `server-only` to `api-config.ts`; review fonts | Feature replacements complete | S | No demo/orphan code in production imports; docs match architecture; admin pages not indexed |
| RB-21 | **P3** | Missing-domain expansion | Only after backend contracts exist: user detail/verification/activity/sessions; farm detail/owners/members/verification/activity; subscription plans/history/payments/refunds; feed/water/education/review/versioning; notification templates/targeting/scheduling/delivery; system errors/jobs; staff detail/security events; operator settings; backup restore | Backend design and implementation; security review | XL (split per domain) | Each domain has verified API contracts, permission model, redacted DTOs, then dedicated frontend phase |

## 4. Recommended Delivery Phases

### Phase AF-02 - Security Gate and Shell Hardening

- **Backlog:** RB-00, RB-01 (coordinate), RB-02, RB-03, RB-04.
- **Exit criteria:** tracked secret rotated and untracked; Phase 12D Critical/High closed; console redirect works; permission-aware nav; dashboard BFF/UI payloads minimized; role exposure tests pass.
- **Stop rule:** Do not start feature pages while P0 findings remain open.

### Phase AF-03 - API Foundation and Overview Stabilization

- **Backlog:** RB-05, RB-17 (initial), RB-19 (test skeleton).
- **Exit criteria:** shared client/BFF wrapper/Zod/CSRF active; duplicate `/auth/me` removed; overview decomposed and cancels stale requests; baseline performance measured.

### Phase AF-04 - Core Operations: Users, Farms, Support

- **Backlog:** RB-06, RB-07, RB-08, plus RB-15 primitives consumed by them.
- **Exit criteria:** directory/detail/ticket workflows live; PRIV-03 and API-04/05 resolved before farm support UI; destructive actions confirmed; role visibility tests pass.

### Phase AF-05 - Content, Monitoring, Configuration

- **Backlog:** RB-09, RB-10, RB-11, RB-16 adoption.
- **Exit criteria:** species/announcements/monitoring/config pages live within verified backend scope; campaign issues fixed or explicitly deferred; query invalidation/validation verified.

### Phase AF-06 - Finance, Governance, Audit, Backup

- **Backlog:** RB-12, RB-13, RB-14, plus backend dependency coordination for RB-21.
- **Exit criteria:** only authorized roles access financial/staff/audit/backup operations; subscription pagination/history contracts verified; audit diffs redacted; backup provider state accurately shown.

### Phase AF-07 - UX Completion, Accessibility, Performance, Cleanup

- **Backlog:** RB-15, RB-18, RB-19, RB-20, remaining RB-17/21 items as backend contracts become available.
- **Exit criteria:** all routes have five states, shared primitives used consistently, accessibility checks pass, performance budgets met, demo/orphan code removed, CI green.

## 5. Backend Dependency Register

| Dependency | Affected frontend work | Status | Required before |
|---|---|---|---|
| Tracked `backend/.env` (`DATABASE_URL`) | Release security gate | **Blocked (Critical)** | Any release |
| Phase 12D `API-04`/`API-05` support grant/inspect | Farm support inspection workflow | **Blocked (Critical)** | Any support-farm UI |
| Phase 12D `AUTH-11`..`13` MFA token validation | Authentication hardening/release | **Blocked (High)** | Production sign-off |
| Phase 12D `RBAC-POLICY-01`..`04` dashboard permissions | Overview sections, finance/audit/monitoring views | **Blocked (High)** | Overview/module release |
| Phase 12D `PRIV-08` DELETED reactivation | User status actions | **Blocked (High)** | Users module |
| Phase 12D `PRIV-03` farm subscription exposure | Farm registry DTO | **Blocked (Medium)** | Farms list for support roles |
| Phase 12D `PRIV-07`/`PRIV-09` deletion residuals/repeat execute | Deletion-request UI | **Blocked (Medium)** | Deletion workflow |
| Phase 12D `OPS-10` campaign targeting, `API-21` duplicate dispatch | Notifications/campaign UI | **Blocked (Medium)** | Campaign dispatch UI |
| Phase 12D `API-17`/`API-18` malformed/oversized JSON 500 | BFF error normalization | **Blocked (Medium)** | Error-contract acceptance |
| Phase 12D `RBAC-POLICY-05` MFA policy | Role/MFA enforcement | **Blocked (Medium)** | Staff/security sign-off |
| Missing user detail/verification/activity/session-admin endpoints | User detail & management | **Not available** | RB-21 user expansion |
| Missing farm detail/owner/member/verification/activity endpoints | Farm detail & workflows | **Not available** | RB-21 farm expansion |
| Missing subscription plans/history/payment/refund endpoints | Billing workflows | **Not available** | RB-21 billing expansion |
| Missing feed/water-quality/education/review/versioning endpoints | Full content management | **Not available** | RB-21 content expansion |
| Missing notification template/scheduling/delivery endpoints | Notifications module | **Not available** | RB-21 notifications expansion |
| Missing system-error/background-job endpoints | Monitoring expansion | **Not available** | RB-21 monitoring expansion |
| Missing operator preferences endpoint | `/settings` | **Not available** | RB-21 settings expansion |
| Backup provider `CLOUD_BACKUP_BUCKET` configuration | Backup trigger/monitoring | **NOT_CONFIGURED** | Backup operations use state only until configured |

## 6. Definition of Done for Every Module

- Feature-specific route/page with business workflow (not `ModulePlaceholder`).
- Verified backend endpoint(s) and typed service/BFF contract.
- Server-enforced permissions; correct UI for forbidden roles.
- Loading skeleton, error, empty, permission-denied, and success states.
- URL-backed search/filter/pagination where relevant.
- Validated forms; confirmation for destructive actions; accessible error feedback.
- Data reconciliation test against backend/PostgreSQL.
- Role-visibility and keyboard/accessibility tests.
- No demo data, fake local action, or hardcoded API URL.

## 7. Final Instruction

AF-01 ends here. Do not modify application code, install dependencies, delete components, or implement modules until the next instruction.

**STOP after the audit - wait for the next implementation instruction.**
