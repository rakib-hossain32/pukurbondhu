# Requirement Traceability Matrix (PRD → Implementation)

Status Legend: `COMPLETE` | `PARTIALLY IMPLEMENTED` | `MISSING` | `BROKEN` | `BLOCKED BY MISSING DEPENDENCY`

| PRD § | Requirement | Prototype UI | Validation & Logic | Persistence / API | Pre-Fix Status | Target Post-Fix Status |
|---|---|---|---|---|---|---|
| §7.1 | Local Mode & Optional OTP Sign-in (`S01`–`S03`) | `S01`–`S03` present | Phone regex + OTP demo + Local UUID | LocalStorage (Backend OTP N/A) | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) / BLOCKED (Real SMS OTP) |
| §7.2 | Multi-Farm Create/Edit + Type/District/Status (`S05`) | `S05` present | Missing Farm Type, Status, live save | In-memory only | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) |
| §7.2 | Pond List, Search, Dynamic Filters, Archive (`S06A`) | `S06A` present | Hardcoded counts, no filters, blank on `farm-2` | Missing `farm-2` ponds | **BROKEN** | COMPLETE (Prototype) |
| §7.2 | Pond Detail, Multi-Cycle History, Area Units (`S06B`) | `S06B` basic | Missing 6 tabs, unit conversion, cycle history | Static summary | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) |
| §7.2 | Culture Cycle Setup, Close/Reopen + Audit (`S07`) | `S07` 3-step | Missing end date, manager, close/reopen | Did not push to state | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) |
| §7.3 | Stocking Entry + Transfers (`S08`) | `S08` partial | Missing weight unit, live save, transfer in/out | Hardcoded list | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) |
| §7.4 | Quick Feeding + Repeat Last + Stock Check (`S09`) | `S09` working | Missing repeat-last, brand/cat, low-stock guard | Deducted stock | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) |
| §7.4 | Feed Inventory, Purchase, Adjustment Ledger (`S10`) | `S10` read-only | Missing opening stock, purchase & adjust forms | No `InventoryMovement` | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) |
| §7.5 | Water Quality Logs, Units, Method, Device (`S11`) | `S11` static | Missing device, calibration, live save, expert meta | Static array | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) |
| §7.6 | Health, Mortality, Non-Prescriptive Escalation (`S12`) | `S12` static | Missing est. weight, behaviour, live save | Static array | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) |
| §7.7 | Growth Sampling, Biomass Est., FCR (`S13`) | `S13` static | Missing live avg calculation, FCR formula, save | Static array | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) |
| §7.8 | Expense Ledger + Audit-Safe Void/Correction (`S14`) | `S14` working | Missing payment date, void reason audit history | Working in memory | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) |
| §7.8 | Partial/Final Harvest & Sales (`S15`) | `S15` static | Missing harvest date, buyer phone, live save | Static | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) |
| §7.8 | Payments & Receivables Ledger (`S16`) | `S16` working | Missing payment method, reference no., due date | Working in memory | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) |
| §8.4 | Reports: Scope, Formulas, Export Preview (`S17`) | `S17` basic | Missing pond/cycle filter, formula tags, CSV/PDF preview | Partial | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) |
| §5/§8 | Four Distinct Role Homes (`S04`) | 4 role dashboards | Tailored IA, privacy enforced | Working | COMPLETE | COMPLETE (Enhanced) |
| §10.3 | Central Quick Record Navigation Action | Generic `+` box | Generic role sheet | Working | PARTIALLY IMPLEMENTED | COMPLETE |
| §14 | 7 Offline & Sync States (`S25`) | `S25` all 7 states | Interactive conflict resolution | Simulated (No server) | PARTIALLY IMPLEMENTED | COMPLETE (Prototype) / BLOCKED (Server Sync) |
| §11/12 | React Native + Expo + Express + Postgres/Prisma | Docs & tokens only | N/A | Not in workspace | MISSING | BLOCKED BY MISSING DEPENDENCY (Separate App/API Repo Scope) |
