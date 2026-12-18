# Database & API Gap Analysis (Prototype vs Production PRD §11–§14)

## 1. Current State
- **Prototype Data Layer (`prototype/js/data.js`):** Client-side JSON state (`createInitialState()`) with `localStorage` persistence upgrade.
- **Production Stack Specified in PRD:**
  - Mobile: React Native + Expo + `expo-sqlite` + Outbox Queue (`SyncOperation`)
  - Backend: Node.js + Express + TypeScript Modular Monolith (`/api/v1/*`)
  - Database: PostgreSQL + Prisma ORM (`schema.prisma`, `NUMERIC(14,2)` money, `UUID` PKs, UTC timestamps, `clientMutationId` unique idempotency)

## 2. Entity & Field Parity Summary
| PRD §12 Entity | Prototype Coverage | Missing Production DB/API Requirements |
|---|---|---|
| `User` / `Farm` / `FarmMember` / `MemberPondScope` | Modeled in JS state (`team`, `farms`) | Server RBAC middleware, PostgreSQL tenant row isolation, JWT/OTP auth |
| `Pond` / `CultureCycle` | Modeled in `ponds`, adding `cycles` history array | Foreign keys, archive soft-delete (`status = ARCHIVED`), overlap constraints |
| `StockingEvent` / `StockTransfer` | Adding full `stockingEvents` array | Server transactional validation |
| `FeedProduct` / `FeedPurchase` / `FeedLog` / `InventoryMovement` | Adding `inventoryMovements` append-only ledger | Atomic Prisma `$transaction` across feed log + stock movement + audit |
| `WaterQualityLog` / `MortalityLog` / `GrowthSample` | Modeled in state arrays | Photo signed S3 URL upload & calibration metadata storage |
| `Expense` / `Harvest` / `Sale` / `Payment` / `AuditEvent` | Modeled with `voided`, `auditEvents`, `payments` | Immutable DB triggers/ledger + server-side `NUMERIC(14,2)` arithmetic |
| `SyncOperation` | Simulated 7-state UI (`S25`) | Real `/sync/push` + `/sync/pull?cursor=` & `expo-sqlite` outbox worker |

## 3. Honesty Guarantee
This prototype explicitly labels all local saves as `লোকালি সংরক্ষিত` / `সিঙ্কের অপেক্ষায়` and **never** fabricates server confirmation or real cloud database persistence.
