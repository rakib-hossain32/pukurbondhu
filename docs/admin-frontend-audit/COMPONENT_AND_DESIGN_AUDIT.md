# PukurBondhu Admin Console - Component and Design Audit

**Phase:** AF-01  
**Audit date:** 2026-12-18  
**Scope:** `admin/src/app/globals.css`, `admin/src/components/**`, `admin/src/features/**`, `admin/src/hooks/**`, and every page-level composition under `admin/src/app/`  
**Mode:** Read-only inspection. No components were modified, deleted, or redesigned in this phase.

## 1. Executive Verdict

The approved Efferd Dashboard-3 visual foundation is preserved and adapted to PukurBondhu: the inset collapsible sidebar, flat border-separated cards, PukurBondhu teal palette, local Inter + Noto Sans Bengali typography, and reusable Radix/shadcn primitives are all present and compile cleanly.

The design system is not yet an enterprise administration system in practice:

- 11 of 13 console routes render the same `ModulePlaceholder` template with only the text changed.
- `/support` renders Efferd demo widgets fed by static data rather than real support workflows.
- The sidebar contains template-era affordances (`New Ticket`, farm search icon, hardcoded `PHASE 12C` release card) that do not perform the actions they imply.
- Shared enterprise patterns required by the brief (data tables with toolbar/filter/pagination, confirm dialogs, form fields with validation/error mapping, empty/error/permission-denied components, toasts) do not exist yet.
- Accessibility fundamentals are partially present (labels, focus-visible rings, `accessibilityLayer`, Radix primitives), but skip navigation, live-region announcements, chart alternatives, reduced-motion handling, and skeleton semantics are missing.

**Design verdict:** keep the visual foundation; replace placeholder/demo compositions with feature-specific pages and add a shared operational component layer without changing the approved visual language.

## 2. Verified Design Foundation

### 2.1 Theme tokens (`admin/src/app/globals.css`)

| Token | Light value | Verified usage |
|---|---|---|
| `--background` | `#fafbf9` | App/card surface base |
| `--foreground` | `#174a3e` | Primary text |
| `--primary` | `#0b6657` | Brand actions, active nav, chart-1 |
| `--sidebar` | `#f4f8f6` | Sidebar surface |
| `--border` | `#e3eae5` | Borders/inputs |
| `--destructive` | `#a33d36` | Error/destructive |
| `--warning` | `#9b6a12` | Warning state |
| `--chart-1`..`--chart-5` | `#0b6657`, `#174a3e`, `#3b8b7a`, `#d99c2b`, `#7aa89d` | Recharts series |
| `--radius` | `0.625rem` | Component radius scale |
| `.dark` tokens | OKLCH values defined | Tokens exist; no theme provider/toggle found in source |

Tailwind v4 `@theme inline` maps the tokens to utility classes (`bg-card`, `text-muted-foreground`, `bg-sidebar`, etc.). The theme matches the approved PukurBondhu palette recorded in `tokens/pukurbondhu.tokens.json` and the Phase 12A foundation report.

### 2.2 Typography

- `admin/src/app/layout.tsx` loads Inter (400/500/600/700) and Noto Sans Bengali (400/500/600/700) from local `.woff2` files through `next/font/local`, with `display: swap` and `preload: false`.
- `--font-sans` and `--font-heading` both resolve to `var(--font-inter), var(--font-noto-bengali), sans-serif`.
- Source files are valid UTF-8: Bengali strings (e.g., the root metadata title `PukurBondhu Admin Console · পুকুরবন্ধু`) decode correctly. The garbled appearance in some Windows PowerShell console output is a terminal decoding artifact, not file corruption.
- `<html lang=en>` is used globally while many labels are bilingual. This is acceptable for an English-first console but Bengali-only strings should carry `lang=bn` where screen-reader pronunciation matters (P3).

### 2.3 Shell and layout language

- `AppShell` uses `SidebarProvider` + `SidebarInset`, a sticky 56px `AppHeader`, and a scrollable `<main>` region.
- `AppSidebar` uses Efferd's `variant=inset`, `collapsible=icon`, a 56px header with `PukurBondhuLogoIcon`, grouped navigation, and a footer card.
- Cards consistently use `shadow-none` and `dark:ring-0`, preserving the flat Efferd surface language.
- `AppBreadcrumbs` resolves the current nav item from `lib/navigation.ts` by exact pathname match.

## 3. Component Inventory

### 3.1 UI primitives (`admin/src/components/ui/`, 17 files)

