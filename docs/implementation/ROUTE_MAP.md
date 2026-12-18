# PukurBondhu — Expo Router Navigation & Route Map

Follows `expo-router` conventions with file-based routes exclusively inside `mobile/src/app/`, preserving the `5`-slot role-aware bottom bar, floating negative-space **Quick Record** squircle, and strict role route protection.

---

## 1. Root & Auth Stack Hierarchy

```
/ (index.tsx) ──► Hydrates SQLite + local profile + last active farm
  ├─► First launch / unsigned? ──► /(auth)/splash (S01) ──► /(auth)/onboarding (S02) ──► /(auth)/sign-in (S03)
  │                                                                                             │
  │                                  ┌─── OTP Verified OR "লোকাল মোডে চালু করুন" ─────────────┘
  ▼                                  ▼
/(tabs)  ◄──────────────────────────────────────────────────────────────────────────────────────┘
```

### Authentication Routes (`mobile/src/app/(auth)/`)
- `_layout.tsx`: `<Stack screenOptions={{ headerShown: false, animation: 'fade' }} />` (bottom nav hidden).
- `splash.tsx` (`S01`): Dark Teal `#0B6657` status bar (`StatusBar style="light"`), auto-advances or navigates on CTA `"শুরু করুন"` to `/(auth)/onboarding`.
- `onboarding.tsx` (`S02`): 4-slide pager, `bn`/`en` switcher, skip -> `/(auth)/sign-in`.
- `sign-in.tsx` (`S03`): Mobile `+880` OTP verification (`S03`) OR non-blocking `"লোকাল মোডে চালু করুন"` creating/resuming a local UUID user & seeding/creating farm.

---

## 2. Main Tab Architecture (`mobile/src/app/(tabs)/`)

Uses `<Tabs tabBar={(props) => <AquaticTabBar {...props} />} screenOptions={{ headerShown: false }}>` rendering **exactly 5 visual slots** matching [NAVIGATION_SYSTEM.md](../design-system/NAVIGATION_SYSTEM.md) and [COMPONENT_REFERENCE_MAP.md](./COMPONENT_REFERENCE_MAP.md):

| Slot | Route File | Owner Label | Manager Label | Worker Label | Accountant Label | Bottom Nav Visibility |
|---|---|---|---|---|---|---|
| **Tab 1** | `(tabs)/index.tsx` | হোম (`S04`) | হোম (`S04`) | হোম (`S04`) | হোম (`S04`) | Active |
| **Tab 2** | `(tabs)/ponds.tsx` | পুকুর (`S06A`) | পুকুর (`S06A`) | আমার পুকুর (`S06A` scoped) | খাতা (`S14` Expenses) | Active |
| **Center Button** | *(No tab route — Global Floating Action)* | **রেকর্ড** | **রেকর্ড** | **দ্রুত কাজ** | **হিসাব** | Opens `<QuickRecordSheet />` (`getQuickRecordActions(role)`) |
| **Tab 4** | `(tabs)/reports.tsx` | রিপোর্ট (`S17`) | কাজ (`S21` Tasks) | কাজ (`S21` Tasks) | রিপোর্ট (`S17`) | Active |
| **Tab 5** | `(tabs)/profile.tsx` | প্রোফাইল (`S26`) | প্রোফাইল (`S26`) | প্রোফাইল (`S26`) | প্রোফাইল (`S26`) | Active |

### Central Signature Quick Record Routing Table
When tapped from **any** tab or compatible detail screen, `<QuickRecordSheet />` pushes onto the root `<Stack>` without adding an awkward tab state:
- **Owner:** Add Farm (`/farms/form`) · Add Pond (`/ponds/form`) · Add Expense (`/finance/expenses`) · Add Harvest (`/finance/harvest`)
- **Manager:** Record Feeding (`/operations/feeding`) · Water Test (`/operations/water-quality`) · Report Mortality (`/operations/mortality`) · Assign Task (`/team/tasks`)
- **Worker:** Record Feeding (`/operations/feeding`) · Complete Task (`/(tabs)/reports` -> `S21`) · Report Fish Issue (`/operations/mortality`) · Water Observation (`/operations/water-quality`)
- **Accountant:** Add Expense (`/finance/expenses`) · Record Sale (`/finance/harvest`) · Record Payment (`/finance/payments`) · Receivables (`/finance/payments?focus=due`)

---

## 3. Nested Feature Stack, Modals & Protected Routes

All deep screens push onto the Root `<Stack>` above `(tabs)` so the Android hardware Back button pops predictably:

| Route Pattern | Screen ID | Presentation | Role Access / Guard |
|---|---|---|---|
| `/farms/form?farmId=...` | `S05` | `card` push | Owner (`roleGuard(['owner'])`) |
| `/farms/context-switcher` | Modal Sheet | `formSheet` / `transparentModal` | All (Worker shows assigned ponds only) |
| `/ponds/[pondId]?tab=...` | `S06B` | `card` push | All (Worker scoped to assigned pond IDs; Finance tab omitted for Worker) |
| `/ponds/form?pondId=...` | `S06C` | `card` push | Owner, Manager |
| `/ponds/cycle-setup?pondId=...` | `S07` | `card` push | Owner, Manager |
| `/ponds/stocking?pondId=...` | `S08` | `card` push | Owner, Manager |
| `/operations/feeding?pondId=...` | `S09` | `card` push | Owner, Manager, Worker |
| `/operations/inventory` | `S10` | `card` push | Owner, Manager, Accountant, Worker (read-only view) |
| `/operations/inventory/purchase` | Sub-sheet | `formSheet` | Owner, Manager, Accountant |
| `/operations/inventory/adjust` | Sub-sheet | `formSheet` | Owner, Manager |
| `/operations/water-quality?pondId=...` | `S11` | `card` push | Owner, Manager, Worker |
| `/operations/mortality?pondId=...` | `S12` | `card` push | Owner, Manager, Worker |
| `/operations/growth?pondId=...` | `S13` | `card` push | Owner, Manager, Worker |
| `/finance/_layout` | Guard | Layout wrapper | **`canSeeFinance` (`owner`, `accountant`)** — Worker/Manager render `PermissionRestricted` (`S14`–`S16`)! |
| `/finance/expenses` | `S14` | `card` push | Protected |
| `/finance/harvest` | `S15` | `card` push | Owner, Accountant (Manager partial harvest ops route guarded) |
| `/finance/payments` | `S16` | `card` push | Owner, Accountant |
| `/team/members` (`S18`), `invite` (`S19`), `roles` (`S20`), `tasks` (`S21`), `approvals` (`S22`) | `S18`–`S22` | `card` push | Enforced by role (`S19` Owner only; `S22` Owner/Manager) |
| `/activity` (`S23`), `/notifications` (`S24`), `/sync` (`S25`) | `S23`–`S25` | `card` push | All |
| `/settings/preferences` (`S27`), `backup-subscription` (`S28`), `support-privacy` (`S29`) | `S27`–`S29` | `card` push | All (`S28` Owner/Accountant controls) |

**Protected Route Guarantee:** Protected checks run BOTH at route layout level (`usePermission()` guard redirecting or rendering `<PermissionRestricted />`) AND at the SQLite repository query layer (Worker queries explicitly filter `WHERE id IN (SELECT pond_id FROM member_pond_scope ...)`), preventing data leaks via deep links.
