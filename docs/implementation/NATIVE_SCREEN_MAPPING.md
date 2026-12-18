# PukurBondhu — Native Screen & Visual Fidelity Mapping (31 Screens)

Binds every approved prototype screen (`docs/implementation/reference/screenshots/393x852/*.png`) to its native Expo Router route, feature screen module, native components, offline assets, and required platform adaptations.

---

## 1. Visual Lock & Platform Adaptation Rules

1. **Zero Visual Invention:** Dimensions, typography weights, colors, icons, empty-state artwork, and role layouts must match [VISUAL_FIDELITY_SPECIFICATION.md](./VISUAL_FIDELITY_SPECIFICATION.md) & [all-31-screens-spec.md](./reference/screen-specifications/all-31-screens-spec.md).
2. **Required Native Android Adaptations (Non-Visual-Breaking):**
   - **3D Hero Blend/Mask (`S04`):** Prototype uses CSS `mix-blend-mode: multiply` (`worker-feeding.webp`, `accountant-harvest.webp`) and radial `mask-image` (`manager-operations.webp`). On React Native Android, either supply pre-composited transparent-alpha `.webp` cutouts over matching background tints OR render via `@shopify/react-native-skia` (`BlendMode.Multiply` / radial mask shader) so zero hard rectangle seams appear.
   - **Negative-Space Floating Bottom Nav:** Implement custom Expo Router `<AquaticTabBar />` using `react-native-svg` (`bottom-nav-backdrop.svg` Bézier path stretched cleanly with `preserveAspectRatio="none"`) + floating central `Pressable` above `#FAFBF9` + `useSafeAreaInsets().bottom`.
   - **Android Touch Targets:** Keep compact visual aesthetics on inline links (`.pb-link-btn`, `S02` carousel dots, `30–32dp` header sync pills) while setting React Native `hitSlop` so every interactive touch region meets `>= 48×48dp`.
   - **Dual-Script Fonts:** Build `<AppText>` wrapper routing Bengali runs cleanly to `NotoSansBengali_*` weights (`400–700`, `lineHeight >= 1.45x`) and Latin/numeric runs to `Inter_*` (`tabular-nums`).

---

## 2. Complete 31-Screen Native Mapping Matrix

