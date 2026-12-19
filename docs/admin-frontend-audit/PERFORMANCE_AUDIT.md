# PukurBondhu Admin Console - Performance Audit

**Phase:** AF-01  
**Audit date:** 2026-12-18  
**Method:** Source inspection plus read-only `npm run lint` and `npm run build`. No dependencies were installed and no application code was changed.

## 1. Verification Results

| Check | Command | Result |
|---|---|---|
| ESLint | `npm run lint` | **PASS** - exit 0, no findings |
| Production build | `npm run build` | **PASS** - Next.js 16.5.3 (Turbopack); config evaluated in 21 ms; compiled in 1017 ms; TypeScript finished in 1261 ms; 23/23 static pages generated in 372 ms |
| Route classification | Build output | `/login` static; `/` and all console module routes partial prerender; 6 `/api/admin/*` handlers dynamic; `/_not-found` generated |
| Test suite | `package.json` / source scan | No test script or admin test files |

### Measurement limits

- Next.js 16 build output did not print First Load JS or per-route byte sizes. No bundle-size figures are claimed.
- No Lighthouse, Chrome trace, Web Vitals, or React Profiler run was performed in AF-01.
- Runtime performance against production-scale data was not measured. The findings below are structural and verified from source/build behavior only.
- No performance optimization was applied in this audit-only phase.

## 2. Structural Performance Profile

### 2.1 Route and rendering strategy

- `/login` is static and does not require backend data for first paint.
- `/` is a partial-prerender route whose server page wraps the client `PukurBondhuOverview` in Suspense. Telemetry is not prefetched on the server; it is requested after hydration.
- Console layout is server-rendered and calls backend `/auth/me` for every console navigation/load before passing the summary to the client provider.
- Each console route currently shares one `DashboardSkeleton` loading boundary.
- The 6 BFF routes are dynamic and execute on demand.

### 2.2 Initial overview request waterfall

On a cold authenticated `/` load:

1. Server console layout calls `GET /auth/me` (1 upstream request).
2. Client hydrates and requests `GET /api/admin/dashboard?days=N` from the browser.
3. Dashboard BFF reads the session and calls, in parallel:
   - `/auth/me` again (duplicate);
   - `/dashboard/overview`;
   - `/dashboard/user-analytics`;
   - `/dashboard/farm-analytics`;
   - `/dashboard/subscription-analytics`;
   - `/dashboard/system-health`;
   - `/dashboard/recent-activities?limit=8`.
4. If `admin.farms.read` exists, a further `/farms?page=1&pageSize=5` call runs after the first parallel batch.

This totals **8 upstream calls per overview load (9 with recent farms)**, including a duplicate `/auth/me`, before accounting for backend query work. Every range change or Refresh repeats the dashboard batch.

### 2.3 Data fetching and caching

- All server upstream requests use `cache: "no-store"`; the browser dashboard request also uses `cache: "no-store"`.
- No query cache, request deduplication, stale-while-revalidate behavior, or shared cache layer exists because TanStack Query is not installed.
- The overview uses a request counter to ignore stale responses, but does not abort previous browser requests with `AbortController`.
- The BFF always fetches subscription, health, and recent-activities data, even for roles that should not receive it. This is a security issue and also unnecessary backend/browser work.
- The 8-second server timeout protects backend calls from hanging indefinitely; browser fetches have no timeout.

### 2.4 Client bundle and chart rendering

- `features/overview/components/pukurbondhu-overview.tsx` is a **560-line `"use client"` component** containing fetch orchestration, range state, permission checks, KPI mapping, health mapping, export, and layout composition.
- All overview chart components import Recharts client code statically. No `next/dynamic`, `React.lazy`, or other code splitting was found in `admin/src`.
- The overview renders 8 KPI cards plus active-users, subscription-mix, farm-growth, API-error, platform-health, recent-farm, and activity sections in one client feature. Charts are not lazy-loaded on visibility.
- No render profiling was performed; the risk is structural: Recharts and all overview sections are in the initial overview client payload.

### 2.5 Tables, lists, and data volume

- No real data tables exist yet; all list modules are placeholders.
- The backend already enforces `pageSize` max 50 for `/users` and `/farms`; `/subscriptions` returns the latest 50; overview recent activities use `limit=8` and recent farms use `pageSize=5`.
- When tables are implemented, server-side pagination/filtering should be mandatory; client-side rendering of unbounded arrays would not scale.
- `components/ui/table.tsx` is a client primitive; virtualization strategy should be decided only when real row counts and columns are known.

### 2.6 Fonts and assets

- `app/layout.tsx` declares 8 local WOFF2 files: Inter at 4 weights (96,744 bytes total) and Noto Sans Bengali at 4 weights (186,968 bytes total) - **283,712 bytes (~277 KiB) total font assets**.
- Both families use `display: "swap"` and `preload: false`.
- No `next/image` or `<img>` usage exists in `admin/src`; image-optimization behavior is not yet exercised.
- No large icon library subsetting/code-splitting is implemented; `lucide-react` icons are imported per component, which is generally tree-shakeable.

