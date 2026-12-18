# PukurBondhu — Approved Screen, Flow, Persona & Edge-State Inventory

**Source of Truth:** `prototype/js/data.js`, `prototype/js/screens-foundation.js`, `prototype/js/screens-operations.js`, `prototype/js/screens-team.js`, `prototype/js/dashboard-roles.js`, `prototype/js/app.js`

---

## 1. Complete 31-Screen Catalog (`SCREEN_CATALOG` / `SCREEN_RENDERERS`)

Every screen ID below maps to an implemented export (`renderS01`–`renderS29`, plus `S06A`/`S06B`/`S06C`) verified across all 4 personas (`124` render checks passing).

### Group A — App Foundation & Onboarding (`screens-foundation.js`)
| ID | Bengali Title | English Title | Bottom Nav Tab | Key Live Interactions Implemented |
|---|---|---|---|---|
| `S01` | স্প্ল্যাশ স্ক্রিন | Splash Screen | `none` | Full-bleed `#0B6657` identity, pond-ripple SVG mark, CTA to `S02` |
| `S02` | অনবোর্ডিং | Onboarding | `none` | Step progress (`0..3`), `bn`/`en` language toggle, skip/continue to `S03` |
| `S03` | লগইন / ওটিপি / লোকাল মোড | Auth & Local Mode | `none` | Mobile number entry, demo OTP (`482915`), validation error preview, passwordless Local Mode entry |

### Group B — Home & Farms (`dashboard-roles.js`, `screens-foundation.js`)
| ID | Bengali Title | English Title | Bottom Nav Tab | Key Live Interactions Implemented |
|---|---|---|---|---|
| `S04` | খামার ড্যাশবোর্ড | Farm Dashboard (4 Role Experiences) | `home` | Owner (`owner-aquaculture.webp`), Manager (`manager-operations.webp`), Worker (`worker-feeding.webp`), Accountant (`accountant-harvest.webp`); farm switcher, task toggles, pond navigation |
| `S05` | খামার তৈরি ও সম্পাদনা | Create / Edit Farm | `home` | Farm name, district, upazila, farm type, coordinates, status, live save to `state.farms` |
| `S06A` | পুকুর তালিকা | Pond List | `ponds` | Farm & role scoping (Worker sees 2 assigned ponds), live counts, dynamic filters (`All`, `Active`, `Alert`, `Idle`), BN/EN `#pond-search-input`, contextual empty state |
| `S06B` | পুকুর বিস্তারিত | Pond Detail | `ponds` | 6 tabs (`সংক্ষিপ্ত`, `খাদ্য`, `পানি`, `বৃদ্ধি ও মৃত্যু`, `আর্থিক`, `চক্র ইতিহাস`), unit conversion display (`convertArea`), Archive flow |
| `S06C` | পুকুর যোগ ও সম্পাদনা | Create / Edit Pond | `ponds` | Decimal/Acre/Hectare/Bigha unit selection, water depth, type, culture system, live state save |

### Group C — Culture & Stock (`screens-foundation.js`)
| ID | Bengali Title | English Title | Bottom Nav Tab | Key Live Interactions Implemented |
|---|---|---|---|---|
| `S07` | চাষ চক্র সেটআপ | Culture Cycle Setup | `ponds` | 3-step stepper (`cycleSetupStep`), species, planned start/end dates, manager, save & reopen |
| `S08` | পোনা মজুদ এন্ট্রি | Fish Stocking Entry | `ponds` | Stocking & Transfer modes, hatchery/supplier, avg weight (`g`/`kg`), initial biomass calc, live append |

### Group D — Daily Operations (`screens-operations.js`)
| ID | Bengali Title | English Title | Bottom Nav Tab | Key Live Interactions Implemented |
|---|---|---|---|---|
| `S09` | দ্রুত খাদ্য এন্ট্রি | Quick Feeding Entry | `record` | Context-locked Farm/Pond/Cycle, Repeat Last Feed, quick kg shortcuts (`5, 10, 15, 20, 25, 40`), low-stock check, instant save + `4.2s` Undo toast |
| `S10` | খাদ্য মজুদ (ইনভেন্টরি) | Feed Inventory | `record` | Product cards, Opening/Purchased/Consumed/Adjusted ledger balance (`calcInventoryBalance`), Purchase & Audited Stock Adjustment modals |
| `S11` | পানির গুণমান পরীক্ষা | Water Quality Monitoring | `record` | pH, DO, Temp, Ammonia/TAN, Alkalinity, Secchi depth, test method/device, expert threshold disclaimer (non-diagnostic), live save |
| `S12` | মাছের স্বাস্থ্য ও মৃত্যুহার | Fish Health & Mortality | `record` | Dead fish count, species, symptoms, estimated weight, consultation toggle, non-prescriptive action log, live save |
| `S13` | মাছের বৃদ্ধি পরিমাপ | Fish Growth Tracking | `record` | Sample count, total/avg weight, live `calcApparentFCR` (`ESTIMATED` vs `INSUFFICIENT_DATA`), estimated biomass tag, live save |

