import type { SqlExecutor } from './types';

export const CURRENT_SCHEMA_VERSION = 9;

async function ensureColumn(
  db: SqlExecutor,
  table: string,
  column: string,
  alterSql: string
): Promise<void> {
  const cols = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(${table})`
  );
  if (!cols.some((c) => c.name === column)) {
    await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${alterSql};`);
  }
}

export async function runSchemaMigrations(
  db: SqlExecutor,
  options: { enableDemoSeed?: boolean } = {}
): Promise<number> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = row?.user_version ?? 0;

  if (currentVersion > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported local DB schema version: ${currentVersion} (max ${CURRENT_SCHEMA_VERSION})`
    );
  }

  if (currentVersion === CURRENT_SCHEMA_VERSION) {
    return currentVersion;
  }

  await db.withTransactionAsync(async () => {
    // Base & upgraded full relational schema (all 23 documented domain entities + scope + sync)
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY NOT NULL,
        phone TEXT,
        display_name_bn TEXT NOT NULL,
        display_name_en TEXT NOT NULL DEFAULT '',
        locale TEXT NOT NULL DEFAULT 'bn',
        active_role TEXT NOT NULL DEFAULT 'owner',
        is_local_only INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS farms (
        id TEXT PRIMARY KEY NOT NULL,
        owner_user_id TEXT NOT NULL DEFAULT 'user-local',
        name_bn TEXT NOT NULL,
        name_en TEXT NOT NULL DEFAULT '',
        district_bn TEXT NOT NULL,
        upazila_bn TEXT NOT NULL,
        address_bn TEXT NOT NULL DEFAULT '',
        coordinates TEXT,
        farm_type_bn TEXT NOT NULL DEFAULT 'বাণিজ্যিক মৎস্য খামার',
        image_uri TEXT,
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
        version INTEGER NOT NULL DEFAULT 1,
        sync_status TEXT NOT NULL DEFAULT 'LOCAL_ONLY',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS farm_members (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        user_id TEXT,
        name_bn TEXT NOT NULL,
        phone TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'worker', 'accountant')),
        invite_status TEXT NOT NULL DEFAULT 'ACCEPTED' CHECK (invite_status IN ('ACCEPTED', 'PENDING', 'REVOKED')),
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS member_pond_scope (
        member_id TEXT NOT NULL REFERENCES farm_members(id),
        pond_id TEXT NOT NULL REFERENCES ponds(id),
        PRIMARY KEY (member_id, pond_id)
      );

      CREATE TABLE IF NOT EXISTS species (
        id TEXT PRIMARY KEY NOT NULL,
        code TEXT NOT NULL UNIQUE,
        name_bn TEXT NOT NULL,
        name_en TEXT NOT NULL,
        scientific_name TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'other',
        status TEXT NOT NULL DEFAULT 'ACTIVE'
      );

      CREATE TABLE IF NOT EXISTS ponds (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        name_bn TEXT NOT NULL,
        name_en TEXT NOT NULL DEFAULT '',
        area_value REAL NOT NULL CHECK (area_value > 0),
        area_unit TEXT NOT NULL DEFAULT 'decimal' CHECK (area_unit IN ('decimal', 'acre', 'hectare', 'bigha')),
        area_decimal REAL NOT NULL CHECK (area_decimal > 0),
        water_depth_ft REAL,
        pond_type_bn TEXT NOT NULL DEFAULT 'মাটির পুকুর (স্থায়ী)',
        culture_system_bn TEXT NOT NULL DEFAULT 'মিশ্র চাষ',
        location_bn TEXT NOT NULL DEFAULT '',
        image_uri TEXT,
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
        version INTEGER NOT NULL DEFAULT 1,
        sync_status TEXT NOT NULL DEFAULT 'LOCAL_ONLY',
        created_at TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS culture_cycles (
        id TEXT PRIMARY KEY NOT NULL,
        pond_id TEXT NOT NULL REFERENCES ponds(id),
        name_bn TEXT NOT NULL,
        culture_method_bn TEXT NOT NULL DEFAULT 'মিশ্র চাষ',
        species_ids_json TEXT NOT NULL DEFAULT '[]',
        species_bn TEXT NOT NULL DEFAULT '',
        species_en TEXT NOT NULL DEFAULT '',
        responsible_member_id TEXT,
        responsible_manager_bn TEXT NOT NULL DEFAULT '',
        start_date TEXT NOT NULL,
        expected_end_date TEXT,
        actual_end_date TEXT,
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CLOSED')),
        notes_bn TEXT NOT NULL DEFAULT '',
        version INTEGER NOT NULL DEFAULT 1,
        sync_status TEXT NOT NULL DEFAULT 'LOCAL_ONLY',
        created_at TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS stocking_events (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        pond_id TEXT NOT NULL REFERENCES ponds(id),
        cycle_id TEXT NOT NULL REFERENCES culture_cycles(id),
        species_id TEXT,
        species_bn TEXT NOT NULL,
        hatchery_bn TEXT NOT NULL,
        stocking_date TEXT NOT NULL,
        fingerling_count INTEGER NOT NULL CHECK (fingerling_count > 0),
        avg_initial_weight REAL NOT NULL CHECK (avg_initial_weight > 0),
        weight_unit TEXT NOT NULL DEFAULT 'g' CHECK (weight_unit IN ('g', 'kg')),
        avg_initial_weight_g REAL NOT NULL CHECK (avg_initial_weight_g > 0),
        initial_biomass_kg REAL NOT NULL CHECK (initial_biomass_kg >= 0),
        unit_price REAL NOT NULL DEFAULT 0,
        total_cost REAL NOT NULL DEFAULT 0,
        receipt_uri TEXT,
        notes_bn TEXT NOT NULL DEFAULT '',
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS fish_transfers (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        from_pond_id TEXT NOT NULL REFERENCES ponds(id),
        to_pond_id TEXT NOT NULL REFERENCES ponds(id),
        from_cycle_id TEXT NOT NULL REFERENCES culture_cycles(id),
        to_cycle_id TEXT NOT NULL REFERENCES culture_cycles(id),
        species_bn TEXT NOT NULL,
        transfer_date TEXT NOT NULL,
        fish_count INTEGER NOT NULL CHECK (fish_count > 0),
        estimated_weight_kg REAL NOT NULL CHECK (estimated_weight_kg >= 0),
        actor_name_bn TEXT NOT NULL,
        notes_bn TEXT NOT NULL DEFAULT '',
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS feed_products (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        name_bn TEXT NOT NULL,
        brand_bn TEXT NOT NULL DEFAULT '',
        feed_type_bn TEXT NOT NULL DEFAULT 'ফ্লোটিং',
        category_bn TEXT NOT NULL DEFAULT 'গ্রোয়ার',
        unit TEXT NOT NULL DEFAULT 'kg',
        opening_kg REAL NOT NULL DEFAULT 0,
        purchased_kg REAL NOT NULL DEFAULT 0,
        consumed_kg REAL NOT NULL DEFAULT 0,
        adjusted_kg REAL NOT NULL DEFAULT 0,
        remaining_kg REAL NOT NULL DEFAULT 0,
        min_alert_kg REAL NOT NULL DEFAULT 100,
        price_per_kg REAL NOT NULL DEFAULT 0,
        supplier_bn TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
        version INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS feed_purchases (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        feed_product_id TEXT NOT NULL REFERENCES feed_products(id),
        supplier_bn TEXT NOT NULL,
        purchase_date TEXT NOT NULL,
        quantity_kg REAL NOT NULL CHECK (quantity_kg > 0),
        unit_cost REAL NOT NULL CHECK (unit_cost > 0),
        total_cost REAL NOT NULL CHECK (total_cost > 0),
        payment_status TEXT NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'partial', 'due')),
        receipt_uri TEXT,
        notes_bn TEXT NOT NULL DEFAULT '',
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS feed_logs (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        pond_id TEXT NOT NULL REFERENCES ponds(id),
        cycle_id TEXT NOT NULL REFERENCES culture_cycles(id),
        feed_product_id TEXT NOT NULL REFERENCES feed_products(id),
        feed_name_snapshot_bn TEXT NOT NULL,
        feed_brand_snapshot_bn TEXT NOT NULL DEFAULT '',
        feed_category_snapshot_bn TEXT NOT NULL DEFAULT '',
        feed_date TEXT NOT NULL,
        feed_time TEXT NOT NULL DEFAULT '07:30',
        feeding_session TEXT NOT NULL DEFAULT 'morning' CHECK (feeding_session IN ('morning', 'noon', 'afternoon', 'evening')),
        quantity_kg REAL NOT NULL CHECK (quantity_kg > 0),
        cost_snapshot REAL NOT NULL DEFAULT 0,
        recorded_by_id TEXT NOT NULL,
        recorded_by_bn TEXT NOT NULL,
        override_reason_bn TEXT,
        notes_bn TEXT NOT NULL DEFAULT '',
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inventory_movements (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        feed_product_id TEXT NOT NULL REFERENCES feed_products(id),
        movement_type TEXT NOT NULL CHECK (movement_type IN ('OPENING', 'PURCHASE', 'RETURN', 'TRANSFER_IN', 'CONSUMPTION', 'SPOILAGE', 'TRANSFER_OUT', 'ADJUSTMENT')),
        quantity_delta_kg REAL NOT NULL,
        unit_cost REAL NOT NULL DEFAULT 0,
        reference_id TEXT,
        actor_name_bn TEXT NOT NULL,
        movement_date TEXT NOT NULL,
        reason_bn TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS water_quality_logs (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        pond_id TEXT NOT NULL REFERENCES ponds(id),
        cycle_id TEXT,
        measured_at TEXT NOT NULL,
        ph REAL,
        dissolved_oxygen_mg_l REAL,
        temp_celsius REAL,
        ammonia_mg_l REAL,
        alkalinity_mg_l REAL,
        transparency_cm REAL,
        method_bn TEXT NOT NULL DEFAULT 'ডিজিটাল মিটার',
        device_bn TEXT NOT NULL DEFAULT 'ডিজিটাল মিটার',
        calibrated INTEGER NOT NULL DEFAULT 1,
        flag_status TEXT NOT NULL DEFAULT 'normal' CHECK (flag_status IN ('normal', 'warning', 'critical')),
        photo_uri TEXT,
        notes_bn TEXT NOT NULL DEFAULT '',
        recorded_by_bn TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS mortality_logs (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        pond_id TEXT NOT NULL REFERENCES ponds(id),
        cycle_id TEXT NOT NULL REFERENCES culture_cycles(id),
        recorded_date TEXT NOT NULL,
        recorded_time TEXT NOT NULL DEFAULT '09:00',
        species_bn TEXT NOT NULL,
        mortality_count INTEGER NOT NULL CHECK (mortality_count > 0),
        estimated_weight_kg REAL,
        symptoms_bn TEXT NOT NULL DEFAULT '',
        fish_behaviour_bn TEXT NOT NULL DEFAULT '',
        action_taken_bn TEXT NOT NULL DEFAULT '',
        consulted_officer INTEGER NOT NULL DEFAULT 0,
        non_diagnostic_disclaimer_accepted INTEGER NOT NULL DEFAULT 1,
        photo_uri TEXT,
        recorded_by_bn TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS growth_samples (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        pond_id TEXT NOT NULL REFERENCES ponds(id),
        cycle_id TEXT NOT NULL REFERENCES culture_cycles(id),
        sample_date TEXT NOT NULL,
        sample_count INTEGER NOT NULL CHECK (sample_count > 0),
        total_sample_weight_kg REAL NOT NULL CHECK (total_sample_weight_kg > 0),
        avg_weight_g REAL NOT NULL CHECK (avg_weight_g > 0),
        prev_avg_weight_g REAL,
        measurement_method_bn TEXT NOT NULL DEFAULT 'ঝাঁকি জাল নমুনা',
        estimated_biomass_kg REAL,
        notes_bn TEXT NOT NULL DEFAULT '',
        recorded_by_bn TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS expenses (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        pond_id TEXT,
        cycle_id TEXT,
        category_bn TEXT NOT NULL,
        amount REAL NOT NULL CHECK (amount > 0),
        currency TEXT NOT NULL DEFAULT 'BDT',
        expense_date TEXT NOT NULL,
        payment_date TEXT,
        supplier_bn TEXT NOT NULL DEFAULT '',
        payment_status TEXT NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'partial', 'due')),
        is_inventory_purchase INTEGER NOT NULL DEFAULT 0,
        receipt_uri TEXT,
        notes_bn TEXT NOT NULL DEFAULT '',
        created_by_id TEXT NOT NULL,
        created_by_bn TEXT NOT NULL,
        voided INTEGER NOT NULL DEFAULT 0,
        voided_at TEXT,
        voided_by_bn TEXT,
        void_reason_bn TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS harvests (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        pond_id TEXT NOT NULL REFERENCES ponds(id),
        cycle_id TEXT NOT NULL REFERENCES culture_cycles(id),
        harvest_type TEXT NOT NULL CHECK (harvest_type IN ('PARTIAL', 'FINAL')),
        harvest_date TEXT NOT NULL,
        species_bn TEXT NOT NULL,
        fish_count INTEGER NOT NULL CHECK (fish_count > 0),
        total_weight_kg REAL NOT NULL CHECK (total_weight_kg > 0),
        avg_weight_g REAL NOT NULL CHECK (avg_weight_g > 0),
        price_per_kg REAL NOT NULL CHECK (price_per_kg >= 0),
        gross_total REAL NOT NULL CHECK (gross_total >= 0),
        notes_bn TEXT NOT NULL DEFAULT '',
        closed_cycle INTEGER NOT NULL DEFAULT 0,
        recorded_by_bn TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sales (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        pond_id TEXT,
        cycle_id TEXT,
        harvest_id TEXT,
        buyer_name_bn TEXT NOT NULL,
        buyer_phone TEXT NOT NULL DEFAULT '',
        species_bn TEXT NOT NULL DEFAULT '',
        fish_count INTEGER NOT NULL DEFAULT 0,
        weight_kg REAL NOT NULL DEFAULT 0,
        price_per_kg REAL NOT NULL DEFAULT 0,
        gross_amount REAL NOT NULL CHECK (gross_amount >= 0),
        deductions REAL NOT NULL DEFAULT 0,
        net_total REAL NOT NULL CHECK (net_total >= 0),
        received_amount REAL NOT NULL DEFAULT 0,
        due_amount REAL NOT NULL DEFAULT 0,
        sale_date TEXT NOT NULL,
        due_date TEXT,
        notes_bn TEXT NOT NULL DEFAULT '',
        voided INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 1,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        sale_id TEXT NOT NULL REFERENCES sales(id),
        amount REAL NOT NULL CHECK (amount > 0),
        currency TEXT NOT NULL DEFAULT 'BDT',
        payment_date TEXT NOT NULL,
        method TEXT NOT NULL DEFAULT 'cash' CHECK (method IN ('cash', 'bkash', 'nagad', 'bank', 'other')),
        reference_no TEXT NOT NULL DEFAULT '',
        notes_bn TEXT NOT NULL DEFAULT '',
        recorded_by_bn TEXT NOT NULL,
        voided INTEGER NOT NULL DEFAULT 0,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        target_role TEXT NOT NULL DEFAULT 'all',
        tone TEXT NOT NULL DEFAULT 'info',
        title_bn TEXT NOT NULL,
        body_bn TEXT NOT NULL,
        deep_link_screen TEXT,
        read INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        pond_id TEXT,
        pond_name_bn TEXT NOT NULL DEFAULT '',
        title_bn TEXT NOT NULL,
        assignee_member_id TEXT,
        assignee_name_bn TEXT NOT NULL DEFAULT '',
        due_label_bn TEXT NOT NULL DEFAULT '',
        due_date TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        completed_at TEXT,
        completed_by_bn TEXT,
        notes_bn TEXT NOT NULL DEFAULT '',
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS approvals (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        title_bn TEXT NOT NULL,
        requester_member_id TEXT,
        requester_name_bn TEXT NOT NULL,
        amount REAL,
        request_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
        decision_reason_bn TEXT,
        decided_by_bn TEXT,
        decided_at TEXT,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_events (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        action_bn TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        actor_name_bn TEXT NOT NULL,
        reason_bn TEXT NOT NULL DEFAULT '',
        previous_json TEXT,
        next_json TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sync_outbox (
        id TEXT PRIMARY KEY NOT NULL,
        client_mutation_id TEXT NOT NULL UNIQUE,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        operation TEXT NOT NULL,
        depends_on_id TEXT,
        payload_json TEXT NOT NULL,
        base_version INTEGER,
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_FLIGHT', 'FAILED', 'CONFLICT')),
        attempts INTEGER NOT NULL DEFAULT 0,
        next_retry_at TEXT,
        last_error TEXT,
        conflict_snapshot_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS sync_meta (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        device_id TEXT NOT NULL,
        last_synced_at TEXT,
        last_pull_cursor TEXT,
        has_cloud_session INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS app_session (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        active_user_id TEXT NOT NULL DEFAULT 'user-local',
        active_role TEXT NOT NULL DEFAULT 'owner' CHECK (active_role IN ('owner', 'manager', 'worker', 'accountant')),
        is_authenticated INTEGER NOT NULL DEFAULT 0,
        is_local_mode INTEGER NOT NULL DEFAULT 1,
        has_completed_onboarding INTEGER NOT NULL DEFAULT 0,
        locale TEXT NOT NULL DEFAULT 'bn' CHECK (locale IN ('bn', 'en')),
        selected_farm_id TEXT NOT NULL DEFAULT 'farm-1',
        selected_pond_id TEXT NOT NULL DEFAULT 'pond-1',
        selected_cycle_id TEXT NOT NULL DEFAULT 'cycle-1',
        area_unit_pref TEXT NOT NULL DEFAULT 'decimal',
        bigha_decimal INTEGER NOT NULL DEFAULT 33,
        weight_unit_pref TEXT NOT NULL DEFAULT 'kg',
        reminders_enabled INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL DEFAULT ''
      );
    `);

    if (currentVersion > 0 && currentVersion < 9) {
      await ensureColumn(db, 'app_session', 'weight_unit_pref', "weight_unit_pref TEXT NOT NULL DEFAULT 'kg'");
      await ensureColumn(db, 'app_session', 'reminders_enabled', 'reminders_enabled INTEGER NOT NULL DEFAULT 1');
    }

    // Non-destructive column upgrades if migrating from v1/v2 foundation schema
    if (currentVersion > 0 && currentVersion < 3) {
      await ensureColumn(db, 'farms', 'owner_user_id', "owner_user_id TEXT NOT NULL DEFAULT 'user-local'");
      await ensureColumn(db, 'farms', 'address_bn', "address_bn TEXT NOT NULL DEFAULT ''");
      await ensureColumn(db, 'farms', 'coordinates', 'coordinates TEXT');
      await ensureColumn(db, 'farms', 'farm_type_bn', "farm_type_bn TEXT NOT NULL DEFAULT 'বাণিজ্যিক মৎস্য খামার'");
      await ensureColumn(db, 'farms', 'image_uri', 'image_uri TEXT');
      await ensureColumn(db, 'farms', 'version', 'version INTEGER NOT NULL DEFAULT 1');
      await ensureColumn(db, 'farms', 'sync_status', "sync_status TEXT NOT NULL DEFAULT 'LOCAL_ONLY'");

      await ensureColumn(db, 'ponds', 'water_depth_ft', 'water_depth_ft REAL');
      await ensureColumn(db, 'ponds', 'pond_type_bn', "pond_type_bn TEXT NOT NULL DEFAULT 'মাটির পুকুর (স্থায়ী)'");
      await ensureColumn(db, 'ponds', 'culture_system_bn', "culture_system_bn TEXT NOT NULL DEFAULT 'মিশ্র চাষ'");
      await ensureColumn(db, 'ponds', 'location_bn', "location_bn TEXT NOT NULL DEFAULT ''");
      await ensureColumn(db, 'ponds', 'image_uri', 'image_uri TEXT');
      await ensureColumn(db, 'ponds', 'version', 'version INTEGER NOT NULL DEFAULT 1');
      await ensureColumn(db, 'ponds', 'sync_status', "sync_status TEXT NOT NULL DEFAULT 'LOCAL_ONLY'");
      await ensureColumn(db, 'ponds', 'created_at', "created_at TEXT NOT NULL DEFAULT ''");
      await ensureColumn(db, 'ponds', 'updated_at', "updated_at TEXT NOT NULL DEFAULT ''");

      await ensureColumn(db, 'culture_cycles', 'culture_method_bn', "culture_method_bn TEXT NOT NULL DEFAULT 'মিশ্র চাষ'");
      await ensureColumn(db, 'culture_cycles', 'species_ids_json', "species_ids_json TEXT NOT NULL DEFAULT '[]'");
      await ensureColumn(db, 'culture_cycles', 'species_bn', "species_bn TEXT NOT NULL DEFAULT ''");
      await ensureColumn(db, 'culture_cycles', 'species_en', "species_en TEXT NOT NULL DEFAULT ''");
      await ensureColumn(db, 'culture_cycles', 'responsible_member_id', 'responsible_member_id TEXT');
      await ensureColumn(db, 'culture_cycles', 'responsible_manager_bn', "responsible_manager_bn TEXT NOT NULL DEFAULT ''");
      await ensureColumn(db, 'culture_cycles', 'expected_end_date', 'expected_end_date TEXT');
      await ensureColumn(db, 'culture_cycles', 'actual_end_date', 'actual_end_date TEXT');
      await ensureColumn(db, 'culture_cycles', 'notes_bn', "notes_bn TEXT NOT NULL DEFAULT ''");
      await ensureColumn(db, 'culture_cycles', 'version', 'version INTEGER NOT NULL DEFAULT 1');
      await ensureColumn(db, 'culture_cycles', 'sync_status', "sync_status TEXT NOT NULL DEFAULT 'LOCAL_ONLY'");
      await ensureColumn(db, 'culture_cycles', 'created_at', "created_at TEXT NOT NULL DEFAULT ''");
      await ensureColumn(db, 'culture_cycles', 'updated_at', "updated_at TEXT NOT NULL DEFAULT ''");

      await ensureColumn(db, 'sync_outbox', 'depends_on_id', 'depends_on_id TEXT');
      await ensureColumn(db, 'sync_outbox', 'base_version', 'base_version INTEGER');
      await ensureColumn(db, 'sync_outbox', 'next_retry_at', 'next_retry_at TEXT');
      await ensureColumn(db, 'sync_outbox', 'conflict_snapshot_json', 'conflict_snapshot_json TEXT');
      await ensureColumn(db, 'sync_outbox', 'updated_at', "updated_at TEXT NOT NULL DEFAULT ''");
    }

    // Create relational indexes for fast offline mobile queries
    await db.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_ponds_farm_status ON ponds(farm_id, status);
      CREATE INDEX IF NOT EXISTS idx_members_farm ON farm_members(farm_id, status);
      CREATE INDEX IF NOT EXISTS idx_scope_member ON member_pond_scope(member_id, pond_id);
      CREATE INDEX IF NOT EXISTS idx_cycles_pond_status ON culture_cycles(pond_id, status);
      CREATE INDEX IF NOT EXISTS idx_stocking_cycle ON stocking_events(cycle_id, stocking_date);
      CREATE INDEX IF NOT EXISTS idx_transfers_farm ON fish_transfers(farm_id, transfer_date);
      CREATE INDEX IF NOT EXISTS idx_feed_products_farm ON feed_products(farm_id, status);
      CREATE INDEX IF NOT EXISTS idx_feed_logs_cycle_date ON feed_logs(cycle_id, feed_date);
      CREATE INDEX IF NOT EXISTS idx_movements_feed_date ON inventory_movements(feed_product_id, movement_date);
      CREATE INDEX IF NOT EXISTS idx_water_pond_date ON water_quality_logs(pond_id, measured_at);
      CREATE INDEX IF NOT EXISTS idx_mortality_cycle ON mortality_logs(cycle_id, recorded_date);
      CREATE INDEX IF NOT EXISTS idx_growth_cycle_date ON growth_samples(cycle_id, sample_date);
      CREATE INDEX IF NOT EXISTS idx_expenses_farm_voided ON expenses(farm_id, voided, expense_date);
      CREATE INDEX IF NOT EXISTS idx_harvests_cycle ON harvests(cycle_id, harvest_date);
      CREATE INDEX IF NOT EXISTS idx_sales_farm_voided ON sales(farm_id, voided, sale_date);
      CREATE INDEX IF NOT EXISTS idx_payments_sale ON payments(sale_id, voided);
      CREATE INDEX IF NOT EXISTS idx_tasks_farm_done ON tasks(farm_id, completed);
      CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events(entity_type, entity_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_outbox_status_retry ON sync_outbox(status, next_retry_at, created_at);
    `);

    await db.runAsync(
      `INSERT OR IGNORE INTO sync_meta (id, device_id, last_synced_at, last_pull_cursor, has_cloud_session)
       VALUES (1, 'device-local-1', NULL, NULL, 0)`
    );

    await db.runAsync(
      `INSERT OR IGNORE INTO app_session (
         id, active_user_id, active_role, is_authenticated, is_local_mode,
         has_completed_onboarding, locale, selected_farm_id, selected_pond_id,
         selected_cycle_id, area_unit_pref, bigha_decimal, weight_unit_pref,
         reminders_enabled, updated_at
       ) VALUES (1, 'user-local', 'owner', 0, 1, 0, 'bn', 'farm-1', 'pond-1', 'cycle-1', 'decimal', 33, 'kg', 1, '2026-12-17T08:00:00.000Z')`
    );

    if (options.enableDemoSeed) {
      await seedInitialDemoData(db);
    }

    await db.execAsync(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
  });

  return CURRENT_SCHEMA_VERSION;
}

async function seedInitialDemoData(db: SqlExecutor): Promise<void> {
  const now = '2026-12-17T08:00:00.000Z';

  await db.runAsync(
    `INSERT OR IGNORE INTO users (id, phone, display_name_bn, display_name_en, locale, active_role, is_local_only, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'bn', 'owner', 1, ?, ?)`,
    'user-local',
    '01712345678',
    'আতিকুর রহমান',
    'Atiqur Rahman',
    now,
    now
  );

  // Reference Bangladeshi commercial aquaculture species
  const speciesList = [
    ['sp-pangas', 'PANGAS', 'পাঙ্গাস', 'Pangas', 'Pangasianodon hypophthalmus', 'catfish'],
    ['sp-rui', 'RUI', 'রুই', 'Rui', 'Labeo rohita', 'carp'],
    ['sp-catla', 'CATLA', 'কাতলা', 'Catla', 'Labeo catla', 'carp'],
    ['sp-tilapia', 'TILAPIA', 'মনোসেক্স তেলাপিয়া', 'Monosex Tilapia', 'Oreochromis niloticus', 'tilapia'],
    ['sp-pabda', 'PABDA', 'পাবদা', 'Pabda', 'Ompok pabda', 'catfish'],
  ];
  for (const [id, code, bn, en, sci, cat] of speciesList) {
    await db.runAsync(
      `INSERT OR IGNORE INTO species (id, code, name_bn, name_en, scientific_name, category, status)
       VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      id,
      code,
      bn,
      en,
      sci,
      cat
    );
  }

  await db.runAsync(
    `INSERT OR IGNORE INTO farms (id, owner_user_id, name_bn, name_en, district_bn, upazila_bn, address_bn, coordinates, farm_type_bn, status, version, sync_status, created_at, updated_at)
     VALUES (?, 'user-local', ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 1, 'LOCAL_ONLY', ?, ?)`,
    'farm-1',
    'রহমান ফিশ ফার্ম',
    'Rahman Fish Farm',
    'ময়মনসিংহ',
    'ত্রিশাল',
    'বালিপাড়া রোড, ত্রিশাল',
    '24.5812, 90.3941',
    'বাণিজ্যিক মিশ্র ও পাঙ্গাস খামার',
    now,
    now
  );

  await db.runAsync(
    `INSERT OR IGNORE INTO farms (id, owner_user_id, name_bn, name_en, district_bn, upazila_bn, address_bn, coordinates, farm_type_bn, status, version, sync_status, created_at, updated_at)
     VALUES (?, 'user-local', ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 1, 'LOCAL_ONLY', ?, ?)`,
    'farm-2',
    'ব্রহ্মপুত্র হ্যাচারি ও প্রজেক্ট',
    'Brahmaputra Fisheries',
    'ময়মনসিংহ',
    'ভালুকা',
    'ভালুকা বাজার সংলগ্ন',
    '24.3752, 90.3788',
    'হ্যাচারি ও নার্সারি প্রজেক্ট',
    now,
    now
  );

  const ponds = [
    ['pond-1', 'farm-1', 'পুকুর ০১ (বড় পুকুর)', 'Pond 01', 50, 'decimal', 50, 6.5, 'মাটির পুকুর (স্থায়ী)', 'আধা-নিবিড়', 'উত্তর ব্লক'],
    ['pond-2', 'farm-1', 'পুকুর ০২ (মিশ্র চাষ)', 'Pond 02', 65, 'decimal', 65, 7.0, 'মাটির পুকুর (স্থায়ী)', 'মিশ্র চাষ', 'পূর্ব ব্লক'],
    ['pond-3', 'farm-1', 'পুকুর ০৩ (তেলাপিয়া)', 'Pond 03', 40, 'decimal', 40, 5.5, 'মাটির পুকুর', 'একক চাষ', 'দক্ষিণ ব্লক'],
    ['pond-4', 'farm-1', 'পুকুর ০৪ (নার্সারি)', 'Pond 04 (Nursery)', 25, 'decimal', 25, 4.5, 'নার্সারি পুকুর', 'পোনা প্রতিপালন', 'পশ্চিম ব্লক'],
  ] as const;

  for (const [id, farmId, bn, en, av, au, ad, depth, pt, cs, loc] of ponds) {
    await db.runAsync(
      `INSERT OR IGNORE INTO ponds (id, farm_id, name_bn, name_en, area_value, area_unit, area_decimal, water_depth_ft, pond_type_bn, culture_system_bn, location_bn, status, version, sync_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 1, 'LOCAL_ONLY', ?, ?)`,
      id,
      farmId,
      bn,
      en,
      av,
      au,
      ad,
      depth,
      pt,
      cs,
      loc,
      now,
      now
    );
  }

  await db.runAsync(
    `INSERT OR IGNORE INTO farm_members (id, farm_id, user_id, name_bn, phone, role, invite_status, status, created_at, updated_at)
     VALUES (?, 'farm-1', 'user-local', ?, '01712345678', 'owner', 'ACCEPTED', 'ACTIVE', ?, ?)`,
    'm-1',
    'আতিকুর রহমান',
    now,
    now
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO farm_members (id, farm_id, user_id, name_bn, phone, role, invite_status, status, created_at, updated_at)
     VALUES (?, 'farm-1', 'user-acct-1', ?, '01614778899', 'accountant', 'ACCEPTED', 'ACTIVE', ?, ?)`,
    'm-4',
    'সালমা আক্তার',
    now,
    now
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO farm_members (id, farm_id, user_id, name_bn, phone, role, invite_status, status, created_at, updated_at)
     VALUES (?, 'farm-1', 'user-worker-1', ?, '01911553322', 'worker', 'ACCEPTED', 'ACTIVE', ?, ?)`,
    'm-3',
    'রাশেদুল ইসলাম',
    now,
    now
  );
  await db.runAsync(`INSERT OR IGNORE INTO member_pond_scope (member_id, pond_id) VALUES ('m-3', 'pond-1')`);
  await db.runAsync(`INSERT OR IGNORE INTO member_pond_scope (member_id, pond_id) VALUES ('m-3', 'pond-3')`);

  const cycles = [
    ['cycle-1', 'pond-1', 'জুলাই–ডিসেম্বর ২০২৬ (পাঙ্গাস)', 'আধা-নিবিড়', '["sp-pangas"]', 'পাঙ্গাস', 'Pangas', '2026-07-05', '2026-12-30', null, 'ACTIVE'],
    ['cycle-2', 'pond-2', 'আগস্ট ২০২৬–জানুয়ারি ২০২৭ (মিশ্র)', 'মিশ্র চাষ', '["sp-rui","sp-catla"]', 'রুই ও কাতলা', 'Rui & Catla', '2026-08-10', '2027-01-31', null, 'ACTIVE'],
    ['cycle-3', 'pond-3', 'সেপ্টেম্বর–ডিসেম্বর ২০২৬ (তেলাপিয়া)', 'একক চাষ', '["sp-tilapia"]', 'মনোসেক্স তেলাপিয়া', 'Monosex Tilapia', '2026-09-01', '2026-12-31', null, 'ACTIVE'],
    ['cycle-0', 'pond-1', 'জানুয়ারি–জুন ২০২৬ (পাঙ্গাস)', 'আধা-নিবিড়', '["sp-pangas"]', 'পাঙ্গাস', 'Pangas', '2026-01-10', '2026-06-25', '2026-06-20', 'CLOSED'],
  ] as const;

  for (const [id, pondId, bn, method, spIds, spBn, spEn, sd, ed, ad, st] of cycles) {
    await db.runAsync(
      `INSERT OR IGNORE INTO culture_cycles (id, pond_id, name_bn, culture_method_bn, species_ids_json, species_bn, species_en, responsible_manager_bn, start_date, expected_end_date, actual_end_date, status, version, sync_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'করিম উদ্দিন', ?, ?, ?, ?, 1, 'LOCAL_ONLY', ?, ?)`,
      id,
      pondId,
      bn,
      method,
      spIds,
      spBn,
      spEn,
      sd,
      ed,
      ad,
      st,
      now,
      now
    );
  }

  await db.runAsync(
    `INSERT OR IGNORE INTO farm_members (id, farm_id, user_id, name_bn, phone, role, invite_status, status, created_at, updated_at)
     VALUES (?, 'farm-1', 'user-mgr-1', ?, '01819224466', 'manager', 'ACCEPTED', 'ACTIVE', ?, ?)`,
    'm-2',
    'করিম উদ্দিন',
    now,
    now
  );

  // Stocking events across active ponds
  const stockingRows = [
    ['se-1', 'farm-1', 'pond-1', 'cycle-1', 'sp-pangas', 'পাঙ্গাস', 'ব্রহ্মপুত্র হ্যাচারি, ময়মনসিংহ', '2026-07-05', 2500, 18, 'g', 18, 45, 7.5, 18750, '১ম ধাপে পাঙ্গাস পোনা মজুদ'],
    ['se-2', 'farm-1', 'pond-1', 'cycle-1', 'sp-pangas', 'পাঙ্গাস', 'শম্ভুগঞ্জ মৎস্য হ্যাচারি', '2026-07-12', 2000, 20, 'g', 20, 40, 8.0, 16000, '২য় ধাপে পাঙ্গাস পোনা মজুদ'],
    ['se-3', 'farm-1', 'pond-2', 'cycle-2', 'sp-rui', 'রুই ও কাতলা', 'যমুনা হ্যাচারি, বগুড়া', '2026-08-10', 3200, 25, 'g', 25, 80, 9.0, 28800, 'মিশ্র কার্প মজুদ'],
    ['se-4', 'farm-1', 'pond-3', 'cycle-3', 'sp-tilapia', 'মনোসেক্স তেলাপিয়া', 'ত্রিশাল হ্যাচারি', '2026-09-01', 4000, 12, 'g', 12, 48, 4.5, 18000, 'তেলাপিয়া পোনা মজুদ'],
  ] as const;
  for (const [id, farmId, pondId, cycleId, spId, spBn, hatchery, sDate, cnt, avgW, wUnit, avgWG, initKg, unitP, totCost, notes] of stockingRows) {
    await db.runAsync(
      `INSERT OR IGNORE INTO stocking_events (id, farm_id, pond_id, cycle_id, species_id, species_bn, hatchery_bn, stocking_date, fingerling_count, avg_initial_weight, weight_unit, avg_initial_weight_g, initial_biomass_kg, unit_price, total_cost, notes_bn, sync_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'LOCAL_ONLY', ?)`,
      id, farmId, pondId, cycleId, spId, spBn, hatchery, sDate, cnt, avgW, wUnit, avgWG, initKg, unitP, totCost, notes, now
    );
  }

  await db.runAsync(
    `INSERT OR IGNORE INTO fish_transfers (id, farm_id, from_pond_id, to_pond_id, from_cycle_id, to_cycle_id, species_bn, transfer_date, fish_count, estimated_weight_kg, actor_name_bn, notes_bn, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-4', 'pond-2', 'cycle-2', 'cycle-2', ?, '2026-09-15', 250, 18, 'করিম উদ্দিন', ?, 'LOCAL_ONLY', ?)`,
    'tr-1',
    'রুই ও কাতলা',
    'নার্সারি পুকুর থেকে বড় পুকুরে স্থানান্তর',
    now
  );

  // Historical pond-1 DO readings + warning reading on pond-2 + normal pond-3
  const waterRows = [
    ['wl-1a', 'farm-1', 'pond-1', 'cycle-1', '2026-11-25T07:00:00.000Z', 7.3, 5.9, 27.5, 0.04, 108, 30, 'ডিজিটাল মিটার', 'LUTRON DO-5510', 1, 'normal', 'নভেম্বর শেষ সপ্তাহের রিডিং', 'করিম উদ্দিন'],
    ['wl-1b', 'farm-1', 'pond-1', 'cycle-1', '2026-12-02T07:00:00.000Z', 7.4, 5.7, 27.6, 0.05, 106, 31, 'ডিজিটাল মিটার', 'LUTRON DO-5510', 1, 'normal', 'ডিসেম্বর ১ম সপ্তাহের রিডিং', 'করিম উদ্দিন'],
    ['wl-1c', 'farm-1', 'pond-1', 'cycle-1', '2026-12-10T06:45:00.000Z', 7.5, 5.8, 27.4, 0.04, 110, 32, 'ডিজিটাল মিটার', 'LUTRON DO-5510', 1, 'normal', 'ডিসেম্বর ২য় সপ্তাহের রিডিং', 'করিম উদ্দিন'],
    ['wl-1', 'farm-1', 'pond-1', 'cycle-1', '2026-12-17T06:30:00.000Z', 7.4, 6.2, 27.8, 0.03, 110, 32, 'ডিজিটাল মিটার', 'LUTRON DO-5510', 1, 'normal', 'সকালের পরীক্ষা স্বাভাবিক', 'করিম উদ্দিন'],
    ['wl-2', 'farm-1', 'pond-2', 'cycle-2', '2026-12-16T17:15:00.000Z', 7.8, 3.9, 28.5, 0.18, 95, 24, 'ডিজিটাল মিটার', 'LUTRON DO-5510', 1, 'warning', 'সর্বশেষ অক্সিজেন ৩.৯ mg/L — এরেটর চালানোর পরামর্শ', 'করিম উদ্দিন'],
    ['wl-3', 'farm-1', 'pond-3', 'cycle-3', '2026-12-17T07:00:00.000Z', 7.3, 5.8, 27.2, 0.04, 105, 30, 'রঙের কিট', 'API Pond Kit', 1, 'normal', 'পানির গুণমান সন্তোষজনক', 'রাশেদুল ইসলাম'],
  ] as const;
  for (const [id, farmId, pondId, cycleId, mAt, ph, doVal, temp, nh3, alk, transp, method, dev, cal, flag, notes, rec] of waterRows) {
    await db.runAsync(
      `INSERT OR IGNORE INTO water_quality_logs (id, farm_id, pond_id, cycle_id, measured_at, ph, dissolved_oxygen_mg_l, temp_celsius, ammonia_mg_l, alkalinity_mg_l, transparency_cm, method_bn, device_bn, calibrated, flag_status, notes_bn, recorded_by_bn, sync_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'LOCAL_ONLY', ?)`,
      id, farmId, pondId, cycleId, mAt, ph, doVal, temp, nh3, alk, transp, method, dev, cal, flag, notes, rec, now
    );
  }

  await db.runAsync(
    `INSERT OR IGNORE INTO feed_products (id, farm_id, name_bn, brand_bn, feed_type_bn, category_bn, unit, opening_kg, purchased_kg, consumed_kg, adjusted_kg, remaining_kg, min_alert_kg, price_per_kg, supplier_bn, status, version, updated_at)
     VALUES (?, 'farm-1', ?, ?, ?, ?, 'kg', 100, 400, 320, 0, 180, 200, 68, ?, 'ACTIVE', 1, ?)`,
    'feed-1',
    'মেগা ফ্লোটিং ফিড (৩ মিমি)',
    'মেগা ফিডস লি.',
    'ফ্লোটিং (ভাসমান)',
    'গ্রোয়ার',
    'ময়মনসিংহ অ্যাগ্রো ট্রেডার্স',
    now
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO feed_products (id, farm_id, name_bn, brand_bn, feed_type_bn, category_bn, unit, opening_kg, purchased_kg, consumed_kg, adjusted_kg, remaining_kg, min_alert_kg, price_per_kg, supplier_bn, status, version, updated_at)
     VALUES (?, 'farm-1', ?, ?, ?, ?, 'kg', 120, 280, 145, 0, 255, 120, 59, ?, 'ACTIVE', 1, ?)`,
    'feed-2',
    'কোয়ালিটি সিঙ্কিং ফিড (২ মিমি)',
    'কোয়ালিটি ফিডস',
    'সিঙ্কিং (ডুবন্ত)',
    'গ্রোয়ার',
    'ত্রিশাল ফিশ কেয়ার',
    now
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO feed_products (id, farm_id, name_bn, brand_bn, feed_type_bn, category_bn, unit, opening_kg, purchased_kg, consumed_kg, adjusted_kg, remaining_kg, min_alert_kg, price_per_kg, supplier_bn, status, version, updated_at)
     VALUES (?, 'farm-1', ?, ?, ?, ?, 'kg', 50, 100, 118, 0, 32, 60, 74, ?, 'ACTIVE', 1, ?)`,
    'feed-3',
    'নার্সারি পাউডার / স্টার্টার',
    'নূর অ্যাগ্রো',
    'পাউডার স্টার্টার',
    'নার্সারি',
    'ময়মনসিংহ অ্যাগ্রো ট্রেডার্স',
    now
  );

  // Farm-level inventory movements on feed-2 & feed-3 (keeping feed-1 untouched for strict unit movement aggregation tests)
  const seededMovements = [
    ['im-seed-1', 'farm-1', 'feed-2', 'PURCHASE', 280, 59, null, 'সালমা আক্তার', '2026-12-08', 'ত্রিশাল ফিশ কেয়ার থেকে ক্রয়'],
    ['im-seed-2', 'farm-1', 'feed-2', 'CONSUMPTION', -12, 59, 'fl-3', 'রাশেদুল ইসলাম', '2026-12-17', 'দৈনিক খাদ্য এন্ট্রি (পুকুর ০৩)'],
    ['im-seed-3', 'farm-1', 'feed-3', 'PURCHASE', 100, 74, null, 'আতিকুর রহমান', '2026-12-05', 'নার্সারি পোনা স্টার্টার ক্রয়'],
  ] as const;
  for (const [id, farmId, prodId, mType, qtyDelta, unitCost, refId, actor, mDate, reason] of seededMovements) {
    await db.runAsync(
      `INSERT OR IGNORE INTO inventory_movements (id, farm_id, feed_product_id, movement_type, quantity_delta_kg, unit_cost, reference_id, actor_name_bn, movement_date, reason_bn, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, farmId, prodId, mType, qtyDelta, unitCost, refId, actor, mDate, reason, now
    );
  }

  // Operational feed logs, growth samples, mortality, expenses, harvest & sales
  const feedLogRows = [
    ['fl-0', 'farm-1', 'pond-1', 'cycle-1', 'feed-1', 'মেগা ফ্লোটিং ফিড (৩ মিমি)', 'মেগা ফিডস লি.', 'গ্রোয়ার', '2026-12-10', '07:30', 'morning', 1150, 78200, 'm-2', 'করিম উদ্দিন', 'জুলাই–ডিসেম্বর চক্রের সঞ্চিত খাদ্য'],
    ['fl-1', 'farm-1', 'pond-1', 'cycle-1', 'feed-1', 'মেগা ফ্লোটিং ফিড (৩ মিমি)', 'মেগা ফিডস লি.', 'গ্রোয়ার', '2026-12-17', '07:30', 'morning', 20, 1360, 'm-2', 'করিম উদ্দিন', 'সকালের নিয়মিত খাদ্য প্রয়োগ'],
    ['fl-2', 'farm-1', 'pond-2', 'cycle-2', 'feed-1', 'মেগা ফ্লোটিং ফিড (৩ মিমি)', 'মেগা ফিডস লি.', 'গ্রোয়ার', '2026-12-17', '08:00', 'morning', 16, 1088, 'm-2', 'করিম উদ্দিন', 'মিশ্র পুকুরে খাদ্য প্রয়োগ'],
    ['fl-3', 'farm-1', 'pond-3', 'cycle-3', 'feed-2', 'কোয়ালিটি সিঙ্কিং ফিড (২ মিমি)', 'কোয়ালিটি ফিডস', 'গ্রোয়ার', '2026-12-17', '08:15', 'morning', 12, 708, 'm-3', 'রাশেদুল ইসলাম', 'তেলাপিয়া খাদ্য প্রয়োগ'],
  ] as const;
  for (const [id, farmId, pondId, cycleId, prodId, pName, pBrand, pCat, fDate, fTime, sess, qty, cost, recId, recBn, notes] of feedLogRows) {
    await db.runAsync(
      `INSERT OR IGNORE INTO feed_logs (id, farm_id, pond_id, cycle_id, feed_product_id, feed_name_snapshot_bn, feed_brand_snapshot_bn, feed_category_snapshot_bn, feed_date, feed_time, feeding_session, quantity_kg, cost_snapshot, recorded_by_id, recorded_by_bn, notes_bn, sync_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'LOCAL_ONLY', ?)`,
      id, farmId, pondId, cycleId, prodId, pName, pBrand, pCat, fDate, fTime, sess, qty, cost, recId, recBn, notes, now
    );
  }

  await db.runAsync(
    `INSERT OR IGNORE INTO growth_samples (id, farm_id, pond_id, cycle_id, sample_date, sample_count, total_sample_weight_kg, avg_weight_g, prev_avg_weight_g, measurement_method_bn, estimated_biomass_kg, notes_bn, recorded_by_bn, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-1', 'cycle-1', '2026-11-20', 40, 14, 350, 280, 'ঝাঁকি জাল নমুনা', 1480, 'নভেম্বর নমুনা ওজন', 'করিম উদ্দিন', 'LOCAL_ONLY', ?)`,
    'gs-0',
    now
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO growth_samples (id, farm_id, pond_id, cycle_id, sample_date, sample_count, total_sample_weight_kg, avg_weight_g, prev_avg_weight_g, measurement_method_bn, estimated_biomass_kg, notes_bn, recorded_by_bn, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-1', 'cycle-1', '2026-12-10', 50, 21, 420, 350, 'ঝাঁকি জাল নমুনা', 1706, 'মাছের বৃদ্ধি স্বাভাবিক', 'করিম উদ্দিন', 'LOCAL_ONLY', ?)`,
    'gs-1',
    now
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO growth_samples (id, farm_id, pond_id, cycle_id, sample_date, sample_count, total_sample_weight_kg, avg_weight_g, prev_avg_weight_g, measurement_method_bn, estimated_biomass_kg, notes_bn, recorded_by_bn, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-2', 'cycle-2', '2026-12-12', 40, 14.4, 360, 290, 'ঝাঁকি জাল নমুনা', 1120, 'রুই ও কাতলা বৃদ্ধি নমুনা', 'করিম উদ্দিন', 'LOCAL_ONLY', ?)`,
    'gs-2',
    now
  );

  await db.runAsync(
    `INSERT OR IGNORE INTO mortality_logs (id, farm_id, pond_id, cycle_id, recorded_date, recorded_time, species_bn, mortality_count, estimated_weight_kg, symptoms_bn, fish_behaviour_bn, action_taken_bn, consulted_officer, non_diagnostic_disclaimer_accepted, recorded_by_bn, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-1', 'cycle-1', '2026-12-11', '08:30', 'পাঙ্গাস', 18, 7.5, 'সকালে কিছু দুর্বল মাছ দেখা গেছে', 'ধীরগতি', 'চুন প্রয়োগ ও পানি পরিবর্তন · উপজেলা মৎস্য কর্মকর্তাকে জানানো হয়েছে', 1, 1, 'করিম উদ্দিন', 'LOCAL_ONLY', ?)`,
    'ml-1',
    now
  );

  await db.runAsync(
    `INSERT OR IGNORE INTO expenses (id, farm_id, pond_id, cycle_id, category_bn, amount, currency, expense_date, supplier_bn, payment_status, is_inventory_purchase, notes_bn, created_by_id, created_by_bn, voided, version, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-1', 'cycle-1', 'পোনা ক্রয়', 34750, 'BDT', '2026-07-05', 'ব্রহ্মপুত্র হ্যাচারি', 'paid', 0, 'দুই ধাপে পোনা ক্রয়', 'user-local', 'আতিকুর রহমান', 0, 1, 'LOCAL_ONLY', ?)`,
    'exp-1',
    now
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO expenses (id, farm_id, pond_id, cycle_id, category_bn, amount, currency, expense_date, supplier_bn, payment_status, is_inventory_purchase, notes_bn, created_by_id, created_by_bn, voided, version, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-1', 'cycle-1', 'বিদ্যুৎ ও এরেশন', 12500, 'BDT', '2026-11-30', 'পিডিবি ত্রিশাল', 'paid', 0, 'এরেশন ও পাম্প বিল', 'user-local', 'আতিকুর রহমান', 0, 1, 'LOCAL_ONLY', ?)`,
    'exp-2',
    now
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO expenses (id, farm_id, pond_id, cycle_id, category_bn, amount, currency, expense_date, supplier_bn, payment_status, is_inventory_purchase, notes_bn, created_by_id, created_by_bn, voided, version, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-2', 'cycle-2', 'চুন ও ওষুধ', 8400, 'BDT', '2026-12-05', 'ত্রিশাল মৎস্য ভান্ডার', 'paid', 0, 'পুকুর ০২ জীবাণুনাশক ও চুন', 'user-local', 'আতিকুর রহমান', 0, 1, 'LOCAL_ONLY', ?)`,
    'exp-3',
    now
  );

  await db.runAsync(
    `INSERT OR IGNORE INTO harvests (id, farm_id, pond_id, cycle_id, harvest_type, harvest_date, species_bn, fish_count, total_weight_kg, avg_weight_g, price_per_kg, gross_total, notes_bn, closed_cycle, recorded_by_bn, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-1', 'cycle-1', 'PARTIAL', '2026-11-28', 'পাঙ্গাস', 420, 260, 619, 185, 48100, 'আংশিক আহরণ', 0, 'আতিকুর রহমান', 'LOCAL_ONLY', ?)`,
    'hv-1',
    now
  );

  await db.runAsync(
    `INSERT OR IGNORE INTO sales (id, farm_id, pond_id, cycle_id, harvest_id, buyer_name_bn, buyer_phone, species_bn, fish_count, weight_kg, price_per_kg, gross_amount, deductions, net_total, received_amount, due_amount, sale_date, due_date, notes_bn, voided, version, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-1', 'cycle-1', 'hv-1', 'আলম মৎস্য আড়ত, যাত্রাবাড়ী', '01812334455', 'পাঙ্গাস', 420, 260, 185, 48100, 1100, 47000, 35000, 12000, '2026-11-28', '2026-12-28', 'আংশিক আহরণ বিক্রি', 0, 1, 'LOCAL_ONLY', ?)`,
    'sale-1',
    now
  );

  await db.runAsync(
    `INSERT OR IGNORE INTO sales (id, farm_id, pond_id, cycle_id, harvest_id, buyer_name_bn, buyer_phone, species_bn, fish_count, weight_kg, price_per_kg, gross_amount, deductions, net_total, received_amount, due_amount, sale_date, due_date, notes_bn, voided, version, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-2', 'cycle-2', NULL, 'হাজী ফিশ আড়ৎ', '01755667788', 'রুই ও কাতলা', 650, 620, 225, 139500, 1500, 138000, 110000, 28000, '2026-12-08', '2026-12-30', 'আড়ৎ বিক্রয় ও বকেয়া', 0, 1, 'LOCAL_ONLY', ?)`,
    'sale-2',
    now
  );

  const paymentSeeds = [
    ['pay-seed-1', 'farm-1', 'sale-1', 35000, '2026-11-28', 'cash', 'রশিদ #৩০১', 'নগদ আড়ৎ পরিশোধ', 'আতিকুর রহমান'],
    ['pay-seed-2', 'farm-1', 'sale-2', 70000, '2026-12-08', 'bank', 'BNK-4420', 'প্রাথমিক ব্যাংক জমা', 'সালমা আক্তার'],
    ['pay-seed-3', 'farm-1', 'sale-2', 40000, '2026-12-15', 'bkash', 'BKS-8812', 'বিকাশ মার্চেন্ট কিস্তি', 'সালমা আক্তার'],
  ] as const;
  for (const [id, farmId, saleId, amount, pDate, method, refNo, notes, recBy] of paymentSeeds) {
    await db.runAsync(
      `INSERT OR IGNORE INTO payments (id, farm_id, sale_id, amount, currency, payment_date, method, reference_no, notes_bn, recorded_by_bn, voided, sync_status, created_at)
       VALUES (?, ?, ?, ?, 'BDT', ?, ?, ?, ?, ?, 0, 'LOCAL_ONLY', ?)`,
      id, farmId, saleId, amount, pDate, method, refNo, notes, recBy, now
    );
  }

  await db.runAsync(
    `INSERT OR IGNORE INTO tasks (id, farm_id, pond_id, pond_name_bn, title_bn, assignee_member_id, assignee_name_bn, due_label_bn, due_date, completed, completed_at, completed_by_bn, notes_bn, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-1', 'পুকুর ০১ (বড় পুকুর)', 'সকালের ২০ কেজি ফ্লোটিং ফিড প্রয়োগ সম্পন্ন', 'm-3', 'রাশেদুল ইসলাম', 'সকাল ৭:৩০', '2026-12-17', 1, '2026-12-17T07:35:00.000Z', 'রাশেদুল ইসলাম', '', 'LOCAL_ONLY', ?)`,
    'task-0',
    now
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO tasks (id, farm_id, pond_id, pond_name_bn, title_bn, assignee_member_id, assignee_name_bn, due_label_bn, due_date, completed, notes_bn, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-1', 'পুকুর ০১ (বড় পুকুর)', 'পাঙ্গাস সকাল ও বিকালের খাদ্য প্রয়োগ (২০ কেজি)', 'm-3', 'রাশেদুল ইসলাম', 'বিকাল ৪:৩০', '2026-12-17', 0, '', 'LOCAL_ONLY', ?)`,
    'task-1',
    now
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO tasks (id, farm_id, pond_id, pond_name_bn, title_bn, assignee_member_id, assignee_name_bn, due_label_bn, due_date, completed, notes_bn, sync_status, created_at)
     VALUES (?, 'farm-1', 'pond-2', 'পুকুর ০২ (মিশ্র চাষ)', 'পুকুর ০২ এরেটর চালানো ও অক্সিজেন পুনঃপরীক্ষা', 'm-2', 'করিম উদ্দিন', 'দুপুর ২:০০', '2026-12-17', 0, '', 'LOCAL_ONLY', ?)`,
    'task-2',
    now
  );

  // Seeded Approval Requests (S22)
  await db.runAsync(
    `INSERT OR IGNORE INTO approvals (id, farm_id, title_bn, requester_member_id, requester_name_bn, amount, request_date, status, decision_reason_bn, decided_by_bn, decided_at, sync_status, created_at)
     VALUES (?, 'farm-1', '৫০০ কেজি মেগা ফিড ক্রয়ের অনুমোদন', 'm-2', 'করিম উদ্দিন (ম্যানেজার)', 34000, '2026-12-17', 'pending', NULL, NULL, NULL, 'LOCAL_ONLY', '2026-12-17T04:15:00.000Z')`,
    'ap-1'
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO approvals (id, farm_id, title_bn, requester_member_id, requester_name_bn, amount, request_date, status, decision_reason_bn, decided_by_bn, decided_at, sync_status, created_at)
     VALUES (?, 'farm-1', 'পুকুর ০২ এরেটর মেরামত খরচ', 'm-3', 'রাশেদুল ইসলাম (কর্মী)', 2200, '2026-12-16', 'pending', NULL, NULL, NULL, 'LOCAL_ONLY', '2026-12-16T11:30:00.000Z')`,
    'ap-2'
  );

  // Seeded Notification Center items (S24 - role scoped)
  const ntfSeeds = [
    ['ntf-1', 'farm-1', 'all', 'warning', 'ফিড স্টক কম সতর্কতা', 'মেগা ফ্লোটিং ফিড ১৮০ কেজি অবশিষ্ট (সতর্কতা সীমা ২০০ কেজি)।', '/operations/inventory', 0, '2026-12-17T07:40:00.000Z'],
    ['ntf-2', 'farm-1', 'all', 'warning', 'পুকুর ০২: পানির রিডিং পর্যালোচনা প্রয়োজন', 'দ্রবীভূত অক্সিজেন ৩.৯ mg/L — বিশেষজ্ঞ নির্দেশিত সতর্কতা সীমার নিচে।', '/operations/water-quality', 0, '2026-12-17T06:00:00.000Z'],
    ['ntf-3', 'farm-1', 'owner', 'info', 'বকেয়া আদায় অনুস্মারক', 'ক্রেতাদের কাছে ৳৪০,০০০ বকেয়া আদায় বাকি আছে (হাজী ফিশ আড়ৎ ও আলম মৎস্য)।', '/finance/payments', 0, '2026-12-16T18:00:00.000Z'],
    ['ntf-4', 'farm-1', 'accountant', 'info', 'বকেয়া আদায় অনুস্মারক', 'বিক্রয় হিসাব থেকে ৳৪০,০০০ কিস্তি আদায় অপেক্ষমাণ।', '/finance/payments', 0, '2026-12-16T18:00:00.000Z'],
  ] as const;
  for (const [id, farmId, tRole, tone, titleBn, bodyBn, link, isRead, createdAt] of ntfSeeds) {
    await db.runAsync(
      `INSERT OR IGNORE INTO notifications (id, farm_id, target_role, tone, title_bn, body_bn, deep_link_screen, read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, farmId, tRole, tone, titleBn, bodyBn, link, isRead, createdAt
    );
  }

  // Baseline Audit Events (S23 Activity History + Audit log)
  const auditSeeds = [
    ['au-seed-1', 'farm-1', 'FEED_LOG', 'fl-1', 'পুকুর ০১: ২০ কেজি মেগা ফ্লোটিং ফিড এন্ট্রি', 'm-3', 'রাশেদুল ইসলাম', 'সকালের নিয়মিত খাদ্য প্রয়োগ', '2026-12-17T07:30:00.000Z'],
    ['au-seed-2', 'farm-1', 'WATER_QUALITY', 'wl-2', 'পুকুর ০২: পানির অক্সিজেন ৩.৯ mg/L সতর্কতা রেকর্ড', 'm-2', 'করিম উদ্দিন', 'এরেটর চালানোর নির্দেশনা প্রদান', '2026-12-16T17:15:00.000Z'],
    ['au-seed-3', 'farm-1', 'HARVEST_AND_SALE', 'sale-1', 'আংশিক আহরণ ২৬০ কেজি পাঙ্গাস বিক্রয় রেকর্ড', 'user-local', 'আতিকুর রহমান', 'আলম মৎস্য আড়তে বিক্রি', '2026-11-28T10:20:00.000Z'],
  ] as const;
  for (const [id, farmId, eType, eId, actionBn, actorId, actorName, reasonBn, createdAt] of auditSeeds) {
    await db.runAsync(
      `INSERT OR IGNORE INTO audit_events (id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, farmId, eType, eId, actionBn, actorId, actorName, reasonBn, createdAt
    );
  }
}
