import { generateLocalId, type SqlExecutor } from '@/database/types';
import {
  calcFinancialSummary,
  computeFilteredFinancialReport,
  recalculateSalePaymentState,
  type FilteredFinancialReport,
  type FinancialSummary,
  type ReportPeriodKey,
} from '@/domain/finance';
import { assertRoleCanAccessDomain } from '@/domain/ponds';
import {
  ExpenseCreateSchema,
  ExpenseUpdateSchema,
  HarvestSaleCreateSchema,
  PaymentRecordSchema,
} from '@/domain/schemas';
import { listFeedLogsByFarm } from '@/repositories/feeding-repository';
import { enqueueSyncOperation } from '@/sync/outbox-engine';
import type {
  Expense,
  Harvest,
  Payment,
  Sale,
  UserRole,
} from '@/types/domain';

interface ExpenseRow {
  id: string;
  farm_id: string;
  pond_id: string | null;
  cycle_id: string | null;
  category_bn: string;
  amount: number;
  currency: 'BDT';
  expense_date: string;
  payment_date: string | null;
  supplier_bn: string;
  payment_status: Expense['paymentStatus'];
  is_inventory_purchase: number;
  receipt_uri: string | null;
  notes_bn: string;
  created_by_id: string;
  created_by_bn: string;
  voided: number;
  voided_at: string | null;
  voided_by_bn: string | null;
  void_reason_bn: string | null;
  version: number;
  sync_status: Expense['syncStatus'];
  created_at: string;
}

interface SaleRow {
  id: string;
  farm_id: string;
  pond_id: string | null;
  cycle_id: string | null;
  harvest_id: string | null;
  buyer_name_bn: string;
  buyer_phone: string;
  species_bn: string;
  fish_count: number;
  weight_kg: number;
  price_per_kg: number;
  gross_amount: number;
  deductions: number;
  net_total: number;
  received_amount: number;
  due_amount: number;
  sale_date: string;
  due_date: string | null;
  notes_bn: string;
  voided: number;
  version: number;
  sync_status: Sale['syncStatus'];
  created_at: string;
}

function mapExpenseRow(r: ExpenseRow): Expense {
  return {
    id: r.id,
    farmId: r.farm_id,
    pondId: r.pond_id,
    cycleId: r.cycle_id,
    categoryBn: r.category_bn,
    amount: r.amount,
    currency: r.currency,
    expenseDate: r.expense_date,
    paymentDate: r.payment_date,
    supplierBn: r.supplier_bn,
    paymentStatus: r.payment_status,
    isInventoryPurchase: Boolean(r.is_inventory_purchase),
    receiptUri: r.receipt_uri,
    notesBn: r.notes_bn,
    createdById: r.created_by_id,
    createdByBn: r.created_by_bn,
    voided: Boolean(r.voided),
    voidedAt: r.voided_at,
    voidedByBn: r.voided_by_bn,
    voidReasonBn: r.void_reason_bn,
    version: r.version,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  };
}

function mapSaleRow(r: SaleRow): Sale {
  return {
    id: r.id,
    farmId: r.farm_id,
    pondId: r.pond_id,
    cycleId: r.cycle_id,
    harvestId: r.harvest_id,
    buyerNameBn: r.buyer_name_bn,
    buyerPhone: r.buyer_phone,
    speciesBn: r.species_bn,
    fishCount: r.fish_count,
    weightKg: r.weight_kg,
    pricePerKg: r.price_per_kg,
    grossAmount: r.gross_amount,
    deductions: r.deductions,
    netTotal: r.net_total,
    receivedAmount: r.received_amount,
    dueAmount: r.due_amount,
    saleDate: r.sale_date,
    dueDate: r.due_date,
    notesBn: r.notes_bn,
    voided: Boolean(r.voided),
    version: r.version,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  };
}

export async function listExpensesByFarm(
  db: SqlExecutor,
  farmId: string,
  role: UserRole
): Promise<Expense[]> {
  assertRoleCanAccessDomain(role, 'finance');
  const rows = await db.getAllAsync<ExpenseRow>(
    'SELECT * FROM expenses WHERE farm_id = ? ORDER BY expense_date DESC, created_at DESC',
    farmId
  );
  return rows.map(mapExpenseRow);
}

