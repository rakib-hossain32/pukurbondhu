# PUKURBONDHU — NATIVE DOMAIN MODEL REPORT

**Scope:** Verified TypeScript domain interfaces, Zod runtime validation schemas, pure calculation engine, and role isolation rules inside `mobile/src/types/domain.ts` and `mobile/src/domain/`.  
**Sources of Truth:** `prototype/js/domain.js`, `prototype/js/data.js`, `docs/product-audit/DATABASE_AND_API_GAP_ANALYSIS.md`, `docs/product-audit/MISSING_FIELDS_REPORT.md`, `docs/product-audit/ROLE_PERMISSION_MATRIX.md`.

---

## 1. Documented Entities Implemented (`mobile/src/types/domain.ts`)

All 23 documented entities plus outbox/metadata structures are strictly typed with explicit enums (`UserRole`, `AreaUnit`, `WeightUnit`, `SyncRecordStatus`, `SyncState`, `EntityStatus`, `CultureCycleStatus`, `InventoryMovementType`, `PaymentStatus`, `PaymentMethod`, `HarvestType`, `FeedingSession`, `SyncOperationType`, `SyncOutboxStatus`):

| Entity | Key Relationships & Verified Fields Preserved | Validation Schema (`mobile/src/domain/schemas.ts`) |
|---|---|---|
| `User` | `id`, `phone`, `displayNameBn`, `locale`, `activeRole`, `isLocalOnly` | `UserRoleSchema`, `LocaleSchema` |
| `Farm` | `ownerUserId`, `nameBn`/`nameEn`, `districtBn`, `upazilaBn`, `addressBn`, `coordinates`, `farmTypeBn`, `status`, `version`, `syncStatus` | `FarmCreateSchema` |
| `FarmMember` | `farmId`, `role`, `inviteStatus` (`ACCEPTED`/`PENDING`/`REVOKED`), `assignedPondIds[]` | `UserRoleSchema` |
| `Species` | `code`, `nameBn`, `nameEn`, `scientificName`, `category` | Referenced across `CultureCycle` & `StockingEvent` |
| `Pond` | `farmId`, `areaValue`, `areaUnit`, `areaDecimal`, `waterDepthFt`, `pondTypeBn`, `cultureSystemBn`, `locationBn`, `status`, `version` | `PondCreateSchema` |
| `CultureCycle` | `pondId`, `cultureMethodBn`, `speciesIds[]`, `responsibleMemberId`, `startDate`, `expectedEndDate`, `actualEndDate`, `status` (`ACTIVE`/`CLOSED`) | `CultureCycleCreateSchema` |
| `StockingEvent` | `farmId`, `pondId`, `cycleId`, `hatcheryBn`, `fingerlingCount`, `avgInitialWeight`, `weightUnit` (`g`/`kg`), `avgInitialWeightG`, `initialBiomassKg`, `unitPrice`, `totalCost` | `StockingEventCreateSchema` |
| `FishTransfer` | `fromPondId`, `toPondId`, `fromCycleId`, `toCycleId`, `fishCount`, `estimatedWeightKg`, `actorNameBn` | Validated in `recordFishTransfer` (`fishCount > 0`) |
| `FeedProduct` | `farmId`, `brandBn`, `feedTypeBn`, `categoryBn`, `openingKg`, `purchasedKg`, `consumedKg`, `adjustedKg`, `remainingKg`, `minAlertKg`, `pricePerKg` | Updated atomically via feeding, purchase & adjustments |
| `FeedPurchase` | `feedProductId`, `supplierBn`, `quantityKg`, `unitCost`, `totalCost`, `paymentStatus`, `receiptUri` | `FeedPurchaseCreateSchema` |
| `FeedLog` | `pondId`, `cycleId`, `feedProductId`, snapshots (`feedNameSnapshotBn`, `feedBrandSnapshotBn`, `feedCategorySnapshotBn`), `feedingSession`, `costSnapshot`, `overrideReasonBn` | `FeedLogCreateSchema` |
| `InventoryMovement` | Append-only movement ledger (`OPENING`, `PURCHASE`, `RETURN`, `TRANSFER_IN`, `CONSUMPTION`, `SPOILAGE`, `TRANSFER_OUT`, `ADJUSTMENT`) | Enforced by `feeding-repository.ts` |
| `WaterQualityLog` | `ph`, `dissolvedOxygenMgL`, `tempCelsius`, `ammoniaMgL`, `alkalinityMgL`, `transparencyCm`, `methodBn`, `deviceBn`, `calibrated`, `flagStatus`, `photoUri` | `WaterQualityCreateSchema` |
| `MortalityLog` | `mortalityCount`, `estimatedWeightKg`, `symptomsBn`, `fishBehaviourBn`, `actionTakenBn`, `consultedOfficer`, `nonDiagnosticDisclaimerAccepted` | `MortalityCreateSchema` |
| `GrowthSample` | `sampleCount`, `totalSampleWeightKg`, `avgWeightG`, `prevAvgWeightG`, `measurementMethodBn`, `estimatedBiomassKg` | `GrowthSampleCreateSchema` |
| `Expense` | `pondId`, `cycleId`, `currency: 'BDT'`, `paymentDate`, `isInventoryPurchase`, `voided`, `voidedAt`, `voidedByBn`, `voidReasonBn` | `ExpenseCreateSchema` |
| `Harvest` | `harvestType` (`PARTIAL`/`FINAL`), `fishCount`, `totalWeightKg`, `avgWeightG`, `pricePerKg`, `grossTotal`, `closedCycle` | `HarvestSaleCreateSchema` |
| `Sale` | `harvestId`, `buyerNameBn`, `buyerPhone`, `grossAmount`, `deductions`, `netTotal`, `receivedAmount`, `dueAmount`, `dueDate`, `voided` | `HarvestSaleCreateSchema` |
| `Payment` | `saleId`, `amount`, `currency: 'BDT'`, `method` (`cash`/`bkash`/`nagad`/`bank`/`other`), `referenceNo`, `voided` | `PaymentRecordSchema` |
| `Notification` | `targetRole`, `tone`, `titleBn`, `bodyBn`, `deepLinkScreen`, `read` | Persisted & read-tracked locally |
| `Task` | `pondId`, `titleBn`, `assigneeMemberId`, `dueLabelBn`, `dueDate`, `completed`, `completedAt` | `tasks` repository |
| `Approval` | `titleBn`, `requesterMemberId`, `amount`, `status` (`pending`/`approved`/`rejected`), `decisionReasonBn` | `approvals` repository |
| `AuditEvent` | Immutable audit trail (`entityType`, `entityId`, `actionBn`, `actorId`, `actorNameBn`, `reasonBn`, `previousJson`, `nextJson`, `createdAt`) | Written inside transactions |

