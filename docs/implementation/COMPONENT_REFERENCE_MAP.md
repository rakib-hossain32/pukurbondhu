# PukurBondhu — Component Reference Map

Maps every approved prototype UI module (`prototype/js/components.js`, `prototype/styles.css`, `prototype/js/dashboard-roles.js`) to its React Native + Expo target component structure while honoring `IMPLEMENTATION_CONTRACT.md` visual locks.

---

## 1. Navigation & Shell Components

| Prototype Component / CSS | Visual Spec (`393×852`) | React Native + Expo Target | Reference PNG Verification |
|---|---|---|---|
| `renderAquaticCanopyHeader` (`.aq-canopy.is-{tone}`) | `165–183px` height, full-bleed statusbar sync (`#174A3E` / `#E8F3EE` / `#FAFBF9`), `.webp` right art, directional scrim overlay, `14px` `#FAFBF9` arch (dark roles), Farm Switcher + `Sync` + `Bell` | `<AquaticCanopyHeader>` (`View` + `expo-image` / `Skia` mask + `LinearGradient` + `Svg` arch) | `roles/{owner,manager,worker,accountant}-s04.png` |
| `renderTopBar` (`.app-topbar`) | `65px` min-height (`76px` dual-line), `#FFFFFF`, `1px solid #E3EAE5`, `44×44dp` back squircle, `18px` SemiBold title, right Sync pill | `<AppTopBar>` inside `SafeAreaView` (`edges={['top']}`) | `screenshots/393x852/S06A.png`, `S06B.png`, `S09.png` |
| `renderBottomNav` + `renderBottomNavBackdrop` | `68px` height + `18px` gesture inset, `#FFFFFF` SVG wings with `1px #E3EAE5` hairline, **transparent cubic Bézier negative-space center cutout** revealing `#FAFBF9`, `50×50dp` (`46dp` at `360`) borderless `#0B6657` squircle floating `-24px`, `44×28dp` `#E8F3EE` active pill (NO underlines) | Custom `<BottomTabBar>` for Expo Router `Tabs` using `react-native-svg` `<Path>` backdrop + floating center `Pressable` (`>= 48dp`) | `screenshots/393x852/S04.png`, `state-quick-record-closed.png` |
| Quick Record Action Sheet (`#app-overlay-mount`) | Modal scrim + `24px` top-radius bottom sheet, drag pill, role badge, `4` role-filtered `min-height: 56dp` list tiles | `@gorhom/bottom-sheet` or `@expo/ui` `BottomSheet` keyed strictly by `getQuickRecordActions(persona)` | `roles/*-quick-record-sheet.png` |

---

## 2. Dashboard Data & Pond Components

| Prototype Component / CSS | Visual Spec | React Native + Expo Target | Reference PNG |
|---|---|---|---|
| Profit Hero + Cash/Revenue Split (`.aq-editorial-fin`, `.aq-split-track`) | Open ivory canvas (`0` box), `34px` figure (`30px` on `360`), `8px` split bar (`#0B6657` cash + `#D99C2B` receivable), 3-column hairline `.aq-ledger-trio` | `<EditorialProfitSummary>` + `<ProportionalSplitBar>` | `screenshots/393x852/S04.png` |
| `renderAquaticPondHabitatRail` (`.aq-habitat-rail` + `aquaticDoRingSvg`) | Horizontal scroll (`> 2` ponds, `178px` cards / `168px` at `360`) OR 2-up CSS Grid (`.is-two-up` when `<= 2` ponds); `44×44` SVG DO gauge, badge, `आज · ~জীবভর` single-line footer | `FlatList horizontal` (`ponds.length > 2`) / 2-col `View` (`<= 2`) + `react-native-svg` DO arc | `roles/owner-s04.png`, `roles/worker-s04.png` |
| Feed Runway Horizon (`.aq-runway-band`) | `#F4F8F6` `20px` radius band, `6px` progress tracks (`#0B6657` normal, `#D99C2B` when `remainingKg < minAlertKg`) | `<FeedRunwayBand>` | `screenshots/393x852/S04.png` |
| `renderTieredAlert` (`.dash-alert-row.tier-*`) | `12px` radius with `3.5px` left semantic border (`warning` gold / `routine` teal / `critical` error); strictly *What -> Why -> CTA* | `<TieredAlertCard>` | `roles/manager-s04.png`, `roles/accountant-s04.png` |
| `renderChartCard` (`.chart-card`) | Title, period + unit metadata, legend, `320×148` SVG bars, plain-text insight banner, 1-tap `Table / Chart` toggle | `<ChartCard>` (`react-native-svg` bars + accessible `Table` toggle) | `screenshots/393x852/S11.png`, `S17.png` |

---

## 3. Forms, Buttons, Pickers & Status States

| Prototype Primitive | Measured Visual Spec | React Native Primitive & Hit-Target Rule | Reference PNG |
|---|---|---|---|
| **Buttons:** `.pb-btn-primary`, `.pb-btn-secondary`, `.pb-btn-soft`, `.pb-btn-danger`, `.pb-link-btn`, `.pb-icon-btn` | `52px` primary (`15px` radius, `#0D7262→#0B6657→#174A3E`), `50px` secondary/soft/danger, `44×44` icon squircle (`13px` radius), `.is-loading` inline spinner | `<AppButton>` & `<IconButton>` with `android_ripple`; **enforce `hitSlop` >= `48×48dp` on `.pb-link-btn` (`30–32px`), `.dash-sync-compact` (`30–32px`), and `S02` carousel dots (`8px`)** | `edge-states/state-loading-button.png`, `S03.png`, `S25.png` |
| **Inputs & Search:** `.pb-input`, `.pb-select`, `.pb-textarea`, `#pond-search-input` | `50–52px` min-height, `14px` radius, `16px` font, `#FFFFFF` bg, `#E3EAE5` border, `#0B6657` focus ring, `.is-error` `#A33D36` validation text | `<AppTextInput>` (`Noto Sans Bengali`), `<AppPicker>` (`@expo/ui` / native sheet) | `state-form-validation-auth-error.png`, `state-search-results-pangas.png` |
| **Filter Chips (`.chip-row` + `.pb-chip`)** | Full-bleed horizontal scroll (`-16px` edge bleed), `38px` pill height, `#E8F3EE` active surface (`#0B6657` border & text) | Horizontal `ScrollView` with `hitSlop={{ top: 5, bottom: 5 }}` | `state-filter-selected-alert.png`, `screenshots/360x800/S06A.png` |
| **Context Lock Bar (`.context-lock-bar`)** | `#F4F8F6` surface, `16px` radius, shows `Farm · Pond · Cycle`, `Switch` bottom-sheet button | `<ContextLockBar>` pinned above form scroll content | `screenshots/393x852/S09.png` |
| **Toast / Snackbar (`.pb-toast`)** | Floating `#174A3E` dark banner above bottom nav (`96px` from bottom), message + Undo button (`4.2s`) | `<SnackbarHost>` positioned cleanly above BottomTabBar | `edge-states/state-success-feed-toast.png` |
| **Role Restriction / Edge States (`renderPermissionRestricted`, `.state-box`)** | Centered `#FFFFFF` card (`18px` radius), `stateArtworkSvg` (`82–96px`), concise Bengali message, primary CTA | `<PermissionGate>` & `<EmptyErrorStateView>` | `roles/worker-restricted-s14.png`, `edge-states/E06.png`, `state-search-empty.png` |
