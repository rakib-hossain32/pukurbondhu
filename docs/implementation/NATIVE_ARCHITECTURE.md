# PukurBondhu — Native Expo Application Architecture

**Contract Compliance:** Strictly governed by [IMPLEMENTATION_CONTRACT.md](./IMPLEMENTATION_CONTRACT.md), [VISUAL_FIDELITY_SPECIFICATION.md](./VISUAL_FIDELITY_SPECIFICATION.md), and the PRD (`docs/research/PukurBondhu_Product_Research_and_Development_Documentation_BN.docx`, §11–§14).  
**Status:** Architecture Blueprint (Project creation deferred; `prototype/`, `tokens/`, and `docs/` remain untouched).

---

## 1. Monorepo / Workspace Topology

To protect the approved visual truth (`prototype/`) while building a production-grade Android application:

- **Existing Visual & Domain Baseline (Untouched):**
  - `prototype/` — Locked visual & interactive reference (`31` screens × `4` roles).
  - `tokens/` — Shared token source (`theme.ts`, `pukurbondhu.tokens.json`).
  - `docs/implementation/reference/` — Captured `101` PNG references, DOM specs, and exported SVG/WebP/WOFF2 assets.
- **New Native Android Application Directory:**
  - `mobile/` — Standalone React Native + Expo SDK + TypeScript project initialized via `npx --yes @expo/agent-cli@latest new mobile`.
  - **Zero WebView Wrappers:** Every screen, navigation bar, form, chart, gauge, and bottom sheet is rebuilt using native React Native / Expo components and `react-native-svg`.
- **Planned Production Backend Directory (Future External Stage 2):**
  - `backend/` (Node.js + Express.js + TypeScript Modular Monolith + PostgreSQL + Prisma ORM) — decoupled over `/api/v1/*` HTTPS REST + `/sync/push` & `/sync/pull`.

---

## 2. Target Native Technology Stack

| Layer | Technology Choice | Architectural Purpose & Rationale |
|---|---|---|
| **Mobile Runtime** | React Native + Expo SDK (Managed/Dev Client) + TypeScript | Android-first native delivery; `expo-dev-client` supports SQLite, native fonts, SVG, Reanimated, and Play target API `36`. |
| **Navigation** | Expo Router (file-based under `mobile/src/app/`) | Typed routes, nested `(auth)` / `(tabs)` / feature stacks, native Android hardware Back behavior, protected routes, custom `tabBar`. |
| **Local Database** | `expo-sqlite` (WAL mode, transactional) | Primary offline-first source of truth on device: normalized relational tables + `sync_outbox` + `audit_events`. |
| **Local Caching & Reactivity** | TanStack Query (`@tanstack/react-query`) | Executes reactive queries against local SQLite repositories offline and reconciles cloud pulls seamlessly when online. |
| **Global UI Context** | Zustand (scoped strictly to UI/session context) | Active farm/pond/cycle IDs, logged-in persona & RBAC flags, active locale (`bn`/`en`), sync banner state, toast queue. Never duplicates SQLite domain tables. |
| **Forms & Schema Validation** | React Hook Form + Zod | Zero-lag form state, numeric keypad formatting (BN/EN digits), progressive disclosure toggles, shared schema rules matching backend API. |
| **Vector Graphics & Charts** | `react-native-svg` | Renders the `34` custom stroke icons, `6` empty/edge artwork illustrations, `renderBottomNavBackdrop` negative-space cutout, DO gauges, radial dials, and Report bar charts. |
| **Animations & Sheets** | `react-native-reanimated` + `react-native-gesture-handler` + `@gorhom/bottom-sheet` | GPU-smooth `140ms` press feedback, `200ms` Quick Record & Filter bottom sheets, `AccessibilityInfo.isReduceMotionEnabled` compliance. |
| **Images & Fonts** | `expo-image` + `expo-font` (`@expo-google-fonts/noto-sans-bengali`, `@expo-google-fonts/inter`) | Deterministic offline rendering for the `4` `.webp` 3D hero dioramas (`960×540`) and dual-script typography (`400–700`). |
| **Backend Target Stack** | Node.js + Express.js + PostgreSQL + Prisma ORM | Tenant-isolated REST API (`/api/v1/*`), atomic `$transaction` writes, idempotent sync ingestion, `NUMERIC(14,2)` financial precision. |

---

## 3. Architectural Layer Boundaries (Strict Dependency Rule)

```
src/app/ (Routes Only — URL params, redirects, screen composition)
   │
   ▼
src/features/<module>/ (Screens, feature components, Zod schemas, hooks)
   │
   ├──► src/components/ (Design system primitives: Button, Input, TabBar, Chart, Alerts)
   │       └──► src/theme/ (Single theme source synced from tokens/theme.ts)
   │
   ├──► src/domain/ (100% Pure TypeScript calculations ported from prototype/js/domain.js)
   │
   └──► src/core/
           ├── database/ (expo-sqlite migrations, repositories, atomic transactions)
           ├── sync/     (outbox queue, retry/backoff, push/pull, conflict resolution)
           ├── api/      (HTTPS fetch client, OTP auth, idempotency headers)
           ├── auth/     (session store, RBAC guards, pond scoping)
           └── i18n/     (bn/en dictionary, toBnDigits, BDT formatter, unit conversion)
```

- **Pure Domain Rule:** No screen or React component may calculate FCR, biomass, area conversions, cash-vs-revenue, or inventory balance inline; all calculations invoke `src/domain/` unit-tested functions.
- **No Unapproved Theme Drift:** Light editorial palette (`#FAFBF9`, `#0B6657`, `#174A3E`, `#E8F3EE`, `#F4F8F6`, `#D99C2B`, `#A33D36`) is locked across Android themes (`app.json` `userInterfaceStyle: "light"`) per [IMPLEMENTATION_CONTRACT.md](./IMPLEMENTATION_CONTRACT.md).
- **Safe Native Package Installation:** When `mobile/` is created, all packages must be installed via `npx --yes @expo/agent-cli@latest install <pkg>` to guarantee Expo SDK compatibility.