### Group E — Business & Finance (`screens-operations.js`)
| ID | Bengali Title | English Title | Bottom Nav Tab | Key Live Interactions Implemented |
|---|---|---|---|---|
| `S14` | খরচ ব্যবস্থাপনা | Expense Management | `record` | Strictly hidden for Worker; categories, payment status, void-with-reason modal (`AuditEvent`), non-double-counting inventory flag |
| `S15` | মাছ আহরণ ও বিক্রি | Harvest & Sales | `record` | Strictly hidden for Worker; Partial vs Final harvest, kg, buyer, price/kg, deductions, payment received, live creation of sale & due |
| `S16` | পেমেন্ট ও বকেয়া হিসাব | Payment & Receivables | `reports` | Strictly hidden for Worker; total vs received vs remaining due per sale, partial payment receipt (`bKash`/`Cash`/`Bank`) |
| `S17` | রিপোর্ট ও বিশ্লেষণ | Reports & Analytics | `reports` | Strictly hidden for Worker; `today`/`7d`/`monthly`/`custom`/`cycle` filters, SVG chart + accessible Table toggle, CSV/PDF preview summary |

### Group F — Team & Supporting (`screens-team.js`)
| ID | Bengali Title | English Title | Bottom Nav Tab | Key Live Interactions Implemented |
|---|---|---|---|---|
| `S18` | খামার সদস্য তালিকা | Farm Members | `profile` | Member list with roles & pond assignments |
| `S19` | কর্মী আমন্ত্রণ | Worker Invitations | `profile` | Invite phone number + role selection + pending badge |
| `S20` | পদ ও অনুমতি ব্যবস্থাপনা | Roles & Permissions | `profile` | Interactive matrix displaying role boundaries across 4 personas |
| `S21` | দৈনিক কাজ ও সম্পন্নকরণ | Tasks & Completion | `home` | Interactive task list (`toggle-task`) + task assignment workflow |
| `S22` | অনুমোদন অনুরোধ | Approval Requests | `profile` | Approve / decline manager & worker expense requests (`resolve-approval`) |
| `S23` | কার্যক্রমের ইতিহাস | Activity History | `home` | Chronological farm & audit event feed |
| `S24` | বিজ্ঞপ্তি কেন্দ্র | Notification Center | `home` | Prioritized alerts for low feed stock, water review, and buyer receivables |
| `S25` | সিঙ্ক ও অফলাইন কেন্দ্র | Sync Center | `profile` | All 7 sync states switcher (`synced`, `local`, `pending`, `syncing`, `offline`, `failed`, `conflict`), conflict resolution, `Reset Demo Data` |
| `S26` | প্রোফাইল ও সেটিংস | Profile & Settings | `profile` | Persona indicator, navigation hubs to units, backup, team, privacy |
| `S27` | ভাষা ও পরিমাপ একক | Language & Units | `profile` | `বাংলা` / `English`, Decimal/Acre/Bigha unit prefs (`bighaDecimal = 33`) |
| `S28` | ক্লাউড ব্যাকআপ ও সাবস্ক্রিপশন | Backup & Subscription | `profile` | Transparent Free/Pro/Team tier display (no deceptive billing claim) |
| `S29` | সহায়তা, গোপনীয়তা ও অ্যাকাউন্ট মুছুন | Help, Privacy & Delete | `profile` | FAQ, fisheries non-diagnostic note, export & safe Account Deletion confirmation dialog |

---

## 2. Four Approved Personas & Bottom Navigation Configurations

1. **Owner (`আতিকুর রহমান`):** Tabs `হোম` (`S04`), `পুকুর` (`S06A`), `রেকর্ড` (Sheet: Add Farm, Add Pond, Add Expense, Add Harvest), `রিপোর্ট` (`S17`), `প্রোফাইল` (`S26`).
2. **Manager (`করিম উদ্দিন`):** Tabs `হোম` (`S04`), `পুকুর` (`S06A`), `রেকর্ড` (Sheet: Record Feed, Water Test, Mortality, Assign Task), `কাজ` (`S21`), `প্রোফাইল` (`S26`).
3. **Worker (`রাশেদুল ইসলাম`):** Tabs `হোম` (`S04`), `আমার পুকুর` (`S06A` scoped to `['pond-1', 'pond-3']`), `দ্রুত কাজ` (Sheet: Record Feed, Complete Task, Report Fish Issue, Submit Observation), `কাজ` (`S21`), `প্রোফাইল` (`S26`). Financial screens (`S14`–`S17`) render `renderPermissionRestricted`.
4. **Accountant (`সালমা আক্তার`):** Tabs `হোম` (`S04`), `খাতা` (`S14`), `হিসাব` (Sheet: Add Expense, Record Sale, Record Payment, View Outstanding), `রিপোর্ট` (`S17`), `প্রোফাইল` (`S26`).

---

## 3. Six Interactive Flows (`FLOWS`) & Twenty-One Edge States (`EDGE_STATES`)

- **Interactive Flows:** `A` (First-Time User: `S01→S02→S03→S05→S06A→S07→S08`), `B` (Daily Feeding: `S04→S09→S10→S25`), `C` (Water Monitoring: `S06B→S11`), `D` (Expense to Report: `S04→S14→S17`), `E` (Harvest & Payment: `S06B→S15→S16`), `F` (Team Workflow: `S18→S19→S21→S22→S23`).
- **21 Edge States (`E01`–`E21`):** No farms, No ponds, No active cycle, No feeding records, No feed stock, Offline mode, Pending sync (`3`), Sync failed, Conflict, Invalid `<=0` qty, Missing required field, Low feed alert, Unusual DO (`3.9 mg/L`), Worker financial restriction, Empty report period, Empty search (`রুই-৯৯`), Failed image upload, Expired session, Save success, Undo feed (`4.2s`), Account deletion confirmation.