| ID | Approved Reference Screenshot | Expo Router Path (`src/app/...`) | Feature Screen Module (`src/features/...`) | Key Assets & Special Native Adaptations |
|---|---|---|---|---|
| `S01` | `screenshots/393x852/S01.png` | `/(auth)/splash.tsx` | `auth/screens/SplashScreen.tsx` | `brandLogoSvg` SVG (`#0B6657` full bleed, light status bar) |
| `S02` | `screenshots/393x852/S02.png` | `/(auth)/onboarding.tsx` | `auth/screens/OnboardingScreen.tsx` | `Horizontal FlatList` pager, `stateArtworkSvg`, `hitSlop` >= 48dp on pager dots |
| `S03` | `screenshots/393x852/S03.png` | `/(auth)/sign-in.tsx` | `auth/screens/SignInScreen.tsx` | BD `+880` phone keypad, 6-box OTP input, Local Mode UUID claim bypass |
| `S04` | `roles/{owner,manager,worker,accountant}-s04.png` | `/(tabs)/index.tsx` | `dashboard/screens/{Owner,Manager,Worker,Accountant}Home.tsx` | `4` localized `.webp` 3D dioramas (`expo-image`/Skia), DO ring gauges SVG, split cash/settlement tracks |
| `S05` | `screenshots/393x852/S05.png` | `/farms/form.tsx` | `farms/screens/FarmFormScreen.tsx` | District/Upazila selectors, collapsible optional GPS/notes disclosure |
| `S06A` | `screenshots/393x852/S06A.png` | `/(tabs)/ponds.tsx` | `ponds/screens/PondListScreen.tsx` | Horizontal `ScrollView` filter chips (`38dp`), live SQLite-derived chip counts, `FlatList` + empty artwork |
| `S06B` | `screenshots/393x852/S06B.png` | `/ponds/[pondId].tsx` | `ponds/screens/PondDetailScreen.tsx` | Horizontal 6-tab bar, live `convertArea` unit switcher, historical cycle table, soft Archive dialog |
| `S06C` | `screenshots/393x852/S06C.png` | `/ponds/form.tsx` | `ponds/screens/PondFormScreen.tsx` | Decimal / Acre / Hectare / configurable Bigha input & preview |
| `S07` | `screenshots/393x852/S07.png` | `/ponds/cycle-setup.tsx` | `cycles/screens/CycleSetupScreen.tsx` | 3-step form stepper, active/closed validation |
| `S08` | `screenshots/393x852/S08.png` | `/ponds/stocking.tsx` | `stocking/screens/StockingEntryScreen.tsx` | Toggle Stocking vs Live Transfer; computes `calcInitialBiomassKg` |
| `S09` | `screenshots/393x852/S09.png` | `/operations/feeding.tsx` | `feeding/screens/QuickFeedingScreen.tsx` | Pinned `<ContextLockBar />`, 1-tap `Repeat Last Feed`, `kg` shortcut chips, SQLite tx + Undo toast |
| `S10` | `screenshots/393x852/S10.png` | `/operations/inventory/index.tsx` | `inventory/screens/FeedInventoryScreen.tsx` | Purchase (`inventory/purchase`) & Audited Adjustment (`inventory/adjust`) sheets |
| `S11` | `screenshots/393x852/S11.png` | `/operations/water-quality.tsx` | `water-quality/screens/WaterQualityScreen.tsx` | pH/DO/Temp/TAN/Secchi inputs, device & method provenance, non-diagnostic notice, SVG chart + Table toggle |
| `S12` | `screenshots/393x852/S12.png` | `/operations/mortality.tsx` | `mortality/screens/MortalityScreen.tsx` | Image picker (`expo-image-picker`), symptom tags, non-prescriptive consultation escalation |
| `S13` | `screenshots/393x852/S13.png` | `/operations/growth.tsx` | `growth/screens/GrowthSamplingScreen.tsx` | Live mean weight, `calcApparentFCR` (`ESTIMATED` / `INSUFFICIENT_DATA` badge) |
| `S14` | `screenshots/393x852/S14.png` | `/finance/expenses.tsx` (`+` Tab 2 for Accountant) | `expenses/screens/ExpensesScreen.tsx` | Protected route (`Owner`, `Accountant`), Void-with-Reason modal creating `AuditEvent` |
| `S15` | `screenshots/393x852/S15.png` | `/finance/harvest.tsx` | `harvest/screens/HarvestSaleScreen.tsx` | Partial/Final switch, deductions calculator, splits Sale & initial Cash Receipt |
| `S16` | `screenshots/393x852/S16.png` | `/finance/payments.tsx` | `sales-payments/screens/PaymentsReceivablesScreen.tsx` | Buyer due tracker, partial payment receipt (`নগদ`/`বিকাশ`/`ব্যাংক`) |
| `S17` | `screenshots/393x852/S17.png` | `/(tabs)/reports.tsx` | `reports/screens/ReportsScreen.tsx` | Period & scope chips, Revenue vs Cash vs Expense separation, formula explainer, Chart/Table toggle, Share export (`expo-sharing` / `expo-print`) |
| `S18` | `screenshots/393x852/S18.png` | `/team/members.tsx` | `team/screens/MembersScreen.tsx` | Role badges, pond scope summary |
| `S19` | `screenshots/393x852/S19.png` | `/team/invite.tsx` | `team/screens/InviteMemberScreen.tsx` | Owner-only invite form, role & pond scope selector |
| `S20` | `screenshots/393x852/S20.png` | `/team/roles.tsx` | `team/screens/RolesMatrixScreen.tsx` | Read-only transparent permission table matching RBAC rules |
| `S21` | `screenshots/393x852/S21.png` | `/(tabs)/reports.tsx` (Mgr/Wkr) & `/team/tasks.tsx` | `tasks/screens/TasksScreen.tsx` | Interactive task completion toggle + Manager assignment modal |
| `S22` | `screenshots/393x852/S22.png` | `/team/approvals.tsx` | `team/screens/ApprovalsScreen.tsx` | Approve/decline purchase & repair requests with audit note |
| `S23` | `screenshots/393x852/S23.png` | `/activity.tsx` | `team/screens/ActivityHistoryScreen.tsx` | Filterable audit & operations feed (`FlatList`) |
| `S24` | `screenshots/393x852/S24.png` | `/notifications.tsx` | `notifications/screens/NotificationsScreen.tsx` | Local alert list (`low feed`, `DO threshold`, `due reminder`) |
| `S25` | `screenshots/393x852/S25.png` | `/sync.tsx` | `sync-center/screens/SyncCenterScreen.tsx` | All 7 honest sync states, pending outbox inspector, Conflict diff resolution UI |
| `S26` | `screenshots/393x852/S26.png` | `/(tabs)/profile.tsx` | `profile/screens/ProfileScreen.tsx` | Active persona card, links to Team, Sync, Preferences, Subscriptions, Help |
| `S27` | `screenshots/393x852/S27.png` | `/settings/preferences.tsx` | `profile/screens/PreferencesScreen.tsx` | Live `bn/en` switcher, unit selector (`bighaDecimal` preference) |
| `S28` | `screenshots/393x852/S28.png` | `/settings/backup-subscription.tsx` | `subscriptions/screens/BackupSubscriptionScreen.tsx` | Encrypted SQLite local backup export/restore + transparent tier summary |
| `S29` | `screenshots/393x852/S29.png` | `/settings/support-privacy.tsx` | `profile/screens/SupportPrivacyScreen.tsx` | FAQ, legal/non-diagnostic notices, two-step Account Deletion flow |
