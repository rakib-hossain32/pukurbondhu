# PukurBondhu — Approved Screen Reference Index

**Capture Timestamp:** 2026-12-17  
**Deterministic Seed State (`createInitialState()` in `prototype/js/data.js`):**
- **Selected Farm:** `farm-1` (`রহমান ফিশ ফার্ম`, ত্রিশাল, ময়মনসিংহ) — `4` ponds (`3` active, `1` DO warning `3.9 mg/L`, `1` idle preparation pond)
- **Selected Pond:** `pond-1` (`পুকুর ০১ (বড় পুকুর)` — পাঙ্গাস, `50` decimal)
- **Selected Culture Cycle:** `cycle-1` (`জুলাই–ডিসেম্বর ২০২৬`)
- **Default Filters & Locale:** `pondFilter = 'all'`, `pondSearchQuery = ''`, `syncState = 'synced'`, `lang = 'bn'` (plus English check on `S04`)

---

## 1. Captured Reference Directories (`docs/implementation/reference/`)

| Folder | File Count | Coverage |
|---|---|---|
| `reference/screenshots/393x852/` | `31` PNGs | Primary reference frame (`393×852`) for every screen `S01`–`S29` (`S06A`, `S06B`, `S06C`). |
| `reference/screens/` | `37` PNGs | Canonical per-screen captures `S01.png`–`S29.png` + `flow-A-start.png` through `flow-F-start.png` (showing Flow banner + initial screen). |
| `reference/screenshots/360x800/` | `13` PNGs | Compact frame verification: all `4` role `S04` dashboards, `S01`, `S06A`, `S06B`, `S09`, `S10`, `S14`, `S17`, `S25`, and `S04-quick-record-open.png`. |
| `reference/screenshots/412x915/` | `8` PNGs | Large frame verification: all `4` role `S04` dashboards, `S06A`, `S06B`, `S17`, `S25`. |
| `reference/roles/` | `11` PNGs | `owner-s04`, `manager-s04`, `worker-s04`, `accountant-s04`, `owner-s04-en`, all `4` role-specific Quick Record sheets (`*-quick-record-sheet.png`), plus `worker-restricted-s14.png` and `manager-restricted-s17.png`. |
| `reference/edge-states/` | `32` PNGs | All `21` edge states (`E01.png`–`E21.png`) + `11` live interaction states (Quick Record closed/open, selected alert filter, `পাঙ্গাস` search result, empty search, validation error, loading button spinner, offline, pending sync, conflict sync, and save success + Undo toast). |
| `reference/screen-specifications/` | `2` files | `all-31-screens-spec.md` (15-point per-screen specification) + `dom-metrics.json` (Chromium DOM measurements across `47` captures). |
| `reference/assets/` | `55` files | Preserved binary fonts (`8` `.woff2` + `fonts.css`), `4` 3D hero `.webp` files, and `42` standalone `.svg` exports (`brand-logo.svg`, `bottom-nav-backdrop.svg`, `34` icons, `6` state artworks). |

---

## 2. Complete 31-Screen Index (`393×852` Primary Baseline)

