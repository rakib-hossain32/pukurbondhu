# PukurBondhu Admin Console — Component Inventory

**Phase:** 12A  
**Registry Baseline:** `shadcn/ui` (`radix-nova`) + `@efferd/dashboard-3` + PukurBondhu Modules

---

## 1. Installed `shadcn/ui` Primitives (`admin/src/components/ui/`)

All 17 baseline primitives installed by `shadcn init` and `@efferd/dashboard-3`:

- `avatar.tsx` — Operator/specialist initial avatars
- `badge.tsx` — Demo tags, status indicators, SLA counts
- `breadcrumb.tsx` — Header hierarchical navigation breadcrumbs
- `button.tsx` — Primary/outline/ghost/icon actions (`size="icon-sm"`, `asChild`)
- `card.tsx` — Hairline bordered Efferd dashboard surfaces (`shadow-none dark:ring-0`)
- `chart.tsx` — Recharts `ChartContainer`, `ChartTooltip`, `ChartLegend`
- `collapsible.tsx` — Expandable nav group support (`NavGroup`)
- `dropdown-menu.tsx` — `NavUser` account menu & `TeamOnDuty` row actions
- `input.tsx` — Base form input primitive (reserved for search/filters)
- `kbd.tsx` — Keyboard shortcut keycap hint (`Ctrl + b`)
- `select.tsx` — Timeframe & metric selectors (`TimeRangeSelect`)
- `separator.tsx` — Vertical header dividers & horizontal card splits
- `sheet.tsx` — Mobile navigation drawer (< 768px)
- `sidebar.tsx` — `SidebarProvider`, `Sidebar` (`variant="inset"`, `collapsible="icon"`), `SidebarInset`
- `skeleton.tsx` — Loading state blocks
- `table.tsx` — Responsive data tables (`RecentFarmSignups`, `RecentConversations`)
- `tooltip.tsx` — Collapsed icon rail tooltips & sidebar trigger shortcut hint

---

## 2. Layout & Navigation Components (`admin/src/components/layout/`)

| Component | Purpose | Origin / Adaptation |
| :--- | :--- | :--- |
| `AppShell` | Persistent client shell wrapping `SidebarProvider`, `AppSidebar`, `AppHeader`, `<main>` | Preserved `@efferd/app-shell-3`; wired to `usePathname()` |
| `AppSidebar` | Inset icon-collapsible left rail with brand header, quick CTA, grouped nav, release card & footer | Preserved `@efferd/app-shell-3`; PukurBondhu brand + 13 routes |
| `AppHeader` | Sticky 56px top bar with `CustomSidebarTrigger`, breadcrumbs, Demo badge, quick links & `NavUser` | Preserved `@efferd/app-shell-3`; added accessible `aria-label` links |
| `AppBreadcrumbs` | Dynamic route breadcrumb trail (`PukurBondhu Admin > Page`) | Preserved `@efferd/app-shell-3`; Next.js `<Link>` |
| `NavGroup` | Grouped sidebar links with badges & optional collapsible sub-items | Preserved `@efferd/app-shell-3`; Next.js `<Link>` |
| `NavUser` | Operator profile dropdown linking to `/admins`, `/settings`, `/notifications`, `/support`, `/audit-logs`, `/backup` | Adapted `@efferd/app-shell-3` |
| `LatestChange` | Dismissible Phase 12A preview card linking to `/monitoring` | Adapted `@efferd/app-shell-3` |
| `CustomSidebarTrigger` | `SidebarTrigger` wrapped with tooltip & `Ctrl b` hint | Moved from stray root `components/` to `src/components/layout/` |
| `PukurBondhuLogoIcon` | Custom SVG pond-ripple crest with restrained warm gold drop | PukurBondhu Admin brand mark |
| `LogoIcon` | Preserved original Efferd geometric mark for reference | Preserved `@efferd/logo` |

---

## 3. Data-Display & Form Primitives (`src/components/data-display/`, `src/components/forms/`)

- `Delta`, `DeltaIcon`, `DeltaValue` (`delta.tsx`) — Compound percentage delta text & badges, extended cleanly with optional `favorable` override for metrics where decreases are positive (API error rate, reply wait time, open queue).
- `StatusIndicator` (`indicator.tsx`) — Animated pulse & static dots mapped to `--primary`, `--warning`, `--destructive`, and sky tokens.
- `DemoDataNotice` (`demo-data-notice.tsx`) — Concise banner distinguishing simulated Phase 12A demo metrics from future live telemetry.
- `ModulePlaceholder` (`module-placeholder.tsx`) — Two-column Efferd-matched card template documenting planned Phase 12B–12D capabilities & domain entities for the 11 placeholder routes.
- `TimeRangeSelect` (`forms/time-range-select.tsx`) — Typed `Select` wrapper with accessible naming.

---

## 4. Overview & Support Feature Widgets (`src/components/dashboard/`, `src/features/`)

| Component | Section Rendered | Route | Efferd Visual Source |
| :--- | :--- | :--- | :--- |
| `DashboardStats` | 4 KPI cards (`Registered Users`, `Active Farms`, `Registered Ponds`, `Active Subscriptions`; Support KPIs on `/support`) | `/`, `/support` | `@efferd/dashboard-3/stats.tsx` |
| `ActiveUsersChart` | Daily & Monthly Active Users `AreaChart` (`7d / 30d / 60d` + `DAU / MAU` selector + stickiness pill) | `/` | `conversation-volume-chart.tsx` |
| `SubscriptionMixChart` | Active Subscription Tier Donut `PieChart` (`Standard 44%`, `Trial 33%`, `Pro 23%`) | `/` | `channel-breakdown-chart.tsx` |
| `RegistrationsChart` | New Registrations 10-day Stacked Capsule `BarChart` (`Users`, `Farms`, `Ponds`) via `StackedCapsuleBarCard` | `/` | `csat-responses-chart.tsx` |
| `ApiErrorHealthChart` | 7-day API Error Rate `LineChart` (`0.34% -> 0.18%`) + Healthy `99.94%` SLA badge via `MetricTrendLineCard` | `/` | `first-reply-time-chart.tsx` |
| `PlatformHealthList` | 5 core subsystem rows (`Auth & OTP`, `Offline Sync API`, `Farm & Pond API`, `Billing Webhooks`, `Backup Vault`) | `/` | `team-on-duty.tsx` |
| `RecentFarmSignups` | Recent Bangladeshi farm onboarding `Table` (`Mymensingh`, `Bogura`, `Rajshahi`, `Cumilla`) | `/` | `recent-conversations.tsx` |
| `SupportActivity` | `Recent administrative activities` (linking to `/audit-logs`) & `Support activity` on `/support` | `/`, `/support` | `support-activity.tsx` |
| `RecentConversations` | Farmer support ticket table (`Pond 03 feed sync`, `Manager OTP delay`, etc.) | `/support` | `recent-conversations.tsx` |
| `TeamOnDuty` | Interactive Dhaka/regional support roster (`Online`/`Away` + `Mark 1 ticket resolved` action) | `/support` | `team-on-duty.tsx` |
| `CsatResponsesChart` | Post-resolution support survey capsule `BarChart` | `/support` | `csat-responses-chart.tsx` |
| `FirstReplyTimeChart` | Median first specialist reply `LineChart` (`5.1m -> 3.8m`) | `/support` | `first-reply-time-chart.tsx` |
| `DashboardSkeleton` | Responsive loading placeholder | App loading | `dashboard-skeleton.tsx` |
