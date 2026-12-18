# Missing Fields Report (Screen-by-Screen vs PRD §7–§12)

| Screen | PRD § | Missing Fields Identified | Remediation Plan |
|---|---|---|---|
| **S05 Farm** | §3.1 / §7.2 | Farm Type, Farm Status (`ACTIVE`/`ARCHIVED`), GPS Coordinates (optional), Creation Date, Owner/Members summary, Edit existing farm mode | Add all fields to `S05` (with progressive disclosure for optional coords/notes) + support Create & Edit modes |
| **S06A/B Pond** | §3.2 / §7.2 | Add/Edit Pond form (`name`, `areaValue`, `areaUnit` [Decimal/Acre/Hectare/Bigha], `waterDepth` + unit, `pondType`, `cultureSystem`, `location`, `pondPhoto`, `status`, `createdAt`, Archive flow); 6-tab Pond Detail + live unit conversion | Add `S06C` Pond Create/Edit drawer/screen + `domain.js` area converter + 6-tab `S06B` |
| **S07 Cycle** | §3.3 / §7.2 | Expected End Date, Actual End Date, Responsible Manager, Cycle Status (`ACTIVE`/`CLOSED`), Historical Cycles list, Close/Reopen with audit note | Add fields to `S07` + historical cycle table on `S06B` |
| **S08 Stocking** | §3.4 / §7.3 | Weight Unit (`গ্রাম`/`কেজি`), Transfer In/Out separate mode, live save into cycle stocking events | Add weight unit, Transfer toggle, and live save |
| **S09 Feed** | §3.5 / §7.4 | Feed Brand & Category display, "গতকালের মতো দিন" (Repeat Last Feed), negative/insufficient stock warning + override reason | Add repeat-last shortcut, brand/cat subtitle, stock guard |
| **S10 Inventory** | §3.6 / §7.4 | Opening Stock, Feed Type/Pellet Size, Purchase History modal, Stock Adjustment modal with mandatory reason + actor (`InventoryMovement`) | Add Purchase & Adjustment bottom sheets + ledger movements |
| **S11 Water** | §3.7 / §7.5 | Device/Instrument used, Calibration status, Photo attachment, Expert threshold provenance (reviewer/date), live save | Add fields + live save updating pond water summary |
| **S12 Health** | §3.8 / §7.6 | Estimated Weight (optional), Fish Behaviour, Time, Non-prescriptive historic treatment log (with disclaimer), live save | Add fields + live save to `mortalityLogs` |
| **S13 Growth** | §3.9 / §7.7 | Live auto-calculation of Avg Weight & Est. Biomass, Apparent FCR badge (`পর্যাপ্ত তথ্য নেই` if missing), Measurement Method, live save | Add live computation + FCR formula guard + save |
| **S14 Expense** | §3.10 / §7.8 | Payment Date, Currency (`BDT`), Created By, Audit/Void History list (`AuditEvent`), Pond/Cycle allocation selector | Add fields + audit log trail |
| **S15 Harvest** | §3.11 / §7.8 | Harvest Date, Buyer Phone, Payment Method, Reference No., Cycle Close confirmation on Final Harvest, live save | Add fields + live save creating Sale & Harvest records |
| **S16 Payment** | §3.12 / §7.8 | Payment Method (`নগদ`/`ব্যাংক`/`বিকাশ`), Reference Number, Due Date | Add fields + update ledger |
| **S17 Reports** | §3.13 / §8.4 | Farm/Pond/Cycle scope filter, Formula Explanation drawer, Actual/Estimated/Incomplete tags, CSV/PDF export preview | Add live derived calculations + formula provenance |
| **S18–S29** | §3.14–15 | Invitation status (`অপেক্ষমাণ`/`গৃহীত`), Audit actor/reason, Notification read status, Sync queue details & last attempt timestamp | Add missing badges, read-state toggle, sync queue items |