export async function listSalesByFarm(
  db: SqlExecutor,
  farmId: string,
  role: UserRole
): Promise<Sale[]> {
  assertRoleCanAccessDomain(role, 'finance');
  const rows = await db.getAllAsync<SaleRow>(
    'SELECT * FROM sales WHERE farm_id = ? ORDER BY sale_date DESC, created_at DESC',
    farmId
  );
  return rows.map(mapSaleRow);
}

export async function listHarvestsByCycle(
  db: SqlExecutor,
  cycleId: string
): Promise<Harvest[]> {
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    pond_id: string;
    cycle_id: string;
    harvest_type: Harvest['harvestType'];
    harvest_date: string;
    species_bn: string;
    fish_count: number;
    total_weight_kg: number;
    avg_weight_g: number;
    price_per_kg: number;
    gross_total: number;
    notes_bn: string;
    closed_cycle: number;
    recorded_by_bn: string;
    sync_status: Harvest['syncStatus'];
    created_at: string;
  }>(
    'SELECT * FROM harvests WHERE cycle_id = ? ORDER BY harvest_date DESC',
    cycleId
  );

  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    pondId: r.pond_id,
    cycleId: r.cycle_id,
    harvestType: r.harvest_type,
    harvestDate: r.harvest_date,
    speciesBn: r.species_bn,
    fishCount: r.fish_count,
    totalWeightKg: r.total_weight_kg,
    avgWeightG: r.avg_weight_g,
    pricePerKg: r.price_per_kg,
    grossTotal: r.gross_total,
    notesBn: r.notes_bn,
    closedCycle: Boolean(r.closed_cycle),
    recordedByBn: r.recorded_by_bn,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  }));
}

export async function listHarvestsByFarm(
  db: SqlExecutor,
  farmId: string,
  role: UserRole
): Promise<Harvest[]> {
  assertRoleCanAccessDomain(role, 'finance');
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    pond_id: string;
    cycle_id: string;
    harvest_type: Harvest['harvestType'];
    harvest_date: string;
    species_bn: string;
    fish_count: number;
    total_weight_kg: number;
    avg_weight_g: number;
    price_per_kg: number;
    gross_total: number;
    notes_bn: string;
    closed_cycle: number;
    recorded_by_bn: string;
    sync_status: Harvest['syncStatus'];
    created_at: string;
  }>(
    'SELECT * FROM harvests WHERE farm_id = ? ORDER BY harvest_date DESC, created_at DESC',
    farmId
  );

  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    pondId: r.pond_id,
    cycleId: r.cycle_id,
    harvestType: r.harvest_type,
    harvestDate: r.harvest_date,
    speciesBn: r.species_bn,
    fishCount: r.fish_count,
    totalWeightKg: r.total_weight_kg,
    avgWeightG: r.avg_weight_g,
    pricePerKg: r.price_per_kg,
    grossTotal: r.gross_total,
    notesBn: r.notes_bn,
    closedCycle: Boolean(r.closed_cycle),
    recordedByBn: r.recorded_by_bn,
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  }));
}

export async function listPaymentsBySale(
  db: SqlExecutor,
  saleId: string,
  role: UserRole
): Promise<Payment[]> {
  assertRoleCanAccessDomain(role, 'finance');
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    sale_id: string;
    amount: number;
    currency: 'BDT';
    payment_date: string;
    method: Payment['method'];
    reference_no: string;
    notes_bn: string;
    recorded_by_bn: string;
    voided: number;
    sync_status: Payment['syncStatus'];
    created_at: string;
  }>(
    'SELECT * FROM payments WHERE sale_id = ? ORDER BY payment_date DESC, created_at DESC',
    saleId
  );

  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    saleId: r.sale_id,
    amount: r.amount,
    currency: r.currency,
    paymentDate: r.payment_date,
    method: r.method,
    referenceNo: r.reference_no,
    notesBn: r.notes_bn,
    recordedByBn: r.recorded_by_bn,
    voided: Boolean(r.voided),
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  }));
}

