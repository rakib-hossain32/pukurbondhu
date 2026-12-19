# PukurBondhu Admin Console - Loading, Error, Empty, and Permission State Audit

**Phase:** AF-01  
**Audit date:** 2026-12-18  
**Scope:** Route-level and feature-level loading, error, empty, success, permission-denied, retry, and confirmation states

## 1. State Infrastructure Inventory

| Mechanism | Existing implementation | Coverage |
|---|---|---|
| Route `loading.tsx` | `app/(console)/loading.tsx` renders `DashboardSkeleton` | All console routes share one dashboard-shaped skeleton |
| Route `error.tsx` | None | No route-segment error boundary |
| `global-error.tsx` | None | No custom global fallback |
| `not-found.tsx` | None | Uses generated `/_not-found` |
| `Suspense` | `(console)/layout.tsx`, `(console)/page.tsx`, `login/page.tsx` | Shell, overview page wrapper, and `useSearchParams` boundary |
| Overview initial skeleton | `PukurBondhuOverview` loading state and dashboard `Suspense` fallback | Overview only |
| Error presentation | `DashboardErrorState` for 401, 403, and generic failures; login inline errors | Overview and login only |
| Empty presentation | Overview `isEmpty` banner; chart/card empty messages; recent farms and activity feed empty messages | Overview only; data-specific components |
| Permission-denied presentation | `DashboardErrorState` handles 403 for the dashboard request | No shared page-level permission-denied state |
| Mutation success/error feedback | None live | No live mutations exist yet |
| Destructive confirmation | None | No live destructive actions exist yet |

## 2. Route-by-Route State Matrix

| Route | Loading | Error | Empty | Success | Permission denied | Not found |
|---|---|---|---|---|---|---|
| `/login` | Submit button text `Signing in...` / `Verifying...` and disabled state; no route loading file | Inline `role="alert"` for login/enroll/verify failures | N/A | `router.replace(nextPath)` + refresh | N/A | N/A |
| `/` overview | `DashboardSkeleton` during initial load; refresh button spinner while request is in flight; stale request counter; failed refresh clears data | 401 sign-in card; 403 permission-denied card; generic retry card; failed refresh discards prior data and shows the error card | `isEmpty` banner; KPIs show zero; per-chart/card messages for no activity, no farm registrations, no subscription data, no API samples, no backup runs, no activities, no recent farms | Full live dashboard | 403 error card | No detail route |
| `/support` | None; synchronous static snapshot | None | None | Static demo renders immediately | None | No ticket detail route |
| `/users` | None | None | None | Placeholder only | None | No detail route |
| `/farms` | None | None | None | Placeholder only | None | No detail route |
| `/subscriptions` | None | None | None | Placeholder only | None | No detail route |
| `/content` | None | None | None | Placeholder only | None | No detail route |
| `/notifications` | None | None | None | Placeholder only | None | No detail route |
| `/monitoring` | None | None | None | Placeholder only | None | No detail route |
| `/configuration` | None | None | None | Placeholder only | None | No detail route |
| `/admins` | None | None | None | Placeholder only | None | No detail route |
| `/audit-logs` | None | None | None | Placeholder only | None | No detail route |
| `/backup` | None | None | None | Placeholder only | None | No detail route |
| `/settings` | None | None | None | Placeholder only | None | No detail route |

## 3. Overview State Behavior (Verified)

### Loading and refresh

- The route-level Suspense boundary renders `DashboardSkeleton` for the overview wrapper.
- `PukurBondhuOverview` also renders `DashboardSkeleton` while `loading && !data`.
- A refresh sets `isRefreshing` and disables toolbar Refresh and Export buttons while the request is in flight; existing data remains visible until the response arrives.
- A monotonic request counter discards stale responses when range changes or refreshes overlap. It does not abort the previous browser request.
- Range changes update the `days` URL query parameter (`7`, `14`, `30`, `60`, `90`); invalid values fall back to `30`.

### Error handling

- If no data exists and the BFF fails:
  - `401` or `NO_SESSION` / `ADMIN_SESSION_REVOKED`: `Administrator sign-in required` card with Sign in and Retry actions.
  - `403`: `Permission denied` card stating backend authorization denied the request.
  - Other status/network failure: `Dashboard data unavailable` card with Retry and error code/status/message; it explicitly states no sample data was substituted.
- If a refresh fails after data was loaded, `setData(null)` discards the prior view model and the full error card replaces the dashboard; stale data is not retained.
- The component contains an inline error card above the dashboard for the `error && data` case, but every error path sets `data` to `null`, so that branch is currently unreachable.
- Browser network errors map to status `0` and code `NETWORK_ERROR`.
- No `error.tsx` exists to catch render exceptions in the overview or shell.

### Empty states

- Database-wide empty state: `data.isEmpty` renders a dashed notice stating no users, farms, ponds, or subscriptions exist yet; KPI values remain zero.
- KPI/chart/card empty messages are implemented for:
  - active-users chart (`No user activity recorded in this window`);
  - farm-growth chart (`No farm registrations in this window`);
  - subscription-mix chart (`No subscription data yet`);
  - API error card when no telemetry samples exist or daily history is unavailable;
  - recent farm signups (`No farms registered yet`);
  - activity feed (`No administrative activity recorded yet`);
  - backup runs and API samples in health rows.
- These are good local patterns, but are one-off components rather than a shared empty-state system.

### Success and export