| Component | Source | Used by | Status |
|---|---|---|---|
| `avatar.tsx` | shadcn/radix-nova | `nav-user`, `team-on-duty` | Used; initial-only fallback (no external avatar URLs) |
| `badge.tsx` | shadcn | Header, cards, placeholder, activity feed, etc. | Used |
| `breadcrumb.tsx` | shadcn | `app-breadcrumbs` | Used |
| `button.tsx` | shadcn | Shell, login, dashboard toolbar, placeholders | Used |
| `card.tsx` | shadcn | Dashboard, login, placeholders | Used |
| `chart.tsx` | shadcn + Recharts | Chart wrappers | Used; injects static CSS via `dangerouslySetInnerHTML` (code-controlled only) |
| `collapsible.tsx` | shadcn/Radix | `nav-group` | Used |
| `dropdown-menu.tsx` | shadcn/Radix | `nav-user` | Used |
| `input.tsx` | shadcn | Login | Used |
| `kbd.tsx` | shadcn | `custom-sidebar-trigger` | Used |
| `select.tsx` | shadcn/Radix | `time-range-select` | Used |
| `separator.tsx` | shadcn/Radix | Header, placeholder | Used |
| `sheet.tsx` | shadcn/Radix | Mobile sidebar | Used |
| `sidebar.tsx` | shadcn | `app-shell`, `app-sidebar`, `nav-group` | Used; persists non-sensitive `sidebar_state` cookie |
| `skeleton.tsx` | shadcn | `sidebar` loading state | Used |
| `table.tsx` | shadcn | `recent-conversations` (demo), `recent-farm-signups` | Used; no production data-table pattern yet |
| `tooltip.tsx` | shadcn/Radix | Root provider, sidebar, trigger | Used |

### 3.2 Layout components (`admin/src/components/layout/`, 13 files)

| Component | Type | Notes |
|---|---|---|
| `app-shell-wrapper.tsx` | Server (`server-only`) | Loads admin summary from `/auth/me`; renders shell with `admin = null` when absent; no redirect |
| `app-shell.tsx` | Client | Pathname-aware shell composition |
| `app-sidebar.tsx` | Client | Brand header, hardcoded `New Ticket` CTA, `Browse farms directory` search icon, nav groups, `LatestChange`, settings footer |
| `app-header.tsx` | Client | Sidebar trigger, breadcrumbs, role badge, support/notifications icon links, user menu |
| `app-breadcrumbs.tsx` | Server-compatible | Exact-match lookup via `findNavItemByPath` |
| `nav-group.tsx` | Client | Grouped links; no permission filtering |
| `nav-user.tsx` | Client | Account dropdown; sign-out calls `/api/admin/auth/logout` then `window.location.replace(/login)` |
| `admin-header-badge.tsx` | Client | Signed-out/role badge |
| `admin-session-context.tsx` | Client | Context provider for `AdminSessionSummary` |
| `custom-sidebar-trigger.tsx` | Client | Tooltip + `Ctrl`/`b` hint |
| `latest-change.tsx` | Client | Hardcoded release card (`PHASE 12C`, Live telemetry connected) |
| `pukurbondhu-logo.tsx` | Shared | Custom ripple mark (used in sidebar, login, minimal header) |
| `logo.tsx` | Shared | Preserved Efferd reference mark; no imports found (unused) |

### 3.3 Dashboard and Efferd components (`admin/src/components/dashboard/`, 11 files)

| Component | Consumer | Status and observation |
|---|---|---|
| `activity-feed.tsx` | `PukurBondhuOverview` | Live overview activity list with a local empty state; no pagination or filtering |
| `csat-responses-chart.tsx` | `PukurBondhuSupportView` | Demo-only; wraps `StackedCapsuleBarCard` |
| `first-reply-time-chart.tsx` | `PukurBondhuSupportView` | Demo-only; wraps `MetricTrendLineCard` |
| `metric-trend-line-card.tsx` | `api-error-health-chart`, `first-reply-time-chart` | Shared chart shell; uses Recharts `accessibilityLayer`; has default no-data copy |
| `stacked-capsule-bar-card.tsx` | `csat-responses-chart`, `registrations-chart` | Shared bar-chart shell; has default no-data copy |
| `recent-conversations.tsx` | `PukurBondhuSupportView` | Demo table; no toolbar, filter, pagination, or row actions |
| `support-activity.tsx` | `PukurBondhuSupportView` | Demo activity timeline |
| `team-on-duty.tsx` | `PukurBondhuSupportView` | Demo staff roster with initial-only avatars |
| `stats.tsx` | Overview and support demo | KPI card; supports optional delta, badge, and `isDemo` presentation |
| `dashboard-skeleton.tsx` | `(console)/loading.tsx`, `app-shell-wrapper.tsx`, overview | Single generic four-column skeleton reused for every console route; lacks status semantics |
| `dashboard.tsx` | No importers found | Dead duplicate wrapper around `PukurBondhuOverview` and `Suspense` |

