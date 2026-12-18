# PukurBondhu — `mobile/` Project Folder Structure

Follows the `expo-project-structure` skill (`src/` directory separating Expo Router routes, feature modules, shared UI components, theme, assets, and colocated tests). Does **not** alter existing `prototype/`, `tokens/`, `docs/`, or `tests/` directories at repo root.

```
mobile/
├── assets/                                # Static binary assets bundled offline
│   ├── fonts/                             # Offline TTF/WOFF2 dual-script fonts
│   │   ├── NotoSansBengali-Regular.ttf    # Weight 400
│   │   ├── NotoSansBengali-Medium.ttf     # Weight 500
│   │   ├── NotoSansBengali-SemiBold.ttf   # Weight 600
│   │   ├── NotoSansBengali-Bold.ttf       # Weight 700
│   │   ├── Inter-Regular.ttf              # Weight 400
│   │   ├── Inter-Medium.ttf               # Weight 500
│   │   ├── Inter-SemiBold.ttf             # Weight 600
│   │   └── Inter-Bold.ttf                 # Weight 700
│   ├── illustrations/
│   │   └── dashboard/                     # Preserved 3D dioramas (composited for RN Android)
│   │       ├── owner-aquaculture.webp
│   │       ├── manager-operations.webp    # Alpha/radial cutout or Skia composite ready
│   │       ├── worker-feeding.webp        # Transparent-alpha composite (no multiply seam)
│   │       └── accountant-harvest.webp    # Transparent-alpha composite (no multiply seam)
│   ├── icon.png                           # 1024x1024 adaptive Android icon (brandLogoSvg)
│   ├── adaptive-icon.png                  # Android monochrome/foreground layer
│   └── splash-icon.png                    # PukurBondhu mark (#0B6657 background)
├── src/
│   ├── app/                               # ROUTES ONLY — zero UI helper components or business logic
│   │   ├── _layout.tsx                    # Root layout: SQLite init, fonts, QueryProvider, SafeArea, Toast
│   │   ├── index.tsx                      # Entry resolver -> Splash / Auth / (tabs)
│   │   ├── (auth)/
│   │   │   ├── _layout.tsx
│   │   │   ├── splash.tsx                 # S01
│   │   │   ├── onboarding.tsx             # S02
│   │   │   └── sign-in.tsx                # S03 (OTP + Local Mode)
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx                # Custom <AquaticTabBar /> w/ negative-space center Record button
│   │   │   ├── index.tsx                  # S04 Home Dashboard (renders Owner/Manager/Worker/Accountant)
│   │   │   ├── ponds.tsx                  # S06A Pond List (or Accountant ledger shortcut)
│   │   │   ├── reports.tsx                # S17 Reports / Manager S21 Tasks tab destination
│   │   │   └── profile.tsx                # S26 Profile & Settings hub
│   │   ├── farms/
│   │   │   ├── form.tsx                   # S05 Create / Edit Farm
│   │   │   └── context-switcher.tsx       # Modal / formSheet Farm & Pond switcher
│   │   ├── ponds/
│   │   │   ├── [pondId].tsx               # S06B 6-Tab Pond Detail
│   │   │   ├── form.tsx                   # S06C Add / Edit Pond + Area Unit Converter
│   │   │   ├── cycle-setup.tsx            # S07 Culture Cycle 3-Step Setup
│   │   │   └── stocking.tsx               # S08 Stocking & Live Transfer Entry
│   │   ├── operations/
│   │   │   ├── feeding.tsx                # S09 Quick Feeding Entry (Context Locked)
│   │   │   ├── inventory/
│   │   │   │   ├── index.tsx              # S10 Feed Inventory Ledger
│   │   │   │   ├── purchase.tsx           # Feed Purchase Modal Sheet
│   │   │   │   └── adjust.tsx             # Audited Stock Adjustment Sheet
│   │   │   ├── water-quality.tsx          # S11 Water Quality Test & Thresholds
│   │   │   ├── mortality.tsx              # S12 Fish Health & Mortality Log
│   │   │   └── growth.tsx                 # S13 Growth Sampling & Apparent FCR
│   │   ├── finance/
│   │   │   ├── _layout.tsx                # RoleGuard boundary (Owner & Accountant only)
│   │   │   ├── expenses.tsx               # S14 Expense Ledger (+ Void modal)
│   │   │   ├── harvest.tsx                # S15 Harvest & Sale Recording
│   │   │   └── payments.tsx               # S16 Payments & Buyer Receivables
│   │   ├── team/
│   │   │   ├── members.tsx                # S18 Farm Members
│   │   │   ├── invite.tsx                 # S19 Worker Invitations
│   │   │   ├── roles.tsx                  # S20 Roles & Permission Matrix
│   │   │   ├── tasks.tsx                  # S21 Daily Tasks & Assignment
│   │   │   └── approvals.tsx              # S22 Expense & Action Approvals
│   │   ├── activity.tsx                   # S23 Activity History
│   │   ├── notifications.tsx              # S24 Notification Center
│   │   ├── sync.tsx                       # S25 Offline & 7-State Sync Center
│   │   └── settings/
│   │       ├── preferences.tsx            # S27 Language & Unit Preferences
│   │       ├── backup-subscription.tsx    # S28 Backup & Subscription Tiers
│   │       └── support-privacy.tsx        # S29 Help, Privacy & Account Deletion
│   ├── theme/
│   │   └── index.ts                       # Single centralized theme (Colors, Spacing, Radii, Typography, Motion, Assets)
│   ├── components/                        # Shared Design System Primitives (Styles colocated via StyleSheet.create)
│   │   ├── app-text.tsx                   # Enforces Noto Sans Bengali vs Inter font weight mapping
│   │   ├── buttons/                       # Primary, Secondary, Soft, Link, IconButton (min 48dp hitSlop), Danger
│   │   ├── inputs/                        # AppTextInput, NumericInput, PickerSheet, SearchField, Toggle
│   │   ├── navigation/
│   │   │   ├── aquatic-tab-bar.tsx        # 68dp + SafeArea bottom bar with SVG negative-space cutout + squircle
│   │   │   ├── quick-record-sheet.tsx     # Role-scoped @gorhom/bottom-sheet action menu
│   │   │   ├── app-topbar.tsx
│   │   │   └── context-lock-bar.tsx
│   │   ├── feedback/
│   │   │   ├── sync-pill.tsx              # 7 honest sync states
│   │   │   ├── tiered-alert.tsx
│   │   │   ├── empty-error-state.tsx      # stateArtworkSvg wrapper (21 edge states)
│   │   │   ├── permission-restricted.tsx  # Worker financial isolation screen
│   │   │   └── toast-host.tsx             # 4.2s Undo snackbar above bottom nav
│   │   ├── charts/
│   │   │   ├── chart-card.tsx             # SVG bar chart + accessible Table toggle
│   │   │   ├── do-ring-gauge.tsx          # Pond habitat concentric DO ring SVG
│   │   │   ├── proportional-split-bar.tsx # Cash vs Receivable & Expense settlement tracks
│   │   │   └── readiness-dial.tsx         # Manager circular completion gauge
│   │   └── svg/                           # All 34 stroke icons, brandLogoSvg, bottomNavBackdrop, 6 state artworks
│   ├── core/
│   │   ├── database/                      # expo-sqlite client, schema.ts, migrations/, repositories/
│   │   ├── sync/                          # sync-engine.ts, outbox-repo.ts, conflict-resolver.ts, network-monitor.ts
│   │   ├── api/                           # REST client (/api/v1), auth-interceptor.ts, sync-api.ts
│   │   ├── auth/                          # session-store.ts (Zustand), rbac.ts, role-guard.tsx
│   │   ├── i18n/                          # bn/en copy, toBnDigits, formatNum, formatBDT, formatDateBn
│   │   └── query/                         # query-client.ts (TanStack Query), query-keys.ts
│   ├── domain/                            # Pure TypeScript aquaculture & finance calculations + *.test.ts
│   │   ├── area.ts & area.test.ts         # convertArea (decimal/acre/hectare/configurable bigha)
│   │   ├── biomass.ts & biomass.test.ts   # calcInitialBiomassKg, calcEstimatedSurvivingCount, calcAdjustedBiomassGainKg, calcApparentFCR
│   │   ├── inventory.ts & inventory.test.ts # calcInventoryBalance
│   │   ├── finance.ts & finance.test.ts   # calcFinancialSummary (anti double-count & Cash vs Revenue)
│   │   ├── ponds.ts & ponds.test.ts       # getFarmScopedPonds, getPondFilterCounts, getVisiblePonds
│   │   └── quick-actions.ts               # getQuickRecordActions per role
│   └── features/                          # Modular vertical slice modules (1 folder per domain, consumed by src/app/)
│       ├── auth/
│       ├── dashboard/                     # Owner, Manager, Worker, Accountant S04 home compositions + AquaticCanopyHeader
│       ├── farms/
│       ├── ponds/
│       ├── cycles/
│       ├── stocking/
│       ├── feeding/
│       ├── inventory/
│       ├── water-quality/
│       ├── health-mortality/
│       ├── growth/
│       ├── expenses/
│       ├── harvest/
│       ├── sales-payments/
│       ├── reports/
│       ├── team/
│       ├── tasks/
│       ├── notifications/
│       ├── sync-center/
│       ├── profile/
│       └── subscriptions/
├── app.config.ts                          # Expo SDK Android config, adaptive icon, splash, Noto/Inter fonts, SQLite plugin
├── eas.json                               # development / preview / production (.aab) build profiles
├── package.json
└── tsconfig.json                          # strict: true, paths: { "@/*": ["./src/*"] }
```

### Folder Rules (`expo-project-structure`)
1. `mobile/src/app/` holds **only route entry components** delegating directly to `mobile/src/features/*/screens/`.
2. Shared components live in `mobile/src/components/` with colocated `StyleSheet.create` objects at the bottom of each file (no separate `.styles.ts` bloat).
3. Every domain calculator in `mobile/src/domain/` carries a colocated `*.test.ts` file matching the worked examples in PRD §9.3 & §24.6.
