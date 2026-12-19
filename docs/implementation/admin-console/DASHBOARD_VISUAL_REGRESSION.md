# PukurBondhu Admin Console — Dashboard Visual Regression

**Phase:** 12C — Efferd Dashboard → Live API Integration  
**Date:** 2026-12-18  
**Verified Build:** Next.js 16.5.3 production server (`next start -p 3120`), backend on `http://127.0.0.1:4000`, live Neon PostgreSQL  
**Viewport:** 1440×900 CSS px (desktop headless Chrome)  
**Screenshots:** `docs/implementation/admin-console/screenshots/`

---

## 1. Efferd Foundation Preservation

The Phase 12C dashboard keeps the Efferd Dashboard-3 foundation intact — no redesign of sidebar, header, cards, charts, typography or spacing:

- **Shell:** inset collapsible sidebar with the same brand mark, `New Ticket` action, search button, grouped navigation, active-route pill, side promo card and footer `Settings`; header with sidebar trigger, breadcrumb (`PukurBondhu Admin > Overview`), role badge, icon buttons and avatar/account menu.
- **Surfaces:** flat `shadow-none` cards with the same border, radius and muted card headers; PukurBondhu tokens (`#0B6657` primary, `#FAFBF9` background, `#F4F8F6` sidebar, `#E3EAE5` border) unchanged.
- **Typography:** Inter for Latin/numerals and Noto Sans Bengali for Bangla copy/farm names; same heading/description/footnote scale.
- **Grid cadence:** `grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4`, with the same span rhythm (chart `lg:col-span-3` + donut `1`, `2 + 2`, bottom triad `1 + 2 + 1`).
- **Data widgets:** Recharts area/bar/donut/trend primitives, `DashboardStats` KPI cards, `PlatformHealthList`, `RecentFarmSignups` table and `ActivityFeed` keep their Efferd styling.

### Phase 12C page composition

1. **Header strip:** `Platform Overview` + system-tone badge (`Live` / `Degraded` / `Critical` / `Unknown`), bilingual live subtitle (range, DB status, API samples in last hour), `Support Tickets →`.
2. **Toolbar:** `Live backend telemetry` badge, `Updated HH:MM`, range selector (`Last 7/14/30/60/90 days`), `Refresh`, `Export JSON` (authorized roles only).
3. **KPI rows:** 8 cards in two 4-column rows — Registered Users, Active Users (24h), Active Farms, Total Ponds, Active Subscriptions, New Registrations, Monthly Active Users, Monthly Recurring Revenue.
4. **Charts row:** Active sessions / New registrations area chart (`3 cols`) + Subscription mix donut (`1 col`).
5. **Charts row:** Farm growth bar chart (`2 cols`) + API error rate trend card (`2 cols`).
6. **Operations triad:** Platform health list (`1 col`) + Recent farm registrations table (`2 cols`) + Recent administrative activities feed (`1 col`).

---

## 2. Visual & UX Fixes Applied in Phase 12C

| Fix | File(s) | Why |
| :--- | :--- | :--- |
| Removed "No comparison period" placeholder row from KPI cards; stopped truncating the footnote (`min-w-0 flex-1 text-muted-foreground`) | `admin/src/components/dashboard/stats.tsx` | Backend has no comparison period; placeholder was noise and footnotes were clipped. |
| Removed "No comparison" badge and unused `Badge` import from the trend card | `admin/src/components/dashboard/metric-trend-line-card.tsx` | Same reason — no invented comparison state. |
| Removed hardcoded `"18"` badge from sidebar "Support Tickets" | `admin/src/lib/navigation.ts` | Stale demo number; support API wiring is Phase 12D. |
| Sidebar promo updated to `PHASE 12C` / "Live telemetry connected" / "Efferd foundation · PukurBondhu backend." | `admin/src/components/layout/latest-change.tsx` | Reflects actual live state instead of Phase 12A demo copy. |
| Header role badge streamed from the server shell via `AdminSessionProvider` (server component inside `<Suspense>`), removing the client "Signed out" flash and the custom `pb-admin-session` event bridge | `admin/src/components/layout/app-shell-wrapper.tsx`, `admin/src/app/(console)/layout.tsx` | Eliminated hydration mismatch (SSR test: role badge present, "Signed out" absent). |
| Fixed Overview scrolling: outer `SidebarInset` no longer traps the page; inner `<main>` is `flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-6` | `admin/src/components/layout/app-shell.tsx` | Bottom cards were unreachable at 1440×900 before the fix. |
| Platform health list expanded to 9 rows — API status, API latency, Error rate, Database status, Sync queue, Failed sync jobs, Crash & ANR telemetry, Backup status, Cloud backup provider — with explicit `Healthy` / `Degraded` / `Critical` / `Unknown` / `Not configured` values | `admin/src/features/overview/components/pukurbondhu-overview.tsx` | Covers all required operational signals honestly. |
| API error-rate card shows live 1-hour rate + badge and an explicit "Daily error-rate history is not exposed by the backend; the live 1-hour rate is shown above." message; fabricated daily error rows removed | `admin/src/features/overview/components/api-error-health-chart.tsx`, `pukurbondhu-overview.tsx` | No synthetic trend line. |
| Farm registry card is permission-aware: without `admin.farms.read` it shows "Farm registry access is not granted to your role", hides the table and hides "View all farms" | `admin/src/features/overview/components/recent-farm-signups.tsx`, `pukurbondhu-overview.tsx`, `admin/src/lib/server/dashboard-service.ts` | Prevents a 403 from breaking the whole dashboard for restricted roles. |
| Error, permission-denied and auth-expired states rendered as Efferd cards with Retry / Sign in actions; success clears the error state | `admin/src/features/overview/components/dashboard-states.tsx`, `pukurbondhu-overview.tsx` | Production-grade failure handling without fake stats; also fixed the error card persisting after a successful Retry. |
| Sign out performs a full navigation to `/login` (`window.location.replace`) | `admin/src/components/layout/nav-user.tsx` | Prevented the client router cache from re-displaying the previous MFA step after logout. |
| Login `next` redirect sanitized (single `/`, no `//`) | `admin/src/app/login/page.tsx` | Open-redirect hardening. |