The shared chart cards are a useful visual base, but they are not yet a general analytics system: there is no chart registry, no data-formatting contract, no drill-down pattern, and no text or tabular fallback for screen readers.

### 3.4 Data-display, form, and hook components

| File | Export | Consumer | Observation |
|---|---|---|---|
| `components/data-display/delta.tsx` | `Delta`, delta icon/value helpers | Stats, metric/bar chart cards, overview | Useful polarity-aware delta primitive; no central formatting/rounding policy |
| `components/data-display/indicator.tsx` | `StatusIndicator` | Header badge, health list, demo notice, API error chart, overview | Semantic color is visual only unless callers add text labels |
| `components/data-display/demo-data-notice.tsx` | `DemoDataNotice` | Support demo | Honest demo banner, but copy still references the stale Phase 12A sample window |
| `components/data-display/module-placeholder.tsx` | `ModulePlaceholder` | All 11 placeholder routes | Single generic composition with planned capabilities, reserved entities, and Back to Overview link |
| `components/forms/time-range-select.tsx` | `TimeRangeSelect` | Overview toolbar, active-users chart | Accessible labeled Radix select; no form integration or validation |
| `hooks/use-mobile.ts` | `useIsMobile` | `components/ui/sidebar.tsx` | Correct `useSyncExternalStore` media-query hook at 768px |

Missing shared primitives required by the brief and by upcoming modules: production `DataTable` with toolbar/filter/pagination, `Dialog`/`AlertDialog` confirmation, `Textarea`, `Tabs`, `Toast`/live region, `FormField`/validation-error mapping, `PageHeader`, `StatusBadge`, `DetailSheet`, and shared loading/error/empty/permission states. The existing `ui/` folder contains only 17 shadcn primitives and none of these operational patterns.

### 3.5 Feature components

**Overview (`admin/src/features/overview/`)**

- `pukurbondhu-overview.tsx` is a 560-line client component that owns data fetching, URL range state, refresh/export actions, loading/error state, and all overview composition.
- Supporting components: `active-users-chart.tsx`, `subscription-mix-chart.tsx`, `farm-growth-chart.tsx`, `api-error-health-chart.tsx`, `platform-health-list.tsx`, `recent-farm-signups.tsx`, `dashboard-toolbar.tsx`, and `dashboard-states.tsx`.
- `registrations-chart.tsx` is exported from `features/overview/index.ts` but has no importer; the barrel itself has no importer in the application.
- Charts are imported statically, so the entire chart set ships with the overview client boundary.

**Support (`admin/src/features/support/`)**

- `pukurbondhu-support-view.tsx` renders a static demo snapshot from `services/support-service.ts` using `DemoDataNotice`, demo KPIs, conversations, team, activity, CSAT, and reply-time widgets.
- No ticket list, filter, detail, assignment, reply, internal note, or status workflow exists.

**Other modules**

- Ten feature folders (`users`, `farms`, `subscriptions`, `content`, `notifications`, `monitoring`, `configuration`, `admins`, `audit-logs`, `backup`) contain only a thin `index.ts` that re-exports a placeholder spec from `services/modules-service.ts`.
- `/settings` has no feature folder and calls `getPlaceholderModule('settings')` directly.
- These feature barrels and specs are not consumed by the placeholder pages, which import `getPlaceholderModule` directly; the feature layer is therefore nominal rather than architectural.

## 4. Page-Level Design Review

