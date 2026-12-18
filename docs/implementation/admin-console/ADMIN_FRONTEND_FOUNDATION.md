# PukurBondhu Admin Console — Frontend Foundation Architecture

**Phase:** 12A  
**Directory:** `admin/src/`  
**Foundation:** Next.js 16.5.3 App Router · TypeScript · Tailwind CSS v4 · shadcn/ui (`radix-nova`) · Lucide React · Recharts v3 · Efferd Dashboard-3

---

## 1. Modular Directory Architecture

```text
admin/src/
  app/
    globals.css             # PukurBondhu CSS variables + Tailwind v4 @theme tokens
    layout.tsx              # Local Inter + Noto Sans Bengali fonts, TooltipProvider, AppShell
    loading.tsx             # DashboardSkeleton fallback matching 4-col Efferd grid
    page.tsx                # Overview (/)
    users/page.tsx          # Users placeholder route
    farms/page.tsx          # Farms placeholder route
    subscriptions/page.tsx  # Subscriptions placeholder route
    content/page.tsx        # Species & Content placeholder route
    support/page.tsx        # Support Tickets (/support — reusing Efferd support modules)
    notifications/page.tsx  # Notifications placeholder route
    monitoring/page.tsx     # System Monitoring placeholder route
    configuration/page.tsx  # App Configuration placeholder route
    admins/page.tsx         # Admin Staff & Permissions placeholder route
    audit-logs/page.tsx     # Audit Logs placeholder route
    backup/page.tsx         # Backup & Security placeholder route
    settings/page.tsx       # Settings placeholder route
  assets/fonts/             # Local .woff2 assets (Inter + Noto Sans Bengali 400-700)
  components/
    ui/                     # 17 official shadcn Radix primitives (sidebar, chart, table, card, etc.)
    layout/                 # AppShell, AppSidebar, AppHeader, Breadcrumbs, NavGroup, NavUser, Logo
    dashboard/              # Preserved/reusable Efferd dashboard widgets & Recharts chart cards
    data-display/           # Delta, StatusIndicator, DemoDataNotice, ModulePlaceholder
    forms/                  # TimeRangeSelect control
  features/
    overview/               # Overview view + DAU/MAU, Subscription Mix, Registrations, API Error Rate, Health, Onboarding
    support/                # Support Tickets view reusing TeamOnDuty, RecentConversations, CSAT, FRT & Activity
    users|farms|subscriptions|content|notifications|monitoring|configuration|admins|audit-logs|backup/
  hooks/
    use-mobile.ts           # useSyncExternalStore responsive drawer breakpoint (768px)
  lib/
    utils.ts                # clsx + tailwind-merge helper
    formater.ts             # ISO calendar dates, ticks, tooltip formatters, BDT currency, integers
    navigation.ts           # Pure TS definition for all 13 Admin routes & sidebar groups
  services/
    demo-data-guard.ts      # Explicit demo data disclaimer metadata
    overview-service.ts     # Typed demo telemetry & snapshot for Overview
    support-service.ts      # Typed demo support queue & specialist roster for Support
    modules-service.ts      # Metadata & planned entities for all 11 placeholder modules
  types/
    admin.ts                # Strictly typed interfaces for routes, KPIs, telemetry, support & modules
```

---

## 2. Sidebar Navigation & App Router Routes (13/13)

| Sidebar Group | Route Label | App Router Path | Implementation Status (Phase 12A) |
| :--- | :--- | :--- | :--- |
| Top | **Overview** | `/` | Adapted Efferd Dashboard-3 Overview with all 10 reserved KPI/chart/health/activity sections |
| Platform Operations | **Users** | `/users` | Placeholder page (`ModulePlaceholder`) |
| Platform Operations | **Farms** | `/farms` | Placeholder page (`ModulePlaceholder`) |
| Platform Operations | **Subscriptions** | `/subscriptions` | Placeholder page (`ModulePlaceholder`) |
| Platform Operations | **Species & Content** | `/content` | Placeholder page (`ModulePlaceholder`) |
| Support & Outreach | **Support Tickets** | `/support` | Full Efferd support console (KPIs, tickets table, interactive team roster, activity, CSAT & reply time charts) |
| Support & Outreach | **Notifications** | `/notifications` | Placeholder page (`ModulePlaceholder`) |
| Governance & System | **System Monitoring** | `/monitoring` | Placeholder page (`ModulePlaceholder`) |
| Governance & System | **App Configuration** | `/configuration` | Placeholder page (`ModulePlaceholder`) |
| Governance & System | **Admin Staff & Permissions** | `/admins` | Placeholder page (`ModulePlaceholder`) |
| Governance & System | **Audit Logs** | `/audit-logs` | Placeholder page (`ModulePlaceholder`) |
| Governance & System | **Backup & Security** | `/backup` | Placeholder page (`ModulePlaceholder`) |
| Footer | **Settings** | `/settings` | Placeholder page (`ModulePlaceholder`) |

---

## 3. Data Integrity & Branding Compliance

- **PukurBondhu Brand Integration:** Preserved Efferd Dashboard-3's `inset` collapsible sidebar + flat border-separated card surfaces (`shadow-none`) while integrating PukurBondhu tokens from `tokens/pukurbondhu.tokens.json`: `--primary: #0B6657`, `--foreground: #174A3E`, `--background: #FAFBF9`, `--sidebar: #F4F8F6`, `--border: #E3EAE5`, `--destructive: #A33D36`, and restrained `--chart-4: #D99C2B` highlight accent.
- **Bilingual Typography:** `Inter` (`400–700`) for Latin/numbers and `Noto Sans Bengali` (`400–700`) for Bengali UI/estate names configured cleanly through `next/font/local` and CSS font stacks.
- **Demo Data Honesty:** Overview KPI cards carry explicit `Demo` badges, headers show a `Demo Telemetry` indicator, and `DemoDataNotice` (`Sample window: Apr – Jun 2026`) clarifies that no production API is connected yet.
- **Android / Mobile Preservation:** Verified via `git status --short mobile/ tokens/ prototype/` and full automated suites (`node tests/verify-pukurbondhu.mjs` and `node mobile/tests/run-tests.mjs`) that zero mobile, prototype, or token files were modified.