---

## 3. Screenshot Inventory

### Phase 12A reference captures (unchanged)

| File | State |
| :--- | :--- |
| [desktop-overview-top.png](./screenshots/desktop-overview-top.png) | Efferd overview layout reference (Phase 12A demo telemetry). |
| [desktop-overview-bottom.png](./screenshots/desktop-overview-bottom.png) | Efferd overview bottom triad reference. |
| [desktop-support.png](./screenshots/desktop-support.png) | Support view reference. |
| [mobile-overview.png](./screenshots/mobile-overview.png) | Mobile responsive reference. |

### Phase 12C live captures (`1440×900`)

| File | Route / state | What it verifies |
| :--- | :--- | :--- |
| [phase12c-overview-unauth.png](./screenshots/phase12c-overview-unauth.png) | `/` without session | Header `Signed out` badge; "Administrator sign-in required" card with Sign in / Retry; no figures, no Export button. |
| [phase12c-login-mfa.png](./screenshots/phase12c-login-mfa.png) | `/login` (MFA step) | Standalone login layout outside the console shell; "Two-factor verification" card with secure-session badge. |
| [phase12c-overview-30d-top.png](./screenshots/phase12c-overview-30d-top.png) | `/` authenticated, 30 days, top | SSR `SUPER ADMIN` badge + identity; `Live` badge; live KPIs `6 / 3 / 6 / 12 / 3 / 6 / 3 / BDT 747`; Active sessions chart with `DAU 3 · MAU 3 (100% ratio)`; Subscription mix `BDT MRR BDT 747.00`, `6 subscriptions · 3 plans (live)`. |
| [phase12c-overview-30d-bottom.png](./screenshots/phase12c-overview-30d-bottom.png) | `/` authenticated, 30 days, scrolled to bottom | Platform health (9 live rows incl. `Not configured` states, `PostgreSQL ping 49 ms`), Recent farm registrations (5 newest of `6 total`), Recent administrative activities (actor/action/target/result/time). |
| [phase12c-overview-7d.png](./screenshots/phase12c-overview-7d.png) | `/?days=7` | Range switch reflected in URL, subtitle ("last 7 days"), KPI footnote ("Within 7-day window") and chart window. |
| [phase12c-nav-menu.png](./screenshots/phase12c-nav-menu.png) | Account menu open (keyboard) | Identity (`Phase 12C Verification Admin`, `Super Admin`, email), navigation items and destructive `Sign out`. |
| [phase12c-dashboard-error.png](./screenshots/phase12c-dashboard-error.png) | Simulated 500 failure | "Dashboard data unavailable" card, code/status/message (`BACKEND_ERROR · HTTP 500 · Simulated outage`), Retry; no KPI/chart figures; toolbar remains. |
| [phase12c-permission-denied.png](./screenshots/phase12c-permission-denied.png) | Simulated 403 | "Permission denied" card with `Role lacks admin.dashboard.read.` and backend guard/audit note. |
| [phase12c-auth-expired.png](./screenshots/phase12c-auth-expired.png) | Simulated 401 | "Administrator sign-in required" card with Sign in and Retry actions. |
| [phase12c-role-content-manager.png](./screenshots/phase12c-role-content-manager.png) | `CONTENT_MANAGER` session, bottom | Role badge `CONTENT MANAGER`; dashboard still populated; farm card shows "Farm registry access is not granted to your role" / "Your administrator role does not include farm registry access." with no table and no "View all farms". |
| [phase12c-e2e-summary.json](./screenshots/phase12c-e2e-summary.json) | E2E result record | Machine-readable 40/40 PASS results from the final run. |

