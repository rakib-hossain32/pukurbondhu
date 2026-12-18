# PUKURBONDHU — LOCAL SQLITE SCHEMA & PERSISTENCE SPECIFICATION

**Engine:** `expo-sqlite` (`SQLiteDatabase` in app) & `node:sqlite` (`DatabaseSync` adapter in test harness) via unified `SqlExecutor` contract (`mobile/src/database/types.ts`).  
**Current Schema Version:** `PRAGMA user_version = 3` (`mobile/src/database/migrations.ts`)  
**Journal & Safety Modes:** `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;`

---

## 1. Migrations & Non-Destructive Upgrades (`mobile/src/database/migrations.ts`)

1. All DDL migrations execute atomically inside `db.withTransactionAsync(...)` and gate future downgrades cleanly (`if (currentVersion > CURRENT_SCHEMA_VERSION) throw`).
2. Upgrades from v1/v2 foundation schemas preserve existing farmer records untouched by checking `PRAGMA table_info(...)` and executing additive `ALTER TABLE ... ADD COLUMN` statements (`ensureColumn`), followed by `CREATE INDEX IF NOT EXISTS`.
3. Every quantity and financial field enforces database-level `CHECK` constraints (`area_value > 0`, `quantity_kg > 0`, `amount > 0`, status enums, foreign keys).

---

## 2. Tables (`26` Total)

1. `users` — Local/cloud identity profile & active role/locale.
2. `farms` — Farm records (`owner_user_id`, district/upazila/address/coordinates, `status`, `version`, `sync_status`).
3. `farm_members` — Team members & invite state (`ACCEPTED`/`PENDING`/`REVOKED`).
4. `member_pond_scope` — Composite PK `(member_id, pond_id)` strictly confining Worker queries.
5. `species` — Reference freshwater commercial species (`PANGAS`, `RUI`, `CATLA`, `TILAPIA`, `PABDA`).
6. `ponds` — Ponds linked to `farms(id)` with area (`decimal`/`acre`/`hectare`/`bigha` + normalized `area_decimal`), depth, type, culture system, `status`.
7. `culture_cycles` — Multi-cycle pond history (`ACTIVE`/`CLOSED`), species JSON list, expected/actual end dates.
8. `stocking_events` — Multiple stocking batches per cycle with normalized `avg_initial_weight_g` & `initial_biomass_kg`.
9. `fish_transfers` — Cross-pond/cycle stock transfers with count and estimated weight.
10. `feed_products` — Live stock balance ledger summary (`opening_kg`, `purchased_kg`, `consumed_kg`, `adjusted_kg`, `remaining_kg`, `min_alert_kg`, `version`).
11. `feed_purchases` — Supplier feed bag/kg receipts.
12. `feed_logs` — Daily feeding events with feed product name/brand/category & unit cost snapshots.
13. `inventory_movements` — Append-only movement log (`OPENING`, `PURCHASE`, `RETURN`, `TRANSFER_IN`, `CONSUMPTION`, `SPOILAGE`, `TRANSFER_OUT`, `ADJUSTMENT`).
14. `water_quality_logs` — pH, DO (`mg/L`), temp, ammonia, alkalinity, transparency, device, calibration flag, and `flag_status`.
15. `mortality_logs` — Mortality counts, estimated weight, symptoms, fish behaviour, non-diagnostic disclaimer flag.
16. `growth_samples` — Sample count, total sample kg, calculated `avg_weight_g`, prior sample avg, `estimated_biomass_kg`.
17. `expenses` — Currency `BDT`, `is_inventory_purchase`, immutable `voided` flags (`voided_at`, `voided_by_bn`, `void_reason_bn`), `version`.
18. `harvests` — `PARTIAL` / `FINAL` harvest counts, total kg, `closed_cycle`.
19. `sales` — Linked harvest/buyer details, `gross_amount`, `deductions`, `net_total`, `received_amount`, `due_amount`, `version`.
20. `payments` — Installment payments against `sales(id)` (`cash`, `bkash`, `nagad`, `bank`, `other`).
21. `notifications` — Role-filtered alerts & unread status.
22. `tasks` — Farm/pond tasks with assignee & completion timestamps.
23. `approvals` — Manager/worker requests & owner resolution records.
24. `audit_events` — Immutable change history (`action_bn`, `actor_id`, `reason_bn`, `previous_json`, `next_json`).
25. `sync_outbox` — Idempotent local mutation queue (`client_mutation_id UNIQUE`, `depends_on_id`, `base_version`, retry schedule, conflict snapshot).
26. `sync_meta` — Single-row (`id = 1`) sync checkpoint state (`device_id`, `last_synced_at`, `last_pull_cursor`, `has_cloud_session`).

---

## 3. Relational Indexes (`19` Indexes)

Created via `CREATE INDEX IF NOT EXISTS`:
`idx_ponds_farm_status`, `idx_members_farm`, `idx_scope_member`, `idx_cycles_pond_status`, `idx_stocking_cycle`, `idx_transfers_farm`, `idx_feed_products_farm`, `idx_feed_logs_cycle_date`, `idx_movements_feed_date`, `idx_water_pond_date`, `idx_mortality_cycle`, `idx_growth_cycle_date`, `idx_expenses_farm_voided`, `idx_harvests_cycle`, `idx_sales_farm_voided`, `idx_payments_sale`, `idx_tasks_farm_done`, `idx_audit_entity`, `idx_outbox_status_retry`.

---

## 4. Transactional Integrity & Backup Support (`mobile/src/database/backup.ts`)

- **Atomic Operations:** Multi-table writes (`recordQuickFeeding`, `recordFeedPurchase`, `adjustFeedInventory`, `recordHarvestAndSale`, `recordSalePayment`, `voidExpense`, `resolveSyncConflict`) run inside `withTransactionAsync`. Any validation error or stock guard failure (`InsufficientStockError`) rolls back all SQL statements cleanly.
- **Offline Backup & Restore:** `exportLocalDatabaseBackup(db)` serializes all 26 tables in topological order (`BACKUP_TABLE_ORDER`) with `pukurbondhu-local-backup-v1` header & row counts; `restoreLocalDatabaseBackup(db, snapshot)` validates format/version before clearing and restoring transactionally.