---

## 2. Calculation Engine (`mobile/src/domain/`)

- **Land Conversions (`area.ts`):** `AREA_TO_DECIMAL` (`decimal: 1`, `acre: 100`, `hectare: 247.105`, configurable `bigha` default `33`), `convertArea(value, fromUnit, toUnit, bighaDecimal)`.
- **Aquaculture Formulas (`aquaculture.ts`):**
  - `normalizeWeightToGrams` & `calcInitialBiomassKg`
  - `calcEstimatedSurvivingCount`: $\text{stocked} + \text{transferIn} - \text{mortality} - \text{liveHarvest} - \text{transferOut}$, clamped at $\ge 0$.
  - `calcSurvivalRatePercent`: returns `status: 'INSUFFICIENT_DATA'` with `value: null` when total entry count $\le 0$; otherwise `isEstimated: true`.
  - `calcEstimatedStandingBiomassDetailed`: requires non-zero surviving count AND positive mean weight (`GrowthSample`), returning `'INSUFFICIENT_DATA'` rather than fabricating biomass.
  - `calcAdjustedBiomassGainKg`: $\text{liveHarvestKg} + \text{closingStandingKg} + \text{mortalityKg} + \text{transferOutKg} - \text{initialStockedKg} - \text{transferInKg}$.
  - `calcApparentFCR`: returns `'INSUFFICIENT_DATA'` unless both `feedConsumedKg > 0` and `biomassGainKg > 0`; marks `isEstimated: true`.
  - `computeCycleProductionSummary`: aggregates partial harvests cleanly without closing the active cycle prematurely and suppresses FCR/standing biomass when closing sample data is missing.
- **Inventory & Finance (`inventory.ts`, `finance.ts`):**
  - `calcInventoryBalance` & `calcInventoryFromMovements`: exact reconciliation across `OPENING`, `PURCHASE`, `RETURN`, `TRANSFER_IN`, `CONSUMPTION`, `SPOILAGE`, `TRANSFER_OUT`, and signed `ADJUSTMENT`.
  - `calcFinancialSummary`: excludes `voided` expenses and `isInventoryPurchase` feed stock purchases from `totalOperatingExpenses`, summing `feedLogs.costSnapshot` instead (`feedConsumedCost`) to eliminate feed double-counting while retaining cash paid (`totalCashExpensesPaid`). Strictly separates `totalRevenue`, `cashReceived`, `totalReceivable`, and `estimatedOperatingProfit` (`isEstimated: true`).
- **Role Privacy Guards (`ponds.ts`):**
  - `assertRoleCanAccessDomain` raises `RolePermissionError` whenever a Worker queries finance (`expenses`, `sales`, `payments`, financial summaries) or attempts restricted operations (`farm_create`, `team_manage`), complemented by SQL `member_pond_scope` joins in `pond-repository.ts`.