export async function listPaymentsByFarm(
  db: SqlExecutor,
  farmId: string,
  role: UserRole
): Promise<Payment[]> {
  assertRoleCanAccessDomain(role, 'finance');
  const rows = await db.getAllAsync<{
    id: string;
    farm_id: string;
    sale_id: string;
    amount: number;
    currency: 'BDT';
    payment_date: string;
    method: Payment['method'];
    reference_no: string;
    notes_bn: string;
    recorded_by_bn: string;
    voided: number;
    sync_status: Payment['syncStatus'];
    created_at: string;
  }>(
    'SELECT * FROM payments WHERE farm_id = ? ORDER BY payment_date DESC, created_at DESC',
    farmId
  );

  return rows.map((r) => ({
    id: r.id,
    farmId: r.farm_id,
    saleId: r.sale_id,
    amount: r.amount,
    currency: r.currency,
    paymentDate: r.payment_date,
    method: r.method,
    referenceNo: r.reference_no,
    notesBn: r.notes_bn,
    recordedByBn: r.recorded_by_bn,
    voided: Boolean(r.voided),
    syncStatus: r.sync_status,
    createdAt: r.created_at,
  }));
}

export async function recordExpense(
  db: SqlExecutor,
  role: UserRole,
  rawInput: unknown
): Promise<Expense> {
  assertRoleCanAccessDomain(role, 'finance');
  const parsed = ExpenseCreateSchema.parse(rawInput);
  const id = generateLocalId('ex');
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO expenses (
         id, farm_id, pond_id, cycle_id, category_bn, amount, currency,
         expense_date, payment_date, supplier_bn, payment_status,
         is_inventory_purchase, receipt_uri, notes_bn, created_by_id,
         created_by_bn, voided, version, sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'BDT', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, 'PENDING', ?)`,
      id,
      parsed.farmId,
      parsed.pondId,
      parsed.cycleId,
      parsed.categoryBn,
      parsed.amount,
      parsed.expenseDate,
      parsed.paymentDate,
      parsed.supplierBn,
      parsed.paymentStatus,
      parsed.isInventoryPurchase ? 1 : 0,
      parsed.receiptUri,
      parsed.notesBn,
      parsed.createdById,
      parsed.createdByBn,
      now
    );

    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn, reason_bn, created_at
       ) VALUES (?, ?, 'EXPENSE', ?, 'নতুন খরচ নথিভুক্ত', ?, ?, ?, ?)`,
      generateLocalId('au'),
      parsed.farmId,
      id,
      parsed.createdById,
      parsed.createdByBn,
      parsed.categoryBn,
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'EXPENSE',
      entityId: id,
      operation: 'CREATE',
      payload: { ...parsed, id, createdAt: now },
      baseVersion: 1,
    });
  });

  const saved = await db.getFirstAsync<ExpenseRow>(
    'SELECT * FROM expenses WHERE id = ?',
    id
  );
  return mapExpenseRow(saved!);
}

/**
 * Audit-preserving expense correction / edit: logs both previous & updated snapshots into audit_events.
 */