| Route | Composition | Strengths | Design and UX gaps |
|---|---|---|---|
| `/login` | Minimal brand header plus centered `max-w-md` card; credential step, MFA challenge, and first-time enrollment panel | Clear visual hierarchy, native labels, `autocomplete`, `type=email`, `required`, `minLength=8`, `role=alert` error line, busy button state | No field-level errors, no inline network-failure handling, no loading route, no password visibility control, no session-expired explanation, no password recovery path |
| `/` | Header banner, range/refresh/export toolbar, 8 KPI cards, four analytics charts, platform health, recent farms, activity feed | Strong Efferd cadence; responsive 1/2/4-column grid; real loading, 401, 403, and retry cards; honest no-sample-data copy on failure | 560-line client monolith; only export and farms are permission-aware; restricted datasets still fetched; refresh failure discards prior data; no table/chart text alternatives |
| `/support` | `DemoDataNotice` plus demo KPI, ticket, roster, activity, CSAT, and reply-time widgets | Demo status is visibly disclosed; reuses dashboard visual language | Entire page is static sample data; action links point to other placeholder/demo pages; no real ticket workflow or role-aware controls |
| 11 module routes | One `ModulePlaceholder` with planned capabilities, reserved entities, and Back to Overview | Consistent, readable, clearly labeled `Planned` phase | No page-specific design, no data states, stale Phase 12A copy, and a misleading `Module route verified` description |
| Shell (all console routes) | Inset collapsible sidebar, sticky 56px header, breadcrumbs, role badge, support/notifications shortcuts, account menu | Strong visual fidelity to the approved Efferd foundation; mobile sheet navigation; stable header height | Permission-blind navigation; template CTAs and release card; breadcrumbs support only exact top-level matches; no skip link; no per-page metadata |

Overall, page composition is coherent where it exists, but only the overview has enough structure to evaluate as a working screen. The 11 placeholders should be treated as routes reserved for future modules, not as page designs.

## 5. Branding and Template Hygiene

**Preserved correctly**

- PukurBondhu teal/forest palette, `--radius`, chart colors, and light/dark tokens are wired into Tailwind v4.
- PukurBondhu branding uses the custom ripple mark, bilingual Inter + Noto Sans Bengali typography, and flat `shadow-none` cards.
- No external avatar image URLs are used; avatars fall back to initials.
- The only `dangerouslySetInnerHTML` usage is the code-controlled static chart style block in `components/ui/chart.tsx`; no API or user content is injected through it.

**Template and stale leftovers**

- `AppSidebar` renders a primary `New Ticket` CTA linking to `/support`, which is a read-only static demo with no create-ticket workflow.
- The adjacent search icon is labeled `Browse farms directory` and links to `/farms`, a placeholder with no directory or search.
- `LatestChange` is hardcoded to `PHASE 12C`, `Live telemetry connected`, and `Efferd foundation · PukurBondhu backend`; its `System status` link targets the `/monitoring` placeholder.
- Header shortcuts for support and notifications imply working queues even though one route is demo data and the other is a placeholder.
- `ModulePlaceholder` says `Module route verified` and refers to Phase 12A while keeping production API mutations disconnected; this is stale and overstates readiness.
- `DemoDataNotice` still references the Phase 12A sample window and sample-data provenance.
- Unused or duplicate artifacts found: `components/layout/logo.tsx`, `components/dashboard/dashboard.tsx`, `features/overview/components/registrations-chart.tsx`, `services/overview-service.ts`, unused feature barrels, and `shadcn` CLI listed in runtime dependencies.

## 6. Accessibility Audit (Source-Level)

| Area | Verified state | Gap / risk |
|---|---|---|
| Landmarks | `header`, `main`, and breadcrumb `nav` landmarks are present | No skip-to-content link; sidebar navigation groups are not wrapped in an explicitly named `nav` landmark |
| Headings and structure | Main pages and placeholder/demo banners expose an `h1`; cards use consistent title hierarchy | Heading order was not audited with an automated tool; dense dashboard cards need verification |
| Forms | Login inputs have visible labels, `autocomplete`, native `required`, email type, and password `minLength`; errors use `role=alert` | No field-level error association (`aria-describedby`, `aria-invalid`), no submit/network error catch, no inline validation summary |
| Keyboard and focus | Radix primitives and shadcn buttons provide focus-visible rings; dropdown, select, and sidebar trigger are keyboard-operable | No skip link; custom sidebar hover actions are hidden until hover/focus and need keyboard verification; no documented focus-return test |
| Status and live regions | Login errors are announced through `role=alert` | Overview error cards lack `role=alert`/`aria-live`; refresh busy state is not announced; skeletons have no `role=status`, `aria-busy`, or screen-reader text |
| Charts | Recharts `accessibilityLayer` is enabled in active-users, farm-growth, subscription-mix, metric-trend, and stacked-bar charts | No textual summary, data table, or equivalent for chart-only information; status dots rely on color unless adjacent text is present |
| Motion | Animations are limited to skeleton pulse, spinner, and indicator ping | No `prefers-reduced-motion` or `motion-reduce` handling found in source |
| Language | Document language is `lang=en` | Bengali-only labels and strings lack `lang=bn`, which can degrade screen-reader pronunciation |
| Tables | Semantic table primitives are used for recent farms and demo conversations | No captions or table descriptions; future data tables need sortable-header, row-action, and empty-state accessibility rules |
| Contrast and automated checks | Palette and token contrast appear deliberate | Contrast was not measured; no axe, Lighthouse, or equivalent accessibility run exists in the repository |