---

## 4. Comparison Against the Efferd Reference

| Aspect | Efferd / Phase 12A reference | Phase 12C live dashboard | Verdict |
| :--- | :--- | :--- | :--- |
| Sidebar / header / account menu | Inset sidebar, breadcrumb, icon buttons, avatar | Same structure and spacing; role badge now driven by live session | Preserved |
| Card surfaces & typography | Flat bordered cards, Inter + Noto Sans Bengali | Same tokens, radii, header/footnote styles | Preserved |
| Top KPI cards | 4 demo cards with delta chips and `Demo` badges | 8 live cards in 2 rows of 4 with `Live` badges and descriptive footnotes; no delta chip | Intentional (live scope + honest values) |
| DAU/MAU chart | Demo area chart with delta badge and 30-day selector in-card | Live area chart, metric selector (`Active Sessions` / `New Registrations`), DAU/MAU ratio badge, range selector in toolbar | Preserved primitive, live data |
| Subscription mix | Demo donut with growth badge | Live donut by plan with backend MRR badge; no invented growth % | Preserved primitive, honest data |
| Registrations / API error rate row | Stacked capsule demo bars + synthetic error-rate line | Farm growth bars (live) + API error-rate card with live 1-hour badge and explicit no-history message | Preserved primitives, no fabricated line |
| Bottom triad | Demo health rows, demo farm table, demo activity feed | 9 live health rows, live farm table (permission-aware), live audit feed; same card heights and footer links | Preserved layout, live data |
| Sidebar promo | "PHASE 12A · PukurBondhu Admin Shell" | "PHASE 12C · Live telemetry connected" | Updated to reality |
| Stale artifacts | Hardcoded `18` badge, "Demo Telemetry" header badge, demo notice | Removed | Fixed |

### Deliberate, honest differences

- **5 of 6 farms shown:** the Recent farm registrations card requests `page=1&pageSize=5` (newest first) and shows `6 total` in its description. This is the intended bounded overview snapshot; `/farms` (Phase 12D) will provide the full paginated registry.
- **Truncated health labels in the 1-column card:** long names such as "Crash & ANR telemetry" and "Cloud backup provider" truncate with ellipsis in the narrow column, matching Efferd's list behavior; the value column stays fully visible (`Not configured`, counts, latency). Descriptions are similarly ellipsized.
- **API error-rate card shows a single live badge** rather than a daily line, because the backend exposes only last-hour metrics.
- **No revenue/subscription trend charts** because the backend exposes only plan/status counts and total MRR (shown in the Subscription mix card).

---

## 5. Visual Regression Assertions (Automated)

From the 40-check headless-Chrome run (see `DASHBOARD_API_VERIFICATION.md`):

- Viewport `1440×900`; screenshots captured for every state listed above and reviewed.
- Inner `<main>` scroll container: `scrollHeight 2130 > clientHeight 828`, scrolled to `scrollTop 1302` — bottom triad reachable and captured.
- All required lower cards present in DOM/text: Farm growth, API error rate, Platform health, Recent farm registrations, Recent administrative activities, Failed sync jobs, Crash & ANR telemetry, Cloud backup provider, Backup status.
- KPI values rendered exactly as returned by the BFF (`6, 3, 6, 12, 3, 6, 3, BDT 747`); no `No comparison period` text.
- Error / 403 / 401 states show their cards and contain no KPI values; Retry/Refresh recovery restores the dashboard and removes the error card.
- Unauthenticated view shows `Signed out` badge + sign-in-required card; authenticated view shows `SUPER ADMIN` and no `Signed out`.
- `CONTENT_MANAGER` view shows role badge and farm-registry permission notice.
- Sign-out lands on `/login` with the fresh email/password form (no stale MFA step).

---

## 6. Command Reference

```powershell
# Build and start the verified admin production server
cd admin
npm run build
$env:PUKURBONDHU_API_ORIGIN = "http://127.0.0.1:4000"
$env:ADMIN_COOKIE_SECURE = "false"
node node_modules\next\dist\bin\next start -p 3120

# Headless-Chrome E2E (temporary harness, outside repo)
node "$env:TEMP\pb_cdp_e2e_12c_v2.mjs"
```