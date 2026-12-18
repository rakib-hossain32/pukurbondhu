# PukurBondhu — Offline-First Data Flow & State Architecture

PukurBondhu enforces a **Local-SQLite-First Single-Source-of-Truth** architecture: the UI reads from local relational SQLite via TanStack Query and writes transactionally into SQLite + an Outbox Queue, guaranteeing `0ms` offline UX without race conditions or duplicated state.

---

## 1. Layered State Ownership Boundaries

| State Tier | Engine | Exact Contents Allowed | Strictly Forbidden Here |
|---|---|---|---|
| **Tier 1: Persistent Domain Data** | `expo-sqlite` (WAL mode) | `farms`, `ponds`, `culture_cycles`, `stocking_events`, `stock_transfers`, `feed_products`, `feed_purchases`, `feed_logs`, `inventory_movements`, `water_quality_logs`, `mortality_logs`, `growth_samples`, `expenses`, `harvests`, `sales`, `payments`, `tasks`, `approvals`, `team_members`, `audit_events`, `sync_outbox` | Ephemeral UI flags (modal open, hover, active tab text) |
| **Tier 2: Reactive Read Cache** | **TanStack Query** (`queryClient`) | Query keys scoped to SQLite reads (`['ponds', farmId, persona]`, `['finance', farmId]`, `['inventory', farmId]`) & server `/sync/pull` triggers | Holding unpersisted local mutations outside SQLite |
| **Tier 3: Client UI / Session Context** | **Zustand** (`useAppStore`) | `selectedFarmId`, `selectedPondId`, `selectedCycleId`, `persona`, `lang` (`bn`/`en`), `areaUnitPref`, `bighaDecimal`, `pondFilter`, `pondSearchQuery`, `syncUiState`, active toast/Undo timer | **Never** store entity lists (`ponds[]`, `expenses[]`) inside Zustand |
| **Tier 4: Form Interaction State** | **React Hook Form + Zod** | Input field values, progressive disclosure open/close, dirty flags, localized field errors | Direct SQL calls inside field components |

---

## 2. End-to-End Write Lifecycle (Example: Quick Feeding Entry `S09`)

```
[1. User Form Input] (React Hook Form + Zod schema: quantityKg > 0, locked Farm/Pond/Cycle)
        │
        ▼
[2. Atomic SQLite Transaction] (mobile/src/core/database/repositories/feed-repo.ts)
   db.withTransactionAsync(async () => {
     ① INSERT INTO feed_logs (id: uuid, client_mutation_id, cycle_id, qty_kg, cost, sync_status='PENDING')
     ② INSERT INTO inventory_movements (id: uuid, feed_id, type='CONSUMPTION', qty_kg: -qty, ...)
     ③ UPDATE feed_products SET remaining_kg = remaining_kg - qty WHERE id = feed_id
     ④ INSERT INTO audit_events (...)
     ⑤ INSERT INTO sync_outbox (id, client_mutation_id, op_type='FEED_LOG_CREATE', payload_json, status='PENDING')
   })
        │
        ▼
[3. Instant Reactive UI Update]
   queryClient.invalidateQueries(['ponds', farmId])
   queryClient.invalidateQueries(['inventory', farmId])
   queryClient.invalidateQueries(['dashboard', farmId, persona])
   -> Snackbar displays "২০ কেজি খাদ্য লোকালি সংরক্ষিত" + Undo (4.2s)
   -> Sync badge switches honestly to "সিঙ্কের অপেক্ষায়" (NOT Synced)
        │
        ▼
[4. Background Sync Engine] (when network online & cloud account linked)
   -> POST /api/v1/sync/push with Idempotency-Key: <clientMutationId>
   -> Backend Prisma $transaction commits cleanly & returns canonical server record + cursor
   -> SQLite marks feed_logs.sync_status = 'SYNCED' & deletes/archives sync_outbox item
```

---

## 3. Role-Scoped Read Isolation & Domain Purity

- **Mandatory Query Scoping:** Repository methods for Worker (`persona === 'worker'`) enforce Pond scope inside SQL queries (`INNER JOIN member_pond_scope`) AND exclude all tables (`expenses`, `sales`, `payments`, `harvests`) gated by `canSeeFinance`.
- **Financial & Aquaculture Math (`src/domain/`):**
  - `feed_products.purchased_kg` buys update inventory valuation and `cashflowPaid`, while `feed_logs.cost` drives `Operating P&L` (`calcFinancialSummary`), strictly preserving the anti-double-counting rule from PRD §9.4.
  - Standing biomass & FCR always compute from `StockingEvent` + `StockTransfer` + `MortalityLog` + `GrowthSample` + `Harvest`, returning `{ status: 'INSUFFICIENT_DATA' }` instead of guesses whenever denominator inputs are absent.
  - Area conversion reads `bighaDecimal` from user preference (`default = 33`) so regional units are transparent.