No automated or manual assistive-technology test was performed in AF-01. The table records source-level findings only.

## 7. Responsive Behavior

- **Shell:** `useIsMobile` switches at 768px; desktop uses the inset collapsible icon sidebar, while mobile uses the shadcn sheet. The sticky 56px header remains stable.
- **Header:** role badge and some breadcrumb segments hide below `sm`; support and notifications icon buttons remain visible. Mobile space and touch-target size need browser verification.
- **Overview:** KPI and chart grids collapse from four columns to two and one; toolbar actions wrap. Wide tables hide secondary columns on small screens.
- **Login:** centered `max-w-md` form with responsive horizontal padding; no split-screen or fixed-width overflow found.
- **Placeholders:** header and two-column card grid collapse to one column; long bilingual titles wrap.
- **Verification limit:** no browser, device, zoom, or touch-target testing was performed. Source patterns show no obvious fixed-width overflow, but chart legibility, long Bengali labels, table overflow, and 200% zoom remain unverified.

## 8. Findings

| ID | Priority | Finding | Evidence | Impact | Recommended action |
|---|---|---|---|---|---|
| AF-U-01 | **P1** | Eleven console routes are generic placeholders rather than module pages | `ModulePlaceholder` used by 11 pages; no feature-specific compositions | Navigation implies working modules that do not exist; users cannot perform core operations | Build feature-specific pages only against verified endpoints; keep unavailable modules clearly labeled until implemented |
| AF-U-02 | **P1** | Shell actions and navigation imply unavailable workflows and ignore permissions | Sidebar `New Ticket` and farm-search CTAs; header support/notifications links; `navGroups` rendered without role filtering | Misleads operators and exposes navigation to modules or actions they cannot use | Add a route-permission map, filter/disable navigation by role, and remove or neutralize dead CTAs |
| AF-U-03 | **P1** | `/support` renders static demo data instead of the support workflow | `PukurBondhuSupportView` consumes static `services/support-service.ts` snapshot | A core operational route appears functional but cannot triage or respond to real tickets | Replace with live ticket queue and detail flows after backend contract and BFF work; remove demo widgets from production route |
| AF-U-04 | **P2** | Release card contains hardcoded stale phase and telemetry claims | `latest-change.tsx` fixes `PHASE 12C` and `Live telemetry connected` | Undermines trust and misrepresents current system state | Remove the template card or drive it from real release/status metadata when such a contract exists |
| AF-U-05 | **P2** | Shared operational component layer is missing | No `DataTable`, confirmation dialog, form-field wrapper, toast, `PageHeader`, `StatusBadge`, or shared state components | Every module will reimplement tables, filters, forms, dialogs, and states inconsistently | Introduce shared components in `components/` before building Users, Farms, Support, and other workflows |
| AF-U-06 | **P2** | Accessibility gaps remain across shell, states, charts, and motion | No skip link; no skeleton/status semantics; error cards lack live regions; no chart alternatives; no reduced-motion handling; `lang=en` only | Keyboard and screen-reader users cannot reliably navigate, understand loading/errors, or consume chart data | Add skip link, semantic nav labels, live regions, chart summaries/tables, reduced-motion rules, and Bengali `lang` attributes; run axe/Playwright checks |
| AF-U-07 | **P2** | Dead and duplicate components/services remain | Unused `logo.tsx`, `dashboard.tsx`, `registrations-chart.tsx`, `overview-service.ts`, and unused feature barrels | Confuses ownership, increases maintenance cost, and risks accidental reuse of stale demo code | Remove or quarantine after confirming no hidden importers; document ownership of shared components |
| AF-U-08 | **P3** | Dark theme tokens exist without a product theme strategy | `.dark` tokens in `globals.css`; no theme provider, toggle, or persistence | Unclear whether dark mode is supported, increasing maintenance ambiguity | Decide whether to support dark mode; if yes, implement provider/toggle and audit contrast; if no, document tokens as reserved |
| AF-U-09 | **P3** | Runtime dependency and component hygiene issues | `shadcn` CLI listed in dependencies; shadcn primitives mixed with custom Efferd components without contribution rules | Unnecessary install footprint and inconsistent extension patterns | Move CLI tooling to devDependencies or remove it; document when to use or extend `components/ui` |
| AF-U-10 | **P3** | Breadcrumbs are exact-match only and pages lack route-specific metadata | `findNavItemByPath` uses strict equality; no per-page `metadata` exports | Detail routes will lose breadcrumb context; tabs/history show generic titles | Support parent/segment matching for nested routes and add per-page titles once detail routes exist |