### 2.7 Dependencies and configuration

- Dependency set is lean for the current scope: no Axios, lodash, moment, Redux, or chart library beyond Recharts; TanStack Query/RHF/Zod are absent (planned for adoption, not currently installed).
- `admin/next.config.ts` enables `cacheComponents: true` and `partialPrefetching: true`, plus the Turbopack Tailwind CSS rule. Build succeeds with both enabled, but behavior under full data-heavy navigation has not been profiled.
- `shadcn` and `radix-ui` are listed as runtime dependencies; verify actual import/use footprint during future bundle analysis rather than assuming bloat.

## 3. Findings

| ID | Priority | Finding | Evidence | Impact | Recommendation |
|---|---|---|---|---|---|
| AF-P-01 | **P2** | Duplicate `/auth/me`, no request dedup, and 8-9 upstream calls per overview load. | Layout + `dashboard-service.ts`; all fetches `no-store`. | Adds latency and backend load on every load and range change. | Reuse session summary within the request or consolidate overview BFF calls; permission-gate optional datasets. |
| AF-P-02 | **P2** | Overview is a 560-line client monolith with static Recharts imports and no code splitting. | `pukurbondhu-overview.tsx`; no `next/dynamic`/lazy usage in source scan. | Larger initial client payload and unnecessary chart/hydration work. | Split data hooks, view sections, and below-fold charts; evaluate dynamic imports for heavy chart sections after measuring. |
| AF-P-03 | **P2** | Stale browser requests are ignored but not aborted. | Request counter in overview; no `AbortController` in browser fetch. | Rapid range changes can leave unnecessary network work in flight. | Use a shared HTTP client with `AbortSignal`; cancel prior request on range change/unmount. |
| AF-P-04 | **P2** | Dashboard BFF fetches restricted data even for unauthorized roles. | Unconditional subscription/health/activities calls in `dashboard-service.ts`. | Wasted backend/DB work and a P0 confidentiality issue. | Fix permissions first; only fetch sections required for the role and page. |
| AF-P-05 | **P2** | Every console route shares a dashboard-shaped skeleton. | `app/(console)/loading.tsx`. | Poor perceived performance/layout shift on future table/form routes. | Add feature-specific loading skeletons. |
| AF-P-06 | **P3** | Font assets total ~277 KiB across 8 files, all `preload: false`. | Font file sizes in `admin/src/assets/fonts/`; `app/layout.tsx`. | Potential font payload/swap work; actual browser loading depends on glyphs/weights used. | Measure actual font requests in production; remove unused weights or subset after bilingual content requirements are stable. |
| AF-P-07 | **P3** | No performance measurement or budgets in the repository. | No Lighthouse/Web Vitals/CI scripts; build emits no size table. | Regressions cannot be detected objectively. | Add route-level Web Vitals and bundle-size checks during implementation; define budgets after baseline measurement. |
| AF-P-08 | **P3** | No image pipeline is exercised. | No `next/image`/`<img>` usage. | Future logos/uploads could bypass optimization if added ad hoc. | Establish `next/image`/asset rules when the first image-bearing feature is implemented. |

## 4. Prioritized Performance Plan

### Before feature expansion

1. Fix Phase 12D authorization blockers and remove over-fetching from dashboard composition.
2. Reuse the server-loaded session summary instead of repeating `/auth/me` in the dashboard BFF.
3. Introduce the shared HTTP client with cancellation/timeout and move overview loading to it.
4. Measure the current overview baseline (route bundle, server timing, P95 request time, Web Vitals) before optimizing blindly.

### During module implementation

5. Server-prefetch initial page data where auth and Next.js caching rules allow; use client queries for filters/pagination/mutations.
6. Keep server-side pagination for every table; use URL state and debounced filters.
7. Split large client pages into section components; lazy-load below-fold charts and heavy dialogs/editors where measurement supports it.
8. Avoid duplicate providers/client wrappers; keep the root shell lightweight.
9. Use targeted `staleTime` and invalidation for reference/list data; keep sensitive/no-store semantics where required.

### After functional completion

10. Audit actual font requests and unused weights.
11. Run Lighthouse/Web Vitals on login, overview, users, farms, support, and audit logs with representative data; set budgets and CI checks.

## 5. Performance Acceptance Criteria

- No initial page load performs duplicate auth requests for the same user context.
- Every list/table uses server-side pagination and does not load unbounded rows.
- Browser requests are cancellable and have bounded timeouts.
- Overview route bundle and chart loading are measured and within an agreed budget.
- No restricted dataset is fetched for roles that cannot view it.
- Core admin routes have verified loading, empty, and error behavior without layout collapse.
- Performance metrics are captured in CI before production sign-off.
