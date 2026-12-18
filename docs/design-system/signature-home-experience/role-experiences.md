# Role-Based Home Architecture & Data Traceability Specification

All figures rendered on `S04` are computed dynamically from `state` (`prototype/js/data.js` and `prototype/js/domain.js`). Zero synthetic percentages or invented trend points are displayed.

---

## 1. Owner — Executive Farm Intelligence (`renderOwnerHome`)

- **Hero Architecture (`is-owner` Forest-Teal Aquatic Canopy):**
  - Integrates Android status bar + interactive farm switcher + honest sync pill + notification bell into one full-bleed aquatic canopy with concentric water contours.
  - Displays live farm extent computed from `farmPonds`: total pond count (`৪`), active cycles (`৩`), total water area (`১৮০ শতাংশ`), and combined estimated standing biomass (`~৪,৭১০ কেজি`, explicitly labeled `আনুমানিক`).
- **Editorial Profit & Cashflow Clarity:**
  - Primary profit anchor computed from `calcFinancialSummary`: `estProfit = totalRevenue - totalExpenseShown` (`৳৫০,০০০`).
  - Proportional horizontal allocation bar splits booked revenue (`৳১,৮৫,০০০`) cleanly into **Cash Received** (`৳১,৪৫,০০০` / `৭৮%`, Deep Teal fill) vs **Outstanding Receivable** (`৳৪০,০০০` / `২২%`, Muted Gold fill), separating accrual revenue from cash in hand.
  - Direct hairline ledger summary links to `S17` (Reports), `S14` (Expenses), and `S16` (Receivables).
- **Aquatic Pond Habitat Matrix:**
  - Replaces white boxes with open habitat cards featuring concentric SVG oxygen gauges showing live `DO mg/L` inside the ring, explicit status text tags (`স্বাভাবিক`, `অক্সিজেন সতর্ক`, `প্রস্তুতি`), estimated biomass, and today's feeding total.
- **Real Feed Runway Visualization:**
  - Renders actual per-product stock balances from `state.feedInventory` (`মেগা ফ্লোটিং: ১৮০ কেজি`, `কোয়ালিটি সিঙ্কিং: ২৫৫ কেজি`, `স্টার্টার: ৩২ কেজি`) with threshold tick markers at each feed's `minAlertKg`.

---

## 2. Manager — Intelligent Operations Center (`renderManagerHome`)

- **Hero Architecture (`is-manager` Tactical Command Canopy):**
  - Features a live radial task readiness gauge (`completedTasks / totalTasks`, e.g. `১/৩`) paired with urgent field priorities (`২টি কাজ বাকি · আজ ৪৮ কেজি খাদ্য`) and today's feed distribution.
  - Strictly hides Owner revenue, profit, and receivable figures (`!html.includes('১,৮৫,০০০')`).
- **Triage-First Ordering:**
  1. Immediate water/inventory warnings appear directly beneath the command canopy (`পুকুর ০২: DO ৩.৯ mg/L ও অ্যামোনিয়া ০.৪২` with expert-review disclaimer, plus low feed stock if active).
  2. Direct 2×2 tactical field grid (`খাদ্য এন্ট্রি S09`, `পানি পরীক্ষা S11`, `মৃত্যুহার S12`, `কাজ বণ্টন S21`).
  3. Compact pond telemetry inspection table (`DO`, `pH`, temperature, today's feed).
  4. Interactive task checklist (`toggle-task`) with assignee, due window, and approval queue badge (`S22`).

---

## 3. Worker — Premium Field Workspace (`renderWorkerHome`)

- **Hero Architecture (`is-worker` Sunlit Airy Canopy):**
  - High-legibility pale green surface (`#E8F3EE` → `#FAFBF9`) displaying personal greeting (`সুপ্রভাত, রাশেদুল`), farm identity, and assigned pond count (`২টি পুকুর`).
- **Zero Financial Leakage & Zero Complex Charts:**
  - No revenue, expense, profit, receivables, or analytical graphs appear anywhere on the screen.
- **Immediate Task Anchor & Assigned Ponds:**
  - Primary sculpted pond-ripple card elevates the worker's next uncompleted task from `state.tasks` (`বিকালের ১৮ কেজি ফ্লোটিং ফিড দিন · পুকুর ০১ · বিকাল ৪:৩০`) with two oversized `>= 52dp` buttons: `খাদ্য এন্ট্রি দিন` (`S09`) and `শেষ হয়েছে` (`toggle-task`).
  - Scoped strictly to `workerAssignedPondIds` (`পুকুর ০১` & `পুকুর ০৩`) with large two-tap buttons for Issue Reporting (`S12`), Water Observation (`S11`), and All Tasks (`S21`), followed by supervisor guidance and recent local/synced submissions.

---

## 4. Accountant — Financial Intelligence Workspace (`renderAccountantHome`)

- **Hero Architecture (`is-accountant` Editorial Treasury Header):**
  - Warm ivory-to-soft-surface architectural header separating **Cash Received** (`৳১,৪৫,০০০`) with an animated-ready `৭৮%` collection dial from **Booked Sales Revenue** (`৳১,৮৫,০০০`) and **Outstanding Receivables** (`৳৪০,০০০`).
- **Reconciliation Bars:**
  - Stacked cashflow reconciliation visual comparing Sales Collection (`৳১,৪৫,০০০` collected vs `৳৪০,০০০` unpaid) alongside Expense Settlement computed live from `state.expenses` (`পরিশোধিত ৳১,২২,৫০০` vs `বাকি/দেনা ৳১২,৫০০`).
- **Buyer Receivable Spotlight & Audit-Safe Ledger:**
  - Highlights open buyer dues (`হাজী ফিশ আড়ৎ` with invoice date and collection progress), links to pending purchase approvals (`S22`), and lists recent auditable expense vouchers (`S14`).
