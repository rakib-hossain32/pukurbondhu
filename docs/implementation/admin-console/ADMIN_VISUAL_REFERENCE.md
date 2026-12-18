# PukurBondhu Admin Console — Visual & Verification Reference

**Phase:** 12A  
**Verified Production Server Build:** Next.js `16.5.3` (`npx next start -p 3120`)  
**Screenshot Captures:** `docs/implementation/admin-console/screenshots/`

---

## 1. Visual Composition & Design Preservation

Efferd Dashboard-3's exact 4-column desktop grid cadence (`grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4`) is preserved across both primary views:

1. **Row 1 (`1 + 1 + 1 + 1`):** 4 KPI summary cards (`Registered Users: 1,482`, `Active Farms: 624`, `Registered Ponds: 2,940`, `Active Subscriptions: 418`).
2. **Row 2 (`3 + 1`):** `Daily Active Users (DAU)` / `Monthly Active Users (MAU)` gradient `AreaChart` (`584` DAU, `1,210` MAU, `48%` stickiness ratio, timeframe selector `7d/30d/60d` + metric switcher) paired beside `Subscription mix` rounded-corner donut `PieChart` (`44%` Standard, `33%` Trial, `23%` Pro).
3. **Row 3 (`2 + 2`):** `New registrations` 10-day stacked capsule `BarChart` (`Users`, `Farms`, `Ponds`) paired beside `API error rate` 7-day smooth `LineChart` (`0.34% -> 0.18%`, `-47.1%` improvement badge, `Healthy · 99.94%` SLA pill).
4. **Row 4 (`1 + 2 + 1`):** Height-aligned triad containing `Platform health` (`99.94% SLA`, 5 subsystems), `Recent farm registrations` (5-column table with Bangla farm titles), and `Recent administrative activities` (4 governance/ops feed entries linking to `/audit-logs`).

---

## 2. Captured Reference Screenshots

- **Desktop Overview Top (`1440×900` CSS px):** [desktop-overview-top.png](./screenshots/desktop-overview-top.png)
- **Desktop Overview Bottom (`1440×900` CSS px):** [desktop-overview-bottom.png](./screenshots/desktop-overview-bottom.png)
- **Desktop Support Tickets (`1440×900` CSS px):** [desktop-support.png](./screenshots/desktop-support.png)
- **Mobile Responsive Overview (`393×852`):** [mobile-overview.png](./screenshots/mobile-overview.png)

---

## 3. Automated & Browser Verification Ledger (Post-Final Edit)

| Check | Command / Scope | Verified Outcome |
| :--- | :--- | :--- |
| TypeScript | `admin`: `npx tsc --noEmit` | **PASS** (`TSC=0`) |
| ESLint | `admin`: `npm run lint` | **PASS** (`LINT=0`, 0 errors/warnings) |
| Production Build | `admin`: `npm run build` | **PASS** (`BUILD=0`, 16/16 App Router static pages prerendered cleanly) |
| Browser Console & Network | Headless Chrome / DevTools reload across `/` & `/support` (`ignoreCache: true`) | **PASS** (`0` console errors, `0` console warnings, HTTP `200` on all 13 routes) |
| Desktop `1440×900` Layout | Overview (`/`) KPI footnotes, 4 Recharts SVGs, `Platform health`, `Recent farm registrations` (`548/548`), `Recent administrative activities`, aligned `481px` bottom cards | **PASS** (`0` truncation, `0` horizontal scrollbars, `0` SVG overlap/clipping) |
| Desktop `/support` (`1440×900`) | Support KPIs, `Recent support tickets` (`548/548`), interactive `TeamOnDuty`, `SupportActivity`, `CSAT`, `FirstReplyTimeChart` | **PASS** (`0` Topic clipping, `0` scrollbar, Status unclipped; `Mark 1 ticket resolved` decremented `7 -> 6` in interactive sweep) |
| Mobile `393×852` Layout | Responsive stacking on `/` & `/support`, Sheet drawer sidebar | **PASS** (`scrollWidth === 393`, `0` horizontal overflow) |
| Placeholder Routes (11 routes) | Sidebar navigation click-through across `/users`, `/farms`, `/subscriptions`, `/content`, `/notifications`, `/monitoring`, `/configuration`, `/admins`, `/audit-logs`, `/backup`, `/settings` | **PASS** (11/11 HTTP `200`, accurate breadcrumbs & headings) |
| Existing Prototype Regression | `node tests/verify-pukurbondhu.mjs` | **PASS** (15/15 test suites, 124 persona renders) |
| Existing Mobile Regression | `node mobile/tests/run-tests.mjs` | **PASS** (13/13 domain/SQLite/offline/screen suites) |
| Mobile/Prototype File Integrity | `git status --short mobile/ tokens/ prototype/` | **PASS** (0 modified or deleted files) |