| Screen ID | Title (BN / EN) | Primary Reference PNG | Multi-Viewport & Role Links |
|---|---|---|---|
| `S01` | স্প্ল্যাশ স্ক্রিন / Splash | `screenshots/393x852/S01.png` | `360x800/S01.png`, `screens/flow-A-start.png` |
| `S02` | অনবোর্ডিং / Onboarding | `screenshots/393x852/S02.png` | `screens/S02.png` |
| `S03` | লগইন / ওটিপি / লোকাল মোড | `screenshots/393x852/S03.png` | `edge-states/state-form-validation-auth-error.png` |
| `S04` | খামার ড্যাশবোর্ড / Farm Dashboard | `screenshots/393x852/S04.png` | `roles/{owner,manager,worker,accountant}-s04.png`, `360x800/S04-*.png`, `412x915/S04-*.png`, `roles/owner-s04-en.png` |
| `S05` | খামার তৈরি ও সম্পাদনা | `screenshots/393x852/S05.png` | `screens/S05.png` |
| `S06A` | পুকুর তালিকা / Pond List | `screenshots/393x852/S06A.png` | `360x800/S06A.png`, `412x915/S06A.png`, `state-filter-selected-alert.png`, `state-search-results-pangas.png`, `state-search-empty.png` |
| `S06B` | পুকুর বিস্তারিত / Pond Detail | `screenshots/393x852/S06B.png` | `360x800/S06B.png`, `412x915/S06B.png`, `screens/flow-C-start.png`, `screens/flow-E-start.png` |
| `S06C` | পুকুর যোগ ও সম্পাদনা | `screenshots/393x852/S06C.png` | `screens/S06C.png` |
| `S07` | চাষ চক্র সেটআপ | `screenshots/393x852/S07.png` | `edge-states/E03.png` |
| `S08` | পোনা মজুদ এন্ট্রি | `screenshots/393x852/S08.png` | `screens/S08.png` |
| `S09` | দ্রুত খাদ্য এন্ট্রি | `screenshots/393x852/S09.png` | `360x800/S09.png`, `state-loading-button.png`, `state-success-feed-toast.png` |
| `S10` | খাদ্য মজুদ / Inventory | `screenshots/393x852/S10.png` | `360x800/S10.png`, `edge-states/E05.png`, `edge-states/E12.png` |
| `S11` | পানির গুণমান পরীক্ষা | `screenshots/393x852/S11.png` | `edge-states/E13.png` |
| `S12` | মাছের স্বাস্থ্য ও মৃত্যুহার | `screenshots/393x852/S12.png` | `screens/S12.png` |
| `S13` | মাছের বৃদ্ধি পরিমাপ | `screenshots/393x852/S13.png` | `screens/S13.png` |
| `S14` | খরচ ব্যবস্থাপনা / Expenses | `screenshots/393x852/S14.png` | `360x800/S14.png`, `roles/worker-restricted-s14.png` |
| `S15` | মাছ আহরণ ও বিক্রি | `screenshots/393x852/S15.png` | `screens/S15.png` |
| `S16` | পেমেন্ট ও বকেয়া হিসাব | `screenshots/393x852/S16.png` | `screens/S16.png` |
| `S17` | রিপোর্ট ও বিশ্লেষণ | `screenshots/393x852/S17.png` | `360x800/S17.png`, `412x915/S17.png`, `roles/manager-restricted-s17.png` |
| `S18` | খামার সদস্য তালিকা | `screenshots/393x852/S18.png` | `screens/flow-F-start.png` |
| `S19` | কর্মী আমন্ত্রণ | `screenshots/393x852/S19.png` | `screens/S19.png` |
| `S20` | পদ ও অনুমতি ব্যবস্থাপনা | `screenshots/393x852/S20.png` | `screens/S20.png` |
| `S21` | দৈনিক কাজ ও সম্পন্নকরণ | `screenshots/393x852/S21.png` | `screens/S21.png` |
| `S22` | অনুমোদন অনুরোধ | `screenshots/393x852/S22.png` | `screens/S22.png` |
| `S23` | কার্যক্রমের ইতিহাস | `screenshots/393x852/S23.png` | `screens/S23.png` |
| `S24` | বিজ্ঞপ্তি কেন্দ্র | `screenshots/393x852/S24.png` | `screens/S24.png` |
| `S25` | সিঙ্ক ও অফলাইন কেন্দ্র | `screenshots/393x852/S25.png` | `360x800/S25.png`, `412x915/S25.png`, `state-conflict-sync-center.png` |
| `S26`–`S29` | প্রোফাইল, ভাষা/একক, ব্যাকআপ/সাবস্ক্রিপশন, সহায়তা/মুছুন | `screenshots/393x852/S26.png`–`S29.png` | `screens/S26.png`–`S29.png`, `edge-states/E21.png` |

---

## 3. Honest Gap & Coverage Boundaries Report

Per the Visual Reference Atlas mandate, uncaptured secondary permutations are stated explicitly:
1. **Non-Home Multi-Viewport Matrix:** Secondary form/settings screens (`S02`, `S03`, `S05`, `S06C`–`S08`, `S11`–`S13`, `S15`, `S16`, `S18`–`S24`, `S26`–`S29`) were captured completely at Primary `393×852`, while `360×800` and `412×915` focused on all `4` `S04` role homes plus representative dense screens (`S01`, `S06A`, `S06B`, `S09`, `S10`, `S14`, `S17`, `S25`).
2. **English (`lang=en`) Full Capture:** Full English toggle visual capture is recorded for `S04` (`roles/owner-s04-en.png`), not all `31` individual screens.
3. **Interactive Multi-Step Flow Mid-Steps & Modals:** Flows `A`–`F` captured their start state banners (`flow-A-start.png`–`flow-F-start.png`), and Quick Record bottom sheets (`roles/*-quick-record-sheet.png`); secondary sub-modals (Context Switcher sheet, Feed Purchase modal, Stock Adjust modal, Void Expense modal, Account Delete confirmation modal, `S06B` tabs 2–6) are verified functionally in the prototype and tests but do not have standalone modal PNGs yet.
