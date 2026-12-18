# Missing Features Report & Domain Gaps

1. **Working Pond Create/Edit, Archive, Dynamic Filter & Search (`S06A/B`):** Previously `S06A` had static filter chips and no pond creation/archive workflow.
2. **Real-Time Area Conversion (`domain.js`):** Missing Decimal ↔ Acre ↔ Hectare ↔ Configurable Bigha converter (`১ একর = ১০০ শতাংশ`, `১ হেক্টর = ২৪৭.১০৫ শতাংশ`, regional Bigha configurable e.g. `৩৩ শতাংশ`).
3. **Pure Aquaculture & Financial Formulas (`domain.js`):**
   - `calcInitialBiomassKg(stockedCount, avgWeightG)`
   - `calcEstimatedSurvivingCount(stocked, transferIn, mortality, liveHarvest, transferOut)`
   - `calcEstimatedStandingBiomassKg(survivingCount, latestMeanWeightG)`
   - `calcApparentFCR(feedKg, biomassGainKg)` (returns `'INSUFFICIENT_DATA'` when inputs missing/invalid)
   - `calcInventoryBalance(opening, purchased, returned, transferIn, consumed, spoiled, transferOut, adjusted)`
   - **Feed Double-Count Prevention:** Operating P&L recognizes `consumedFeedCost` while Cashflow recognizes `feedPurchasesPaid`, keeping unused feed as inventory asset.
4. **Local-First Prototype Persistence (`localStorage`):** Previously edits vanished on refresh; adding `localStorage` state persistence + `Reset Demo Data` makes all prototype flows genuinely testable.
5. **Working Forms & Mutating Actions:** `S05`, `S06`, `S07`, `S08`, `S10` (Purchase & Adjustment), `S11`, `S12`, `S13`, `S15`, `S19` (Invite), `S21` (Assign Task), `S24` (Mark Read) needed live state updates + validation.
6. **Bespoke Central Quick Record Capsule & Role Bottom Sheet:** Redesigning generic `+` button into an original Agritech Quick Record capsule with exact role-specific actions from Phase 8.
7. **Production Backend / Expo Native App (Out-of-Scope Blocker):** Full React Native Expo app (`expo-sqlite`, `expo-router`), Node.js/Express REST API, and PostgreSQL/Prisma DB are not present in this UI design workspace and are documented as deployment blockers for the engineering phase.