AF-U-02 and AF-U-03 are coupled to the API/route findings in `FRONTEND_ARCHITECTURE_AUDIT.md`; fixing the shell without implementing live workflows would still leave misleading affordances.

## 9. Proposed Shared Component Blueprint (Not Implemented)

The following is a target blueprint for the next implementation phase. It is not an instruction to install libraries in AF-01, and none of these components exists yet.

| Proposed component | Responsibility | Key behavior / accessibility | Suggested location |
|---|---|---|---|
| `PageHeader` | Consistent route title, description, badges, and primary/secondary actions | One `h1` per page; actions wrap on small screens | `components/data-display/page-header.tsx` |
| `DataTable` + `DataTableToolbar` + `Pagination` | Server-paginated list rendering with search, filters, sorting hooks, row actions, and URL state | Semantic table, caption/description, sortable-header buttons, keyboard row actions, empty/loading/error slots | `components/data-display/data-table/*` |
| `StatusBadge` | Standard entity status and severity display | Text label plus icon/tone; never color-only; maps domain statuses consistently | `components/data-display/status-badge.tsx` |
| `EmptyState`, `ErrorState`, `PermissionDenied`, `NotFoundState` | Shared non-happy-path presentation | Icon, title, explanation, primary action; `role=status`/`role=alert` as appropriate; request ID on errors | `components/states/*` |
| `ConfirmDialog` | Destructive or high-impact confirmation | Accessible modal, explicit consequence copy, optional reason field, pending/disabled state, safe cancel | `components/overlays/confirm-dialog.tsx` |
| `FormField` + `FormSection` | Label, help text, required marker, field error, and form grouping | `aria-describedby`, `aria-invalid`, deterministic error mapping from backend `fieldErrors` | `components/forms/*` |
| `DetailSheet` / `DetailDrawer` | Side-panel inspection for users, farms, tickets, and audit records | Focus trap, escape/close behavior, scroll management, responsive full-screen mobile mode | `components/overlays/detail-sheet.tsx` |
| `Toast` / live-region service | Success and background failure feedback | Polite/assertive regions, dismiss control, no critical-only information in a transient toast | `components/feedback/*` |
| `Skeleton` variants | Route-shaped loading placeholders | `role=status`, `aria-busy`, screen-reader loading text; table, form, detail, and chart variants | `components/data-display/skeletons/*` |

Implementation rules for this blueprint:

1. Extend the existing `components/ui/` shadcn primitives rather than forking them.
2. Keep page shells and initial reads as Server Components; isolate interactive tables, forms, dialogs, and charts as Client Components.
3. Feed table state from URL parameters and a typed API service; do not duplicate filtering logic in the client when the backend supports it.
4. Add only components needed by an approved module. Do not build a speculative design-system catalog.

## 10. Design Preservation Rules

1. **Keep the approved Efferd foundation:** inset collapsible sidebar, sticky 56px header, flat `shadow-none` cards, border-separated surfaces, and compact information density.
2. **Keep PukurBondhu identity:** use the existing teal/forest token palette, ripple mark, `--radius`, chart tokens, and Inter + Noto Sans Bengali typography.
3. **Do not keep template actions:** no CTA, shortcut, search icon, or release card may imply a workflow that is not implemented or permitted for the current role.
4. **Never present demo data as live:** demo snapshots must remain visibly labeled and must be removed from production routes once real workflows exist.
5. **Extend, do not replace:** add shared operational primitives alongside the existing `ui/` layer; preserve shadcn accessibility behavior and Efferd card/chart shells.
6. **Design every state:** each module page must define loading, error, empty, permission-denied, validation, confirmation, pending, and success behavior before acceptance.
7. **Preserve accessibility and responsiveness:** use semantic headings/landmarks, keyboard-operable controls, labeled fields, live regions, and responsive grids from the start.
8. **No speculative redesign in AF-01:** this audit records the target component contract only. Visual implementation starts after the next instruction and after P0 security closure.