export async function updateExpense(
  db: SqlExecutor,
  role: UserRole,
  expenseId: string,
  rawInput: unknown
): Promise<Expense> {
  assertRoleCanAccessDomain(role, 'finance');
  const parsed = ExpenseUpdateSchema.parse(rawInput);
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<ExpenseRow>(
      'SELECT * FROM expenses WHERE id = ?',
      expenseId
    );
    if (!existing) {
      throw new Error(`Expense not found: ${expenseId}`);
    }
    if (existing.voided) {
      throw new Error('বাতিলকৃত খরচ সরাসরি সম্পাদনা করা যাবে না; নতুন সংশোধিত এন্ট্রি দিন');
    }

    await db.runAsync(
      `UPDATE expenses
       SET pond_id = ?, cycle_id = ?, category_bn = ?, amount = ?,
           expense_date = ?, payment_date = ?, supplier_bn = ?,
           payment_status = ?, receipt_uri = ?, notes_bn = ?,
           version = version + 1, sync_status = 'PENDING'
       WHERE id = ?`,
      parsed.pondId,
      parsed.cycleId,
      parsed.categoryBn,
      parsed.amount,
      parsed.expenseDate,
      parsed.paymentDate,
      parsed.supplierBn,
      parsed.paymentStatus,
      parsed.receiptUri,
      parsed.notesBn,
      expenseId
    );

    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn,
         reason_bn, previous_json, next_json, created_at
       ) VALUES (?, ?, 'EXPENSE', ?, 'খরচ সংশোধন ও হালনাগাদ', ?, ?, ?, ?, ?, ?)`,
      generateLocalId('au'),
      existing.farm_id,
      expenseId,
      parsed.actorId,
      parsed.actorNameBn,
      parsed.correctionReasonBn,
      JSON.stringify(existing),
      JSON.stringify({
        categoryBn: parsed.categoryBn,
        amount: parsed.amount,
        expenseDate: parsed.expenseDate,
        paymentStatus: parsed.paymentStatus,
        supplierBn: parsed.supplierBn,
      }),
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'EXPENSE',
      entityId: expenseId,
      operation: 'UPDATE',
      payload: { ...parsed, expenseId, updatedAt: now },
      baseVersion: existing.version,
    });
  });

  const updated = await db.getFirstAsync<ExpenseRow>(
    'SELECT * FROM expenses WHERE id = ?',
    expenseId
  );
  return mapExpenseRow(updated!);
}

/**
 * Immutable financial ledger rule: NEVER delete financial rows; mark voided=1 + AuditEvent + Outbox.
 */
export async function voidExpense(
  db: SqlExecutor,
  role: UserRole,
  params: {
    expenseId: string;
    actorId: string;
    actorNameBn: string;
    reasonBn: string;
  }
): Promise<Expense> {
  assertRoleCanAccessDomain(role, 'finance');
  if (!params.reasonBn || params.reasonBn.trim().length < 3) {
    throw new Error('খরচ বাতিলের সুনির্দিষ্ট কারণ লিখুন');
  }
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<ExpenseRow>(
      'SELECT * FROM expenses WHERE id = ?',
      params.expenseId
    );
    if (!existing) {
      throw new Error(`Expense not found: ${params.expenseId}`);
    }
    if (existing.voided) {
      throw new Error('Expense is already voided');
    }

    await db.runAsync(
      `UPDATE expenses
       SET voided = 1,
           voided_at = ?,
           voided_by_bn = ?,
           void_reason_bn = ?,
           version = version + 1,
           sync_status = 'PENDING'
       WHERE id = ?`,
      now,
      params.actorNameBn,
      params.reasonBn.trim(),
      params.expenseId
    );

    await db.runAsync(
      `INSERT INTO audit_events (
         id, farm_id, entity_type, entity_id, action_bn, actor_id, actor_name_bn,
         reason_bn, previous_json, created_at
       ) VALUES (?, ?, 'EXPENSE', ?, 'খরচ বাতিল (Voided)', ?, ?, ?, ?, ?)`,
      generateLocalId('au'),
      existing.farm_id,
      existing.id,
      params.actorId,
      params.actorNameBn,
      params.reasonBn.trim(),
      JSON.stringify(existing),
      now
    );

    await enqueueSyncOperation(db, {
      entityType: 'EXPENSE',
      entityId: existing.id,
      operation: 'VOID',
      payload: {
        expenseId: existing.id,
        reasonBn: params.reasonBn.trim(),
        actorId: params.actorId,
        voidedAt: now,
      },
      baseVersion: existing.version,
    });
  });

  const updated = await db.getFirstAsync<ExpenseRow>(
    'SELECT * FROM expenses WHERE id = ?',
    params.expenseId
  );
  return mapExpenseRow(updated!);
}

export async function recordHarvestAndSale(
  db: SqlExecutor,
  role: UserRole,
  rawInput: unknown
): Promise<{ harvest: Harvest; sale: Sale; initialPayment: Payment | null }> {
  assertRoleCanAccessDomain(role, 'finance');
  const parsed = HarvestSaleCreateSchema.parse(rawInput);
  const now = new Date().toISOString();

  const harvestId = generateLocalId('hv');
  const saleId = generateLocalId('sale');
  const avgWeightG = Math.round(
    (parsed.totalWeightKg * 1000) / parsed.fishCount
  );
  const grossAmount =
    Math.round(parsed.totalWeightKg * parsed.pricePerKg * 100) / 100;
  const netTotal = Math.max(
    0,
    Math.round((grossAmount - parsed.deductions) * 100) / 100
  );
  const receivedAmount = Math.min(netTotal, parsed.initialPaymentAmount);
  const dueAmount = Math.max(0, Math.round((netTotal - receivedAmount) * 100) / 100);
  const closedCycle =
    parsed.harvestType === 'FINAL' && parsed.closeCycleOnFinal;
  let initialPayment: Payment | null = null;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO harvests (
         id, farm_id, pond_id, cycle_id, harvest_type, harvest_date,
         species_bn, fish_count, total_weight_kg, avg_weight_g, price_per_kg,
         gross_total, notes_bn, closed_cycle, recorded_by_bn, sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
      harvestId,
      parsed.farmId,
      parsed.pondId,
      parsed.cycleId,
      parsed.harvestType,
      parsed.harvestDate,
      parsed.speciesBn,
      parsed.fishCount,
      parsed.totalWeightKg,
      avgWeightG,
      parsed.pricePerKg,
      grossAmount,
      parsed.notesBn,
      closedCycle ? 1 : 0,
      parsed.recordedByBn,
      now
    );

    await db.runAsync(
      `INSERT INTO sales (
         id, farm_id, pond_id, cycle_id, harvest_id, buyer_name_bn, buyer_phone,
         species_bn, fish_count, weight_kg, price_per_kg, gross_amount,
         deductions, net_total, received_amount, due_amount, sale_date, due_date,
         notes_bn, voided, version, sync_status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, 'PENDING', ?)`,
      saleId,
      parsed.farmId,
      parsed.pondId,
      parsed.cycleId,
      harvestId,
      parsed.buyerNameBn,
      parsed.buyerPhone,
      parsed.speciesBn,
      parsed.fishCount,
      parsed.totalWeightKg,
      parsed.pricePerKg,
      grossAmount,
      parsed.deductions,
      netTotal,
      receivedAmount,
      dueAmount,
      parsed.harvestDate,
      parsed.dueDate,
      parsed.notesBn,
      now
    );

    if (receivedAmount > 0) {
      const payId = generateLocalId('pay');
      await db.runAsync(
        `INSERT INTO payments (
           id, farm_id, sale_id, amount, currency, payment_date, method,
           reference_no, notes_bn, recorded_by_bn, voided, sync_status, created_at
         ) VALUES (?, ?, ?, ?, 'BDT', ?, ?, ?, 'প্রাথমিক বিক্রয় জমা', ?, 0, 'PENDING', ?)`,
        payId,
        parsed.farmId,
        saleId,
        receivedAmount,
        parsed.harvestDate,
        parsed.paymentMethod,
        parsed.referenceNo,
        parsed.recordedByBn,
        now
      );
      initialPayment = {
        id: payId,
        farmId: parsed.farmId,
        saleId,
        amount: receivedAmount,
        currency: 'BDT',
        paymentDate: parsed.harvestDate,
        method: parsed.paymentMethod,
        referenceNo: parsed.referenceNo,
        notesBn: 'প্রাথমিক বিক্রয় জমা',
        recordedByBn: parsed.recordedByBn,
        voided: false,
        syncStatus: 'PENDING',
        createdAt: now,
      };
    }

    if (closedCycle) {
      await db.runAsync(
        "UPDATE culture_cycles SET status = 'CLOSED', actual_end_date = ?, version = version + 1, sync_status = 'PENDING', updated_at = ? WHERE id = ?",
        parsed.harvestDate,
        now,
        parsed.cycleId
      );
    }

    await enqueueSyncOperation(db, {
      entityType: 'HARVEST_AND_SALE',
      entityId: saleId,
      operation: 'CREATE',
      payload: { ...parsed, harvestId, saleId, netTotal, closedCycle, createdAt: now },
      baseVersion: 1,
    });
  });

  const savedSale = await db.getFirstAsync<SaleRow>(
    'SELECT * FROM sales WHERE id = ?',
    saleId
  );

  return {
    harvest: {
      id: harvestId,
      farmId: parsed.farmId,
      pondId: parsed.pondId,
      cycleId: parsed.cycleId,
      harvestType: parsed.harvestType,
      harvestDate: parsed.harvestDate,
      speciesBn: parsed.speciesBn,
      fishCount: parsed.fishCount,
      totalWeightKg: parsed.totalWeightKg,
      avgWeightG,
      pricePerKg: parsed.pricePerKg,
      grossTotal: grossAmount,
      notesBn: parsed.notesBn,
      closedCycle,
      recordedByBn: parsed.recordedByBn,
      syncStatus: 'PENDING',
      createdAt: now,
    },
    sale: mapSaleRow(savedSale!),
    initialPayment,
  };
}

export async function recordSalePayment(
  db: SqlExecutor,
  role: UserRole,
  rawInput: unknown
): Promise<{ payment: Payment; updatedSale: Sale }> {
  assertRoleCanAccessDomain(role, 'finance');
  const parsed = PaymentRecordSchema.parse(rawInput);
  const id = generateLocalId('pay');
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const sale = await db.getFirstAsync<SaleRow>(
      'SELECT * FROM sales WHERE id = ?',
      parsed.saleId
    );
    if (!sale) {
      throw new Error(`Sale not found: ${parsed.saleId}`);
    }

    await db.runAsync(
      `INSERT INTO payments (
         id, farm_id, sale_id, amount, currency, payment_date, method,
         reference_no, notes_bn, recorded_by_bn, voided, sync_status, created_at
       ) VALUES (?, ?, ?, ?, 'BDT', ?, ?, ?, ?, ?, 0, 'PENDING', ?)`,
      id,
      parsed.farmId,
      parsed.saleId,
      parsed.amount,
      parsed.paymentDate,
      parsed.method,
      parsed.referenceNo,
      parsed.notesBn,
      parsed.recordedByBn,
      now
    );

    const allPayments = await db.getAllAsync<{ amount: number; voided: number }>(
      'SELECT amount, voided FROM payments WHERE sale_id = ?',
      parsed.saleId
    );

    const { receivedAmount, dueAmount } = recalculateSalePaymentState(
      sale.net_total,
      allPayments.map((p) => ({ amount: p.amount, voided: Boolean(p.voided) }))
    );

    await db.runAsync(
      `UPDATE sales
       SET received_amount = ?, due_amount = ?, version = version + 1, sync_status = 'PENDING'
       WHERE id = ?`,
      receivedAmount,
      dueAmount,
      parsed.saleId
    );

    await enqueueSyncOperation(db, {
      entityType: 'PAYMENT',
      entityId: id,
      operation: 'CREATE',
      payload: { ...parsed, id, createdAt: now },
      baseVersion: sale.version,
    });
  });

  const updatedSale = await db.getFirstAsync<SaleRow>(
    'SELECT * FROM sales WHERE id = ?',
    parsed.saleId
  );

  return {
    payment: {
      id,
      farmId: parsed.farmId,
      saleId: parsed.saleId,
      amount: parsed.amount,
      currency: 'BDT',
      paymentDate: parsed.paymentDate,
      method: parsed.method,
      referenceNo: parsed.referenceNo,
      notesBn: parsed.notesBn,
      recordedByBn: parsed.recordedByBn,
      voided: false,
      syncStatus: 'PENDING',
      createdAt: now,
    },
    updatedSale: mapSaleRow(updatedSale!),
  };
}

export async function getFarmFinancialSummary(
  db: SqlExecutor,
  farmId: string,
  role: UserRole
): Promise<FinancialSummary> {
  assertRoleCanAccessDomain(role, 'finance');
  const [sales, expenses, feedLogs] = await Promise.all([
    listSalesByFarm(db, farmId, role),
    listExpensesByFarm(db, farmId, role),
    listFeedLogsByFarm(db, farmId),
  ]);
  return calcFinancialSummary({ sales, expenses, feedLogs });
}

export async function getFarmFilteredFinancialReport(
  db: SqlExecutor,
  params: {
    farmId: string;
    role: UserRole;
    period: ReportPeriodKey;
    pondId?: string | null;
    cycleId?: string | null;
    startDate?: string;
    endDate?: string;
    referenceDate?: string;
  }
): Promise<FilteredFinancialReport> {
  assertRoleCanAccessDomain(params.role, 'finance');
  const [sales, expenses, feedLogs, harvests] = await Promise.all([
    listSalesByFarm(db, params.farmId, params.role),
    listExpensesByFarm(db, params.farmId, params.role),
    listFeedLogsByFarm(db, params.farmId),
    listHarvestsByFarm(db, params.farmId, params.role),
  ]);
  return computeFilteredFinancialReport({
    sales,
    expenses,
    feedLogs,
    harvests,
    period: params.period,
    pondId: params.pondId,
    cycleId: params.cycleId,
    startDate: params.startDate,
    endDate: params.endDate,
    referenceDate: params.referenceDate,
  });
}