- Successful data rendering shows `Live backend telemetry`, generated timestamp, KPIs, charts, health list, recent farms, and activity feed.
- JSON export is available only when `admin.dashboard.read` is present and builds a blob from loaded data; this is a client-side permission check, not authorization.

## 4. Login State Behavior (Verified)

- Busy state disables submit buttons and changes labels.
- Errors are displayed inline with `role="alert"`.
- MFA challenge state is stored only in React state and is not persisted across reload.
- No `error.tsx` or route-level loading file exists for login.
- No form-level schema validation or field-level server error mapping is implemented.
- Enrollment displays `otpauthUri`, base32 secret, and recovery codes as plain text; there is no guided secure-storage/copy warning beyond the label.
- `next` redirect is sanitized to paths starting with `/` and not `//`; hardening against backslashes and encoded bypasses is still needed.

## 5. Support and Placeholder Behavior

- `/support` reads a synchronous static snapshot; therefore it has no loading, error, empty, or permission state. It displays `DemoDataNotice` so it is at least labeled as demo data.
- All 11 placeholder pages render immediately with planned-capability text. They have no loading/error/empty/success/permission states and no API calls.
- No placeholder page checks whether the current role can access its planned module.

## 6. Missing Operational States

The following states are required by the brief and are absent for real administrative modules:

- Feature-specific skeletons for tables, detail panels, forms, and charts.
- Route-level `error.tsx` boundaries with reset and error IDs.
- Standard `not-found.tsx` for unknown routes/items.
- Shared `PermissionDenied` state with role/contact guidance and no retry loop.
- Table empty states with filter-aware messaging (`No users match these filters` vs `No users exist`).
- Search/filter loading, debounce, and clear/reset behavior.
- Pagination loading and page-change error handling.
- Form validation errors, server field errors, dirty-state handling, and save success/failure.
- Confirmation dialogs for suspension, reactivation, deletion decisions, role changes, backup trigger, campaign dispatch, and configuration changes.
- Mutation pending/idempotency feedback and query invalidation after success.
- Toast/inline success feedback with accessible announcements.
- Session-expired handling that clears stale cookies and redirects consistently.

## 7. Findings

| ID | Priority | Finding | Evidence | Impact | Recommendation |
|---|---|---|---|---|---|
| AF-S-01 | **P1** | No route-level error boundaries or custom not-found page. | Only `(console)/loading.tsx` exists; no `error.tsx`, `global-error.tsx`, or `not-found.tsx`. | Runtime errors fall to generic framework UI; no reset/context/request ID. | Add segment `error.tsx` for `(console)` and login plus branded `not-found.tsx`; log client error IDs safely. |
| AF-S-02 | **P1** | No loading/error/empty/permission states for 11 placeholder modules. | Placeholder pages are static; no API calls or state components. | Future modules have no established pattern; current shell masks missing functionality. | Build shared state components and require all five states per feature page before acceptance. |
| AF-S-03 | **P2** | One DashboardSkeleton is reused for every console route. | `app/(console)/loading.tsx`. | Wrong visual shape for tables, details, and forms; causes layout shift. | Add per-feature `loading.tsx` or feature-level Suspense skeletons. |
| AF-S-04 | **P2** | Overview refresh does not abort prior browser request; only ignores stale response. | `requestCounter` ref in `pukurbondhu-overview.tsx`; no AbortController. | Wasted requests/bandwidth and delayed cleanup on quick range switches. | Use `AbortController` in the shared HTTP client and pass signal through range changes/unmount. |
| AF-S-05 | **P2** | No shared empty/error/permission components. | Overview implements local cards; other routes none. | State presentation will drift across modules. | Extract shared `EmptyState`, `ErrorState`, `PermissionDenied`, and `InlineError`. |
| AF-S-06 | **P2** | No operational form, confirmation, or success feedback infrastructure. | No live mutation forms/dialogs/toasts; no RHF/Zod. | High-risk actions cannot meet validation/confirmation/accessibility standards. | Add FormField, AlertDialog, toast, and mutation state patterns with first operations. |
| AF-S-07 | **P2** | 401 session invalidation is inconsistent between BFF routes. | `/auth/me` clears cookie on upstream 401; `/dashboard` does not. | Users can remain in stale-cookie error loops. | Centralize 401 cookie clearing in the BFF handler wrapper. |
| AF-S-08 | **P3** | Overview uses hardcoded British/English copy and fixed 1-hour API health caveats; localization architecture is not defined. | `overview` copy; all strings inline English plus Bengali brand labels. | Bilingual product expansion would require broad refactor. | Decide localization/string strategy before building many modules; avoid scattered copy constants. |

## 8. Target State Contract per Page

Every production page must implement, as applicable:

1. **Initial loading:** route skeleton or feature Suspense matching final layout.
2. **Refreshing:** keep previous data visible with an explicit refreshing indicator.
3. **Error:** actionable error state with retry, request ID, and no fake fallback data.
4. **Empty:** distinguish truly empty vs filter-empty, with next action.
5. **Permission denied:** explain missing permission and avoid repeated unauthorized retries.
6. **Not found:** route/item-specific not-found for detail pages.
7. **Success:** confirmed state after mutation plus query invalidation and toast/inline confirmation.
8. **Destructive confirmation:** modal confirmation, reason capture when required, pending state, and safe cancel.
9. **Accessibility:** announcements (`aria-live`), focus management, keyboard operation, and accessible names.

Acceptance requires these states to be exercised by component/integration tests, not only visually inspected.
