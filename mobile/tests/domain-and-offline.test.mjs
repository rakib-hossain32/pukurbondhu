import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import {
  CURRENT_SCHEMA_VERSION,
  exportLocalDatabaseBackup,
  initializeDatabase,
  restoreLocalDatabaseBackup,
  runSchemaMigrations,
} from '../src/database/client.ts';
import {
  calcAdjustedBiomassGainKg,
  calcApparentFCR,
  calcEstimatedStandingBiomassDetailed,
  calcEstimatedStandingBiomassKg,
  calcEstimatedSurvivingCount,
  calcFinancialSummary,
  calcInitialBiomassKg,
  calcInventoryFromMovements,
  calcSurvivalRatePercent,
  computeCycleProductionSummary,
  computeFilteredFinancialReport,
  convertArea,
  evaluateWaterQualityFlag,
  getFarmScopedPondEntries,
  getPondFilterCounts,
  getVisiblePondEntries,
  recalculateSalePaymentState,
  RolePermissionError,
} from '../src/domain/index.ts';
import {
  adjustFeedInventory,
  archivePond,
  closeCultureCycle,
  createApprovalRequest,
  createCultureCycle,
  createFarm,
  createPond,
  createTask,
  getFarmById,
  getFarmFilteredFinancialReport,
  getFarmFinancialSummary,
  getPondById,
  InsufficientStockError,
  inviteFarmMember,
  listActiveFarms,
  listApprovalsByFarm,
  listAuditEventsByFarm,
  listCyclesByPond,
  listExpensesByFarm,
  listFarmActivityHistory,
  listFarmTeamMembers,
  listFeedLogsByCycle,
  listFeedProducts,
  listFeedPurchasesByFarm,
  listFishTransfersByFarm,
  listGrowthSamplesByCycle,
  listHarvestsByCycle,
  listHarvestsByFarm,
  listInventoryMovements,
  listInventoryMovementsByFarm,
  listMortalityLogsByCycle,
  listNotificationsByFarm,
  listPaymentsByFarm,
  listPaymentsBySale,
  listPondEntriesWithContext,
  listPondsByFarm,
  listSalesByFarm,
  listStockingEventsByCycle,
  listStockingEventsByPond,
  listTasksByFarm,
  listWaterLogsByPond,
  markAllNotificationsRead,
  recordExpense,
  recordFeedPurchase,
  recordFishTransfer,
  recordGrowthSample,
  recordHarvestAndSale,
  recordMortalityLog,
  recordQuickFeeding,
  recordSalePayment,
  recordStockingEvent,
  recordWaterQualityLog,
  resolveApprovalRequest,
  toggleNotificationReadState,
  toggleTaskCompletion,
  undoQuickFeeding,
  updateExpense,
  updateFarm,
  updateMemberInviteStatus,
  updatePond,
  voidExpense,
} from '../src/repositories/index.ts';
import {
  eraseAllLocalAccountData,
  generateVerifiedLocalBackup,
  getExternalIntegrationStatuses,
  resetLocalDemoDatabase,
  restoreVerifiedLocalBackup,
} from '../src/services/integrations.ts';
import {
  evaluateRouteAccess,
} from '../src/features/permissions/route-guards.ts';
import {
  getQuickRecordActions,
  getRolePermissionProfile,
} from '../src/features/permissions/role-permissions.ts';
import {
  loadPersistedSession,
  resolveCascadingContext,
  savePersistedSession,
} from '../src/features/auth/session-persistence.ts';
import {
  computeNextRetryIso,
  computeSyncStatusSnapshot,
  enqueueSyncOperation,
  listDispatchableSyncOperations,
  markSyncConflict,
  markSyncFailed,
  markSyncInFlight,
  markSyncSucceeded,
  resetStaleInFlightOperations,
  resolveSyncConflict,
} from '../src/sync/index.ts';

function createNodeSqliteAdapter(nativeDb) {
  let txDepth = 0;

  return {
    async execAsync(source) {
      nativeDb.exec(source);
    },
    async runAsync(source, ...params) {
      const stmt = nativeDb.prepare(source);
      const res = stmt.run(...params);
      return {
        changes: Number(res.changes),
        lastInsertRowId: Number(res.lastInsertRowid),
      };
    },
    async getFirstAsync(source, ...params) {
      const stmt = nativeDb.prepare(source);
      const row = stmt.get(...params);
      return row ?? null;
    },
    async getAllAsync(source, ...params) {
      const stmt = nativeDb.prepare(source);
      return stmt.all(...params);
    },
    async withTransactionAsync(task) {
      const isOuter = txDepth === 0;
      const sp = `sp_${txDepth}`;
      txDepth += 1;
      nativeDb.exec(isOuter ? 'BEGIN IMMEDIATE;' : `SAVEPOINT ${sp};`);
      try {
        await task();
        nativeDb.exec(isOuter ? 'COMMIT;' : `RELEASE SAVEPOINT ${sp};`);
      } catch (err) {
        nativeDb.exec(isOuter ? 'ROLLBACK;' : `ROLLBACK TO SAVEPOINT ${sp};`);
        throw err;
      } finally {
        txDepth -= 1;
      }
    },
  };
}

async function runCase(name, fn) {
  await fn();
  console.log(`  PASS  ${name}`);
}

export async function runDomainAndOfflineTests() {
  console.log('Running PukurBondhu Native Domain & Offline Data Test Suite...');

  // 1. Land Conversion Tests
  await runCase('1. Area conversions preserve decimal, acre, hectare & custom bigha', () => {
    assert.equal(convertArea(1, 'acre', 'decimal'), 100);
    assert.equal(convertArea(1, 'bigha', 'decimal', 33), 33);
    assert.equal(convertArea(1, 'bigha', 'decimal', 52), 52);
    assert.equal(convertArea(247.105, 'decimal', 'hectare'), 1);
    assert.equal(convertArea(-10, 'decimal', 'acre'), 0);
  });

  // 2. Aquaculture Biomass, Survival, Partial Harvest & FCR Guards
  await runCase('2. Aquaculture formulas compute biomass, partial harvest & insufficient-data guards', () => {
    assert.equal(calcInitialBiomassKg(4500, 20, 'g'), 90);
    assert.equal(calcInitialBiomassKg(100, 0.25, 'kg'), 25);

    const surviving = calcEstimatedSurvivingCount({
      stocked: 4500,
      transferIn: 500,
      mortality: 120,
      liveHarvest: 820,
      transferOut: 60,
    });
    assert.equal(surviving, 4000);

    const survRate = calcSurvivalRatePercent({
      survivingCount: surviving,
      totalEntryCount: 5000,
    });
    assert.equal(survRate.value, 80);
    assert.equal(survRate.isEstimated, true);
    assert.equal(survRate.status, 'ESTIMATED');

    const emptyRate = calcSurvivalRatePercent({ survivingCount: 0, totalEntryCount: 0 });
    assert.equal(emptyRate.value, null);
    assert.equal(emptyRate.status, 'INSUFFICIENT_DATA');

    const standing = calcEstimatedStandingBiomassKg(4000, 420);
    assert.equal(standing, 1680);

    const missingGrowth = calcEstimatedStandingBiomassDetailed(4000, null);
    assert.equal(missingGrowth.value, null);
    assert.equal(missingGrowth.status, 'INSUFFICIENT_DATA');

    const gain = calcAdjustedBiomassGainKg({
      liveHarvestKg: 980,
      closingStandingKg: 1680,
      mortalityKg: 15,
      transferOutKg: 10,
      initialStockedKg: 90,
      transferInKg: 12.5,
    });
    assert.equal(gain, 2582.5);

    const fcr = calcApparentFCR(3100, gain);
    assert.equal(fcr.value, 1.2);
    assert.equal(fcr.status, 'ESTIMATED');
    assert.equal(fcr.isEstimated, true);

    const badFcrZeroFeed = calcApparentFCR(0, gain);
    assert.equal(badFcrZeroFeed.status, 'INSUFFICIENT_DATA');
    assert.equal(badFcrZeroFeed.value, null);

    const badFcrNegativeGain = calcApparentFCR(200, -10);
    assert.equal(badFcrNegativeGain.status, 'INSUFFICIENT_DATA');
    assert.equal(badFcrNegativeGain.value, null);

    assert.equal(evaluateWaterQualityFlag({ dissolvedOxygenMgL: 5.6 }), 'normal');
    assert.equal(evaluateWaterQualityFlag({ dissolvedOxygenMgL: 3.9 }), 'warning');
    assert.equal(evaluateWaterQualityFlag({ dissolvedOxygenMgL: 2.5 }), 'critical');
  });

  // 3. Cycle Summary with Partial Harvest vs Missing Growth Guard
  await runCase('3. Cycle summary tracks partial harvest & blocks fabricated standing biomass', () => {
    const now = '2026-12-17T00:00:00.000Z';
    const summary = computeCycleProductionSummary({
      stockingEvents: [
        {
          id: 'se-1',
          farmId: 'farm-1',
          pondId: 'pond-1',
          cycleId: 'cycle-1',
          speciesId: 'sp-pangas',
          speciesBn: 'পাঙ্গাস',
          hatcheryBn: 'ব্রহ্মপুত্র',
          stockingDate: '2026-07-05',
          fingerlingCount: 2500,
          avgInitialWeight: 18,
          weightUnit: 'g',
          avgInitialWeightG: 18,
          initialBiomassKg: 45,
          unitPrice: 7.5,
          totalCost: 18750,
          receiptUri: null,
          notesBn: '',
          syncStatus: 'SYNCED',
          createdAt: now,
        },
        {
          id: 'se-2',
          farmId: 'farm-1',
          pondId: 'pond-1',
          cycleId: 'cycle-1',
          speciesId: 'sp-pangas',
          speciesBn: 'পাঙ্গাস',
          hatcheryBn: 'ত্রিশাল',
          stockingDate: '2026-07-12',
          fingerlingCount: 2000,
          avgInitialWeight: 20,
          weightUnit: 'g',
          avgInitialWeightG: 20,
          initialBiomassKg: 40,
          unitPrice: 8,
          totalCost: 16000,
          receiptUri: null,
          notesBn: '',
          syncStatus: 'SYNCED',
          createdAt: now,
        },
      ],
      transfersIn: [],
      transfersOut: [],
      mortalityLogs: [
        {
          id: 'ml-1',
          farmId: 'farm-1',
          pondId: 'pond-1',
          cycleId: 'cycle-1',
          recordedDate: '2026-11-10',
          recordedTime: '08:00',
          speciesBn: 'পাঙ্গাস',
          mortalityCount: 80,
          estimatedWeightKg: 12,
          symptomsBn: '',
          fishBehaviourBn: '',
          actionTakenBn: '',
          consultedOfficer: false,
          nonDiagnosticDisclaimerAccepted: true,
          photoUri: null,
          recordedByBn: 'রাশেদুল',
          syncStatus: 'SYNCED',
          createdAt: now,
        },
      ],
      harvests: [
        {
          id: 'hv-1',
          farmId: 'farm-1',
          pondId: 'pond-1',
          cycleId: 'cycle-1',
          harvestType: 'PARTIAL',
          harvestDate: '2026-12-14',
          speciesBn: 'পাঙ্গাস',
          fishCount: 820,
          totalWeightKg: 980,
          avgWeightG: 1195,
          pricePerKg: 195,
          grossTotal: 191100,
          notesBn: '',
          closedCycle: false,
          recordedByBn: 'আতিকুর',
          syncStatus: 'SYNCED',
          createdAt: now,
        },
      ],
      feedLogs: [
        {
          id: 'fl-1',
          farmId: 'farm-1',
          pondId: 'pond-1',
          cycleId: 'cycle-1',
          feedProductId: 'feed-1',
          feedNameSnapshotBn: 'মেগা ফিড',
          feedBrandSnapshotBn: 'মেগা',
          feedCategorySnapshotBn: 'গ্রোয়ার',
          feedDate: '2026-12-14',
          feedTime: '07:30',
          feedingSession: 'morning',
          quantityKg: 2800,
          costSnapshot: 190400,
          recordedById: 'm-3',
          recordedByBn: 'রাশেদুল',
          overrideReasonBn: null,
          notesBn: '',
          syncStatus: 'SYNCED',
          createdAt: now,
        },
      ],
      latestGrowthSample: null,
    });

    assert.equal(summary.totalStockedCount, 4500);
    assert.equal(summary.estimatedSurvivingCount, 3600);
    assert.equal(summary.partialHarvestKg, 980);
    assert.equal(summary.standingBiomass.status, 'INSUFFICIENT_DATA');
    assert.equal(summary.apparentFCR.status, 'INSUFFICIENT_DATA');
  });

  // 4. Financial Anti-Double-Counting & Separation
  await runCase('4. Financial summary prevents feed double-count and separates Cash vs Revenue vs Due', () => {
    const now = '2026-12-17T00:00:00.000Z';
    const fin = calcFinancialSummary({
      sales: [
        {
          id: 's1',
          farmId: 'farm-1',
          pondId: 'pond-1',
          cycleId: 'cycle-1',
          harvestId: 'hv-1',
          buyerNameBn: 'আড়ৎ',
          buyerPhone: '',
          speciesBn: 'পাঙ্গাস',
          fishCount: 820,
          weightKg: 980,
          pricePerKg: 195,
          grossAmount: 191100,
          deductions: 6100,
          netTotal: 185000,
          receivedAmount: 145000,
          dueAmount: 40000,
          saleDate: '2026-12-14',
          dueDate: null,
          notesBn: '',
          voided: false,
          version: 1,
          syncStatus: 'SYNCED',
          createdAt: now,
        },
      ],
      expenses: [
        {
          id: 'ex-feed-purchase',
          farmId: 'farm-1',
          pondId: null,
          cycleId: null,
          categoryBn: 'ফিড ক্রয়',
          amount: 72000,
          currency: 'BDT',
          expenseDate: '2026-12-04',
          paymentDate: '2026-12-04',
          supplierBn: 'অ্যাগ্রো',
          paymentStatus: 'paid',
          isInventoryPurchase: true,
          receiptUri: null,
          notesBn: '',
          createdById: 'u1',
          createdByBn: 'সালমা',
          voided: false,
          voidedAt: null,
          voidedByBn: null,
          voidReasonBn: null,
          version: 1,
          syncStatus: 'SYNCED',
          createdAt: now,
        },
        {
          id: 'ex-labor',
          farmId: 'farm-1',
          pondId: 'pond-1',
          cycleId: null,
          categoryBn: 'মজুরি',
          amount: 16000,
          currency: 'BDT',
          expenseDate: '2026-12-05',
          paymentDate: '2026-12-05',
          supplierBn: '',
          paymentStatus: 'paid',
          isInventoryPurchase: false,
          receiptUri: null,
          notesBn: '',
          createdById: 'u1',
          createdByBn: 'সালমা',
          voided: false,
          voidedAt: null,
          voidedByBn: null,
          voidReasonBn: null,
          version: 1,
          syncStatus: 'SYNCED',
          createdAt: now,
        },
        {
          id: 'ex-voided',
          farmId: 'farm-1',
          pondId: 'pond-1',
          cycleId: null,
          categoryBn: 'ভুল এন্ট্রি',
          amount: 99999,
          currency: 'BDT',
          expenseDate: '2026-12-06',
          paymentDate: null,
          supplierBn: '',
          paymentStatus: 'due',
          isInventoryPurchase: false,
          receiptUri: null,
          notesBn: '',
          createdById: 'u1',
          createdByBn: 'সালমা',
          voided: true,
          voidedAt: now,
          voidedByBn: 'সালমা',
          voidReasonBn: 'ডুপ্লিকেট',
          version: 2,
          syncStatus: 'SYNCED',
          createdAt: now,
        },
      ],
      feedLogs: [
        {
          id: 'fl-1',
          farmId: 'farm-1',
          pondId: 'pond-1',
          cycleId: 'cycle-1',
          feedProductId: 'feed-1',
          feedNameSnapshotBn: 'মেগা',
          feedBrandSnapshotBn: '',
          feedCategorySnapshotBn: '',
          feedDate: '2026-12-10',
          feedTime: '07:30',
          feedingSession: 'morning',
          quantityKg: 100,
          costSnapshot: 6800,
          recordedById: 'u1',
          recordedByBn: 'রাশেদুল',
          overrideReasonBn: null,
          notesBn: '',
          syncStatus: 'SYNCED',
          createdAt: now,
        },
      ],
    });

    assert.equal(fin.totalRevenue, 185000);
    assert.equal(fin.cashReceived, 145000);
    assert.equal(fin.totalReceivable, 40000);
    assert.equal(fin.nonFeedPurchaseExpenses, 16000);
    assert.equal(fin.feedConsumedCost, 6800);
    assert.equal(fin.totalOperatingExpenses, 22800);
    assert.equal(fin.totalCashExpensesPaid, 88000);
    assert.equal(fin.estimatedOperatingProfit, 162200);
    assert.equal(fin.isEstimated, true);
  });

  // 5. Real SQLite Engine: Migrations (v1 -> v3), Indexes
  await runCase('5. Real SQLite migrations preserve v1 data -> v3 and create all relational indexes', async () => {
    const rawDb = new DatabaseSync(':memory:');
    const db = createNodeSqliteAdapter(rawDb);

    await db.execAsync(`
      CREATE TABLE farms (id TEXT PRIMARY KEY NOT NULL, name_bn TEXT NOT NULL, name_en TEXT NOT NULL, district_bn TEXT NOT NULL, upazila_bn TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ACTIVE', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE ponds (id TEXT PRIMARY KEY NOT NULL, farm_id TEXT NOT NULL, name_bn TEXT NOT NULL, name_en TEXT NOT NULL, area_value REAL NOT NULL, area_unit TEXT NOT NULL DEFAULT 'decimal', area_decimal REAL NOT NULL, status TEXT NOT NULL DEFAULT 'ACTIVE');
      CREATE TABLE culture_cycles (id TEXT PRIMARY KEY NOT NULL, pond_id TEXT NOT NULL, name_bn TEXT NOT NULL, start_date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ACTIVE');
      CREATE TABLE sync_outbox (id TEXT PRIMARY KEY NOT NULL, client_mutation_id TEXT NOT NULL UNIQUE, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, operation TEXT NOT NULL, payload_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'PENDING', attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT, created_at TEXT NOT NULL);
      INSERT INTO farms VALUES ('legacy-farm', 'পুরাতন খামার', 'Legacy Farm', 'বগুড়া', 'শেরপুর', 'ACTIVE', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z');
      PRAGMA user_version = 1;
    `);

    const migratedTo = await runSchemaMigrations(db, { enableDemoSeed: true });
    assert.equal(migratedTo, CURRENT_SCHEMA_VERSION);

    const farms = await listActiveFarms(db);
    assert.ok(farms.some((f) => f.id === 'legacy-farm'));
    assert.ok(farms.some((f) => f.id === 'farm-1'));

    const indexes = await db.getAllAsync(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%'"
    );
    assert.ok(indexes.length >= 18);
    rawDb.close();
  });

  // 6. Full Offline Lifecycle in SQLite: Atomic Feeding, Insufficient Stock Guard, Purchase, Adjustment
  await runCase('6. Atomic quick feeding updates inventory movements, prevents stock negative, & rolls back invalid input', async () => {
    const rawDb = new DatabaseSync(':memory:');
    const db = createNodeSqliteAdapter(rawDb);
    await initializeDatabase(db);

    const productsBefore = await listFeedProducts(db, 'farm-1');
    const mega = productsBefore.find((p) => p.id === 'feed-1');
    assert.equal(mega.remainingKg, 180);

    const res1 = await recordQuickFeeding(db, {
      farmId: 'farm-1',
      pondId: 'pond-1',
      cycleId: 'cycle-1',
      feedProductId: 'feed-1',
      feedDate: '2026-12-17',
      feedTime: '08:00',
      feedingSession: 'morning',
      quantityKg: 20,
      recordedById: 'm-3',
      recordedByBn: 'রাশেদুল ইসলাম',
    });
    assert.equal(res1.updatedProduct.remainingKg, 160);
    assert.equal(res1.feedLog.costSnapshot, 1360);

    await assert.rejects(
      () =>
        recordQuickFeeding(db, {
          farmId: 'farm-1',
          pondId: 'pond-1',
          cycleId: 'cycle-1',
          feedProductId: 'feed-1',
          feedDate: '2026-12-17',
          quantityKg: 500,
          recordedById: 'm-3',
          recordedByBn: 'রাশেদুল ইসলাম',
        }),
      InsufficientStockError
    );

    const afterReject = (await listFeedProducts(db, 'farm-1')).find((p) => p.id === 'feed-1');
    assert.equal(afterReject.remainingKg, 160);

    await recordFeedPurchase(db, {
      farmId: 'farm-1',
      feedProductId: 'feed-1',
      supplierBn: 'ত্রিশাল ফিড',
      purchaseDate: '2026-12-17',
      quantityKg: 200,
      unitCost: 68,
      paymentStatus: 'paid',
      actorId: 'u1',
      actorNameBn: 'সালমা আক্তার',
    });

    const adjusted = await adjustFeedInventory(db, {
      farmId: 'farm-1',
      feedProductId: 'feed-1',
      quantityDeltaKg: -10,
      reasonBn: 'বস্তা ভিজে নষ্ট হয়েছে',
      actorId: 'm-2',
      actorNameBn: 'করিম উদ্দিন',
      movementDate: '2026-12-17',
    });
    assert.equal(adjusted.remainingKg, 350);

    const movements = await listInventoryMovements(db, 'feed-1');
    assert.equal(movements.length, 3);
    const mvAgg = calcInventoryFromMovements(movements);
    assert.equal(mvAgg.purchased, 200);
    assert.equal(mvAgg.consumed, 20);
    assert.equal(mvAgg.adjusted, -10);

    rawDb.close();
  });

  // 7. Partial Harvest, Cycle Close, Payments, Immutable Void & Worker Role Privacy
  await runCase('7. Partial & Final harvest, partial payments, immutable expense void & Worker isolation', async () => {
    const rawDb = new DatabaseSync(':memory:');
    const db = createNodeSqliteAdapter(rawDb);
    await initializeDatabase(db);

    const initialHarvestCount = (await listHarvestsByCycle(db, 'cycle-1')).length;
    await recordStockingEvent(db, {
      farmId: 'farm-1',
      pondId: 'pond-1',
      cycleId: 'cycle-1',
      speciesBn: 'পাঙ্গাস',
      hatcheryBn: 'ব্রহ্মপুত্র হ্যাচারি',
      stockingDate: '2026-07-05',
      fingerlingCount: 3000,
      avgInitialWeight: 20,
      weightUnit: 'g',
      unitPrice: 8,
    });
    const wl = await recordWaterQualityLog(db, {
      farmId: 'farm-1',
      pondId: 'pond-2',
      cycleId: 'cycle-2',
      measuredAt: '2026-12-17T10:00:00Z',
      dissolvedOxygenMgL: 3.9,
      ph: 8.2,
      recordedByBn: 'করিম উদ্দিন',
    });
    assert.equal(wl.flagStatus, 'warning');

    await recordMortalityLog(db, {
      farmId: 'farm-1',
      pondId: 'pond-1',
      cycleId: 'cycle-1',
      recordedDate: '2026-12-12',
      speciesBn: 'পাঙ্গাস',
      mortalityCount: 25,
      estimatedWeightKg: 8,
      recordedByBn: 'রাশেদুল ইসলাম',
    });
    const gs = await recordGrowthSample(db, {
      farmId: 'farm-1',
      pondId: 'pond-1',
      cycleId: 'cycle-1',
      sampleDate: '2026-12-15',
      sampleCount: 30,
      totalSampleWeightKg: 15,
      recordedByBn: 'করিম উদ্দিন',
    });
    assert.equal(gs.avgWeightG, 500);

    const { sale } = await recordHarvestAndSale(db, 'owner', {
      farmId: 'farm-1',
      pondId: 'pond-1',
      cycleId: 'cycle-1',
      harvestType: 'PARTIAL',
      harvestDate: '2026-12-16',
      speciesBn: 'পাঙ্গাস',
      fishCount: 800,
      totalWeightKg: 800,
      pricePerKg: 200,
      deductions: 10000,
      buyerNameBn: 'হাজী আড়ৎ',
      initialPaymentAmount: 100000,
      paymentMethod: 'cash',
      recordedById: 'u1',
      recordedByBn: 'আতিকুর',
    });
    assert.equal(sale.netTotal, 150000);
    assert.equal(sale.receivedAmount, 100000);
    assert.equal(sale.dueAmount, 50000);

    const { updatedSale } = await recordSalePayment(db, 'accountant', {
      farmId: 'farm-1',
      saleId: sale.id,
      amount: 25000,
      paymentDate: '2026-12-17',
      method: 'bkash',
      referenceNo: 'BK-9921',
      recordedById: 'm-4',
      recordedByBn: 'সালমা আক্তার',
    });
    assert.equal(updatedSale.receivedAmount, 125000);
    assert.equal(updatedSale.dueAmount, 25000);

    let cycles = await listCyclesByPond(db, 'pond-1');
    assert.equal(cycles[0].status, 'ACTIVE');

    await recordHarvestAndSale(db, 'owner', {
      farmId: 'farm-1',
      pondId: 'pond-1',
      cycleId: 'cycle-1',
      harvestType: 'FINAL',
      harvestDate: '2026-12-17',
      speciesBn: 'পাঙ্গাস',
      fishCount: 2100,
      totalWeightKg: 1100,
      pricePerKg: 200,
      deductions: 0,
      buyerNameBn: 'হাজী আড়ৎ',
      closeCycleOnFinal: true,
      recordedById: 'u1',
      recordedByBn: 'আতিকুর',
    });
    cycles = await listCyclesByPond(db, 'pond-1');
    assert.equal(cycles[0].status, 'CLOSED');
    assert.equal((await listHarvestsByCycle(db, 'cycle-1')).length, initialHarvestCount + 2);

    const exp = await recordExpense(db, 'accountant', {
      farmId: 'farm-1',
      categoryBn: 'বিদ্যুৎ বিল',
      amount: 4500,
      expenseDate: '2026-12-17',
      paymentStatus: 'paid',
      createdById: 'm-4',
      createdByBn: 'সালমা আক্তার',
    });
    const voidedExp = await voidExpense(db, 'accountant', {
      expenseId: exp.id,
      actorId: 'm-4',
      actorNameBn: 'সালমা আক্তার',
      reasonBn: 'ভুল মিটার বিল এন্ট্রি হয়েছে',
    });
    assert.equal(voidedExp.voided, true);

    const audits = await listAuditEventsByFarm(db, 'farm-1');
    assert.ok(audits.some((a) => a.entityId === exp.id && a.reasonBn.includes('ভুল')));

    // Worker Privacy Isolation
    const workerPonds = await listPondsByFarm(db, 'farm-1', 'worker', 'm-3');
    assert.deepEqual(
      workerPonds.map((p) => p.id).sort(),
      ['pond-1', 'pond-3']
    );

    await assert.rejects(() => listExpensesByFarm(db, 'farm-1', 'worker'), RolePermissionError);
    await assert.rejects(() => listSalesByFarm(db, 'farm-1', 'worker'), RolePermissionError);
    await assert.rejects(() => getFarmFinancialSummary(db, 'farm-1', 'worker'), RolePermissionError);
    await assert.rejects(
      () =>
        createFarm(db, 'worker', {
          ownerUserId: 'm-3',
          nameBn: 'অবৈধ খামার',
          districtBn: 'ঢাকা',
          upazilaBn: 'সাভার',
        }),
      RolePermissionError
    );

    rawDb.close();
  });

  // 8. Sync Outbox Engine + Backup/Restore
  await runCase('8. Offline outbox idempotency, dependency gating, backoff, conflict resolution, & backup/restore', async () => {
    const rawDb = new DatabaseSync(':memory:');
    const db = createNodeSqliteAdapter(rawDb);
    await initializeDatabase(db);

    const op1 = await enqueueSyncOperation(db, {
      entityType: 'FARM',
      entityId: 'farm-99',
      operation: 'CREATE',
      payload: { nameBn: 'টেস্ট' },
      clientMutationId: 'idem-key-123',
    });
    const op1Dup = await enqueueSyncOperation(db, {
      entityType: 'FARM',
      entityId: 'farm-99',
      operation: 'CREATE',
      payload: { nameBn: 'টেস্ট' },
      clientMutationId: 'idem-key-123',
    });
    assert.equal(op1.id, op1Dup.id);

    const opChild = await enqueueSyncOperation(db, {
      entityType: 'POND',
      entityId: 'pond-99',
      operation: 'CREATE',
      dependsOnId: op1.id,
      payload: { nameBn: 'নতুন পুকুর' },
    });

    let dispatchable = await listDispatchableSyncOperations(db);
    assert.deepEqual(dispatchable.map((d) => d.id), [op1.id]);

    await markSyncInFlight(db, op1.id);
    assert.equal((await computeSyncStatusSnapshot(db, { isOnline: true })).state, 'syncing');
    const recovered = await resetStaleInFlightOperations(db);
    assert.equal(recovered, 1);

    const now = new Date('2026-12-17T10:00:00Z');
    const failedOnce = await markSyncFailed(db, op1.id, {
      errorMessage: '503 Timeout',
      retryable: true,
      now,
    });
    assert.equal(failedOnce.status, 'PENDING');
    assert.equal(failedOnce.attempts, 1);
    assert.equal(failedOnce.nextRetryAt, computeNextRetryIso(1, now));

    await markSyncSucceeded(db, op1.id, {
      syncedAt: '2026-12-17T10:01:00Z',
      pullCursor: 'cur-100',
    });
    dispatchable = await listDispatchableSyncOperations(db);
    assert.deepEqual(dispatchable.map((d) => d.id), [opChild.id]);

    await markSyncConflict(db, opChild.id, {
      serverSnapshot: { nameBn: 'সার্ভার পুকুর নাম', version: 2 },
      errorMessage: 'HTTP 409 Conflict',
    });
    assert.equal((await computeSyncStatusSnapshot(db, { isOnline: true })).state, 'conflict');

    await resolveSyncConflict(db, {
      operationId: opChild.id,
      farmId: 'farm-1',
      strategy: 'KEEP_LOCAL',
      newBaseVersion: 2,
      actorId: 'u1',
      actorNameBn: 'আতিকুর রহমান',
      reasonBn: 'স্থানীয় পরিমাপ নিশ্চিত করা হয়েছে',
    });
    assert.equal((await computeSyncStatusSnapshot(db, { isOnline: true })).conflictCount, 0);

    const snapshot = await exportLocalDatabaseBackup(db);
    assert.equal(snapshot.format, 'pukurbondhu-local-backup-v1');
    assert.ok(snapshot.tableCounts.farms >= 2);
    assert.ok(snapshot.tableCounts.audit_events >= 1);

    const { restoredRows } = await restoreLocalDatabaseBackup(db, snapshot);
    assert.ok(restoredRows > 0);
    assert.equal((await listActiveFarms(db)).length, snapshot.tableCounts.farms);

    rawDb.close();
  });

  // 9. Role Route Guards, Quick Record Sets, Context Cascade & Restart Session Persistence
  await runCase('9. Route guards, role Quick Record actions, context cascade, & restart persistence', async () => {
    // Route access policies across all 4 roles
    assert.equal(evaluateRouteAccess({ routeKey: 'farms/form', role: 'owner' }).allowed, true);
    assert.equal(evaluateRouteAccess({ routeKey: 'farms/form', role: 'manager' }).allowed, false);
    assert.equal(evaluateRouteAccess({ routeKey: 'farms/form', role: 'worker' }).allowed, false);
    assert.equal(evaluateRouteAccess({ routeKey: 'farms/form', role: 'accountant' }).allowed, false);

    assert.equal(evaluateRouteAccess({ routeKey: 'finance/expenses', role: 'owner' }).allowed, true);
    assert.equal(evaluateRouteAccess({ routeKey: 'finance/expenses', role: 'accountant' }).allowed, true);
    assert.equal(evaluateRouteAccess({ routeKey: 'finance/expenses', role: 'manager' }).allowed, false);
    assert.equal(evaluateRouteAccess({ routeKey: 'finance/expenses', role: 'worker' }).allowed, false);

    assert.equal(evaluateRouteAccess({ routeKey: 'operations/feeding', role: 'worker' }).allowed, true);
    assert.equal(evaluateRouteAccess({ routeKey: 'operations/feeding', role: 'accountant' }).allowed, false);

    // Worker assigned-pond guard on dynamic pond detail route
    assert.equal(evaluateRouteAccess({ routeKey: 'ponds/[pondId]', role: 'worker', pondId: 'pond-1' }).allowed, true);
    assert.equal(evaluateRouteAccess({ routeKey: 'ponds/[pondId]', role: 'worker', pondId: 'pond-2' }).allowed, false);

    // Quick Record Actions distinct per role
    assert.equal(getQuickRecordActions('owner').length, 4);
    assert.equal(getQuickRecordActions('manager').length, 4);
    assert.equal(getQuickRecordActions('worker').length, 4);
    assert.equal(getQuickRecordActions('accountant').length, 4);
    assert.equal(getQuickRecordActions('owner')[0].route, '/farms/form');
    assert.equal(getQuickRecordActions('worker')[0].route, '/operations/feeding');
    assert.equal(getQuickRecordActions('accountant')[2].route, '/finance/payments');

    // SQLite Restart Persistence & Context Cascade
    const rawDb = new DatabaseSync(':memory:');
    const db = createNodeSqliteAdapter(rawDb);
    await initializeDatabase(db);

    const workerCtx = await resolveCascadingContext(db, {
      farmId: 'farm-1',
      preferredPondId: 'pond-2', // Outside worker scope -> MUST auto-correct to valid assigned pond-1!
      role: 'worker',
    });
    assert.equal(workerCtx.pondId, 'pond-1');
    assert.equal(workerCtx.cycleId, 'cycle-1');

    await savePersistedSession(db, {
      activeRole: 'accountant',
      isAuthenticated: true,
      hasCompletedOnboarding: true,
      locale: 'en',
      selectedFarmId: 'farm-2',
      selectedPondId: '',
      selectedCycleId: '',
    });

    const restoredSession = await loadPersistedSession(db);
    assert.equal(restoredSession.activeRole, 'accountant');
    assert.equal(restoredSession.isAuthenticated, true);
    assert.equal(restoredSession.hasCompletedOnboarding, true);
    assert.equal(restoredSession.locale, 'en');
    assert.equal(restoredSession.selectedFarmId, 'farm-2');

    rawDb.close();
  });

  // 10. Foundation & Farm Module S05-S08 CRUD, Search/Filter Counts, Cycle Lifecycle & Transfers
  await runCase('10. S05-S08 farm/pond CRUD, filter counts, search, cycle setup/close & stocking/transfers', async () => {
    const rawDb = new DatabaseSync(':memory:');
    const db = createNodeSqliteAdapter(rawDb);
    await initializeDatabase(db);

    // S05: Edit farm + verify non-owner blocked
    const updatedFarm = await updateFarm(db, 'owner', 'farm-1', {
      nameBn: 'রহমান অ্যাকোয়া এস্টেট',
      nameEn: 'Rahman Aqua Estate',
      districtBn: 'ময়মনসিংহ',
      upazilaBn: 'ত্রিশাল',
      addressBn: 'বালিপাড়া রোড, ত্রিশাল',
      coordinates: '24.5812, 90.3941',
      farmTypeBn: 'বাণিজ্যিক মিশ্র ও পাঙ্গাস খামার',
      status: 'ACTIVE',
      imageUri: null,
    });
    assert.equal(updatedFarm.nameBn, 'রহমান অ্যাকোয়া এস্টেট');
    assert.equal(updatedFarm.version, 2);
    const loadedFarm = await getFarmById(db, 'farm-1');
    assert.equal(loadedFarm?.nameEn, 'Rahman Aqua Estate');

    await assert.rejects(
      () =>
        updateFarm(db, 'manager', 'farm-1', {
          nameBn: 'হ্যাকড খামার',
          districtBn: 'ঢাকা',
          upazilaBn: 'সাভার',
          status: 'ACTIVE',
        }),
      (err) => err instanceof RolePermissionError
    );

    // S06A: Seeded pond-1..4 runtime entries -> dynamic counts & Bengali/English search
    const entries = await listPondEntriesWithContext(db, 'farm-1', 'owner', 'm-3', '2026-12-17');
    const scopedOwner = getFarmScopedPondEntries({ entries, farmId: 'farm-1', role: 'owner' });
    const counts = getPondFilterCounts(scopedOwner);
    assert.equal(counts.all, 4);
    assert.equal(counts.active, 3);
    assert.equal(counts.alert, 1); // pond-2 has DO 3.9 warning seeded!
    assert.equal(counts.idle, 1); // pond-4 nursery has no active cycle

    const alertVisible = getVisiblePondEntries({ scopedEntries: scopedOwner, filter: 'alert' });
    assert.equal(alertVisible.length, 1);
    assert.equal(alertVisible[0].pond.id, 'pond-2');

    const enSearch = getVisiblePondEntries({ scopedEntries: scopedOwner, searchQuery: 'tilapia' });
    assert.equal(enSearch.length, 1);
    assert.equal(enSearch[0].pond.id, 'pond-3');

    const bnSearch = getVisiblePondEntries({ scopedEntries: scopedOwner, searchQuery: 'পাঙ্গাস' });
    assert.equal(bnSearch.length, 1);
    assert.equal(bnSearch[0].pond.id, 'pond-1');

    // S06C & S06B: Create, Edit, Area conversion & Archive Pond
    const createdPond = await createPond(db, 'manager', {
      farmId: 'farm-1',
      nameBn: 'পুকুর ০৫ (দক্ষিণ)',
      nameEn: 'Pond 05',
      areaValue: 2,
      areaUnit: 'bigha',
      waterDepthFt: 6.5,
      pondTypeBn: 'মাটির পুকুর (স্থায়ী)',
    });
    assert.equal(createdPond.areaDecimal, 66);

    const editedPond = await updatePond(db, 'owner', createdPond.id, {
      nameBn: 'পুকুর ০৫ (দক্ষিণ-পূর্ব)',
      nameEn: 'Pond 05 East',
      areaValue: 1,
      areaUnit: 'acre',
      waterDepthFt: 7,
      pondTypeBn: 'মাটির পুকুর (স্থায়ী)',
      cultureSystemBn: 'আধা-নিবিড়',
      locationBn: 'পূর্ব কোণ',
      imageUri: null,
    });
    assert.equal(editedPond.areaDecimal, 100);
    assert.equal(editedPond.version, 2);

    // S07: Culture Cycle Setup & Close lifecycle
    const newCycle = await createCultureCycle(db, 'owner', {
      pondId: createdPond.id,
      nameBn: 'জানুয়ারি–জুন ২০২৭',
      cultureMethodBn: 'আধা-নিবিড়',
      speciesIds: ['sp-rui', 'sp-catla'],
      speciesBn: 'রুই ও কাতলা',
      responsibleManagerBn: 'করিম উদ্দিন',
      startDate: '2026-12-17',
      expectedEndDate: '2027-06-15',
    });
    assert.equal(newCycle.status, 'ACTIVE');

    // S08: Multiple Stocking Events + Validation + Fish Transfer
    await recordStockingEvent(db, {
      farmId: 'farm-1',
      pondId: createdPond.id,
      cycleId: newCycle.id,
      speciesBn: 'রুই',
      hatcheryBn: 'যমুনা হ্যাচারি',
      stockingDate: '2026-12-17',
      fingerlingCount: 1500,
      avgInitialWeight: 20,
      weightUnit: 'g',
      unitPrice: 8,
    });
    await recordStockingEvent(db, {
      farmId: 'farm-1',
      pondId: createdPond.id,
      cycleId: newCycle.id,
      speciesBn: 'কাতলা',
      hatcheryBn: 'যমুনা হ্যাচারি',
      stockingDate: '2026-12-17',
      fingerlingCount: 500,
      avgInitialWeight: 0.04,
      weightUnit: 'kg',
      unitPrice: 12,
    });
    const pondStockings = await listStockingEventsByPond(db, createdPond.id);
    assert.equal(pondStockings.length, 2);
    const totalInitBiomass = pondStockings.reduce((s, e) => s + e.initialBiomassKg, 0);
    assert.equal(totalInitBiomass, 50); // 30kg + 20kg

    await recordFishTransfer(db, {
      farmId: 'farm-1',
      fromPondId: createdPond.id,
      toPondId: 'pond-2',
      fromCycleId: newCycle.id,
      toCycleId: 'cycle-2',
      speciesBn: 'রুই',
      transferDate: '2026-12-17',
      fishCount: 200,
      estimatedWeightKg: 8,
      actorNameBn: 'করিম উদ্দিন',
      notesBn: 'স্থানান্তর পরীক্ষা',
    });
    assert.equal((await listFishTransfersByFarm(db, 'farm-1')).length, 2); // 1 seeded + 1 created

    // Reject self-transfer
    await assert.rejects(() =>
      recordFishTransfer(db, {
        farmId: 'farm-1',
        fromPondId: createdPond.id,
        toPondId: createdPond.id,
        fromCycleId: newCycle.id,
        toCycleId: newCycle.id,
        speciesBn: 'রুই',
        transferDate: '2026-12-17',
        fishCount: 50,
        estimatedWeightKg: 2,
        actorNameBn: 'করিম উদ্দিন',
      })
    );

    await closeCultureCycle(db, newCycle.id, '2026-12-17', 'user-local', 'আতিকুর রহমান', 'farm-1');
    const cyclesAfterClose = await listCyclesByPond(db, createdPond.id);
    assert.equal(cyclesAfterClose[0].status, 'CLOSED');

    await archivePond(db, 'owner', createdPond.id, 'user-local', 'আতিকুর রহমান');
    assert.equal((await getPondById(db, createdPond.id))?.status, 'ARCHIVED');
    assert.equal(evaluateRouteAccess({ routeKey: 'ponds/stocking', role: 'worker' }).allowed, false);
    assert.equal(evaluateRouteAccess({ routeKey: 'ponds/stocking', role: 'manager' }).allowed, true);

    rawDb.close();
  });

  // 11. Operations Module (S09-S13): Undo Feed, Farm Inventory Ledger & Low Stock, Thresholds, Health & Growth
  await runCase('11. S09-S13 quick feeding + undo reversal, inventory ledger, water critical threshold, health & growth', async () => {
    const rawDb = new DatabaseSync(':memory:');
    const db = createNodeSqliteAdapter(rawDb);
    await initializeDatabase(db);

    // Verify 3 seeded feeds & Low Stock threshold detection (feed-1 180 < 200, feed-3 32 < 60)
    const feeds = await listFeedProducts(db, 'farm-1');
    assert.equal(feeds.length, 3);
    const lowStock = feeds.filter((f) => f.remainingKg < f.minAlertKg);
    assert.equal(lowStock.length, 2);

    // S09 Quick Feed + Transactional Undo
    const initialCycleFeeds = await listFeedLogsByCycle(db, 'cycle-1');
    const saved = await recordQuickFeeding(db, {
      farmId: 'farm-1',
      pondId: 'pond-1',
      cycleId: 'cycle-1',
      feedProductId: 'feed-2',
      feedDate: '2026-12-17',
      feedTime: '11:00',
      feedingSession: 'noon',
      quantityKg: 15,
      recordedById: 'm-3',
      recordedByBn: 'রাশেদুল ইসলাম',
      notesBn: 'দুপুরের অতিরিক্ত পরীক্ষা',
    });
    assert.equal(saved.updatedProduct.remainingKg, 240); // 255 - 15
    assert.equal((await listFeedLogsByCycle(db, 'cycle-1')).length, initialCycleFeeds.length + 1);

    const restoredProd = await undoQuickFeeding(db, saved.feedLog.id, 'm-3', 'রাশেদুল ইসলাম');
    assert.equal(restoredProd.remainingKg, 255); // cleanly restored
    assert.equal((await listFeedLogsByCycle(db, 'cycle-1')).length, initialCycleFeeds.length);

    const farmMovements = await listInventoryMovementsByFarm(db, 'farm-1');
    assert.ok(farmMovements.some((m) => m.movementType === 'RETURN' && m.quantityDeltaKg === 15));

    // S10 Purchases ledger & cashflow anti-double-count verification
    await recordFeedPurchase(db, {
      farmId: 'farm-1',
      feedProductId: 'feed-3',
      supplierBn: 'ময়মনসিংহ অ্যাগ্রো',
      purchaseDate: '2026-12-17',
      quantityKg: 50,
      unitCost: 75,
      paymentStatus: 'paid',
      actorId: 'u1',
      actorNameBn: 'আতিকুর রহমান',
    });
    const purchases = await listFeedPurchasesByFarm(db, 'farm-1');
    assert.equal(purchases.length, 1);
    assert.equal(purchases[0].totalCost, 3750);

    // S11 Critical Water Quality threshold (DO < 3.0 -> critical, NH3 >= 0.8 -> critical)
    const critWater = await recordWaterQualityLog(db, {
      farmId: 'farm-1',
      pondId: 'pond-3',
      cycleId: 'cycle-3',
      measuredAt: '2026-12-17T14:00:00Z',
      ph: 7.5,
      dissolvedOxygenMgL: 2.7,
      ammoniaMgL: 0.4,
      tempCelsius: 30,
      recordedByBn: 'করিম উদ্দিন',
    });
    assert.equal(critWater.flagStatus, 'critical');
    assert.ok((await listWaterLogsByPond(db, 'pond-1')).length >= 4); // Historical DO trend rows seeded

    // S12 Mortality non-diagnostic flag & officer consultation history
    const ml = await recordMortalityLog(db, {
      farmId: 'farm-1',
      pondId: 'pond-1',
      cycleId: 'cycle-1',
      recordedDate: '2026-12-17',
      speciesBn: 'পাঙ্গাস',
      mortalityCount: 6,
      estimatedWeightKg: 2.5,
      symptomsBn: 'ভাসা ও দুর্বল সাঁতার',
      actionTakenBn: 'উপজেলা মৎস্য কর্মকর্তাকে জানানো হয়েছে',
      consultedOfficer: true,
      nonDiagnosticDisclaimerAccepted: true,
      recordedByBn: 'করিম উদ্দিন',
    });
    assert.equal(ml.consultedOfficer, true);
    assert.ok((await listMortalityLogsByCycle(db, 'cycle-1')).length >= 2);

    // S13 Growth sample updates avgWeightG & computes standing biomass + Accountant blocked from ops mutations
    const gs = await recordGrowthSample(db, {
      farmId: 'farm-1',
      pondId: 'pond-1',
      cycleId: 'cycle-1',
      sampleDate: '2026-12-17',
      sampleCount: 40,
      totalSampleWeightKg: 18,
      recordedByBn: 'করিম উদ্দিন',
    });
    assert.equal(gs.avgWeightG, 450);
    assert.ok(gs.estimatedBiomassKg !== null && gs.estimatedBiomassKg > 1500);
    assert.ok((await listGrowthSamplesByCycle(db, 'cycle-1')).length >= 3);

    // Role route checks for S09-S13
    assert.equal(evaluateRouteAccess({ routeKey: 'operations/feeding', role: 'accountant' }).allowed, false);
    assert.equal(evaluateRouteAccess({ routeKey: 'operations/water-quality', role: 'accountant' }).allowed, false);
    assert.equal(evaluateRouteAccess({ routeKey: 'operations/mortality', role: 'accountant' }).allowed, false);
    assert.equal(evaluateRouteAccess({ routeKey: 'operations/growth', role: 'accountant' }).allowed, false);
    assert.equal(evaluateRouteAccess({ routeKey: 'operations/feeding', role: 'worker' }).allowed, true);
    assert.equal(evaluateRouteAccess({ routeKey: 'operations/inventory', role: 'worker' }).allowed, true);

    rawDb.close();
  });

  await runCase('12. S14-S17 financial edit/void audit, harvest/sales, partial payments, reports & role restrictions', async () => {
    const rawDb = new DatabaseSync(':memory:');
    const db = createNodeSqliteAdapter(rawDb);
    await initializeDatabase(db);

    const beforeSummary = await getFarmFinancialSummary(db, 'farm-1', 'accountant');
    const monthlyBefore = await getFarmFilteredFinancialReport(db, {
      farmId: 'farm-1',
      role: 'owner',
      period: 'monthly',
      referenceDate: '2026-12-17',
    });

    // S14 Expense create -> update (audit preserved) -> void (immutable ledger, never deleted) -> reject edit on voided
    const exp = await recordExpense(db, 'accountant', {
      farmId: 'farm-1',
      pondId: 'pond-1',
      cycleId: 'cycle-1',
      categoryBn: 'বিদ্যুৎ বিল',
      amount: 3200,
      expenseDate: '2026-12-17',
      paymentDate: '2026-12-17',
      supplierBn: 'পল্লী বিদ্যুৎ',
      paymentStatus: 'paid',
      receiptUri: 'mock-receipt://ebill-1217.jpg',
      notesBn: 'প্রাথমিক বিল',
      createdById: 'usr-acc',
      createdByBn: 'হিসাবরক্ষক',
    });
    assert.equal(exp.amount, 3200);
    assert.equal(exp.receiptUri, 'mock-receipt://ebill-1217.jpg');

    const corrected = await updateExpense(db, 'owner', exp.id, {
      pondId: 'pond-1',
      cycleId: 'cycle-1',
      categoryBn: 'বিদ্যুৎ বিল',
      amount: 3500,
      expenseDate: '2026-12-17',
      paymentDate: '2026-12-17',
      supplierBn: 'পল্লী বিদ্যুৎ ত্রিশাল',
      paymentStatus: 'paid',
      receiptUri: 'mock-receipt://ebill-1217-rev.jpg',
      notesBn: 'মিটার অনুযায়ী সংশোধন',
      correctionReasonBn: 'মিটার রিডিং বেশি ছিল',
      actorId: 'usr-owner',
      actorNameBn: 'রহমান মিয়া',
    });
    assert.equal(corrected.amount, 3500);
    assert.equal(corrected.version, 2);

    const midSummary = await getFarmFinancialSummary(db, 'farm-1', 'owner');
    assert.equal(midSummary.totalOperatingExpenses, beforeSummary.totalOperatingExpenses + 3500);

    const voided = await voidExpense(db, 'owner', {
      expenseId: exp.id,
      reasonBn: 'ভুলবশত দ্বৈত এন্ট্রি',
      actorId: 'usr-owner',
      actorNameBn: 'রহমান মিয়া',
    });
    assert.equal(voided.voided, true);

    await assert.rejects(
      () =>
        updateExpense(db, 'owner', exp.id, {
          categoryBn: 'বিদ্যুৎ বিল',
          amount: 1000,
          expenseDate: '2026-12-17',
          correctionReasonBn: 'বাতিল এন্ট্রি বদলানোর চেষ্টা',
          actorId: 'usr-owner',
          actorNameBn: 'রহমান মিয়া',
        }),
      /বাতিলকৃত খরচ/
    );

    // Voided record still exists in ledger + both UPDATE and VOID appear in audit_events
    const allExpenses = await listExpensesByFarm(db, 'farm-1', 'accountant');
    assert.ok(allExpenses.some((e) => e.id === exp.id && e.voided === true));
    const audits = await listAuditEventsByFarm(db, 'farm-1');
    const expAudits = audits.filter((a) => a.entityId === exp.id);
    assert.ok(expAudits.length >= 2);
    assert.ok(expAudits.some((a) => a.nextJson !== null && a.previousJson !== null));

    // Expense summary returns to beforeSummary after void
    const afterVoidSummary = await getFarmFinancialSummary(db, 'farm-1', 'owner');
    assert.equal(afterVoidSummary.totalOperatingExpenses, beforeSummary.totalOperatingExpenses);

    // S15 Harvest & Sales (Partial + Deductions -> Revenue vs Cash Received separate) & Final Harvest closing cycle
    const partialRes = await recordHarvestAndSale(db, 'accountant', {
      farmId: 'farm-1',
      pondId: 'pond-2',
      cycleId: 'cycle-2',
      harvestType: 'PARTIAL',
      harvestDate: '2026-12-17',
      speciesBn: 'রুই',
      fishCount: 250,
      totalWeightKg: 200,
      pricePerKg: 260,
      deductions: 2000,
      buyerNameBn: 'কামাল ট্রেডার্স',
      buyerPhone: '01722223333',
      initialPaymentAmount: 20000,
      paymentMethod: 'bank',
      referenceNo: 'TRX-DEC-17',
      dueDate: '2026-12-25',
      closeCycleOnFinal: false,
      notesBn: 'প্রথম আংশিক আহরণ',
      recordedById: 'usr-acc',
      recordedByBn: 'হিসাবরক্ষক',
    });
    assert.equal(partialRes.harvest.avgWeightG, 800);
    assert.equal(partialRes.sale.grossAmount, 52000);
    assert.equal(partialRes.sale.netTotal, 50000);
    assert.equal(partialRes.sale.receivedAmount, 20000);
    assert.equal(partialRes.sale.dueAmount, 30000);
    assert.ok(partialRes.initialPayment !== null);

    // S16 Seeded installment history check + Partial Payment -> recalculation
    const seededSale2Payments = await listPaymentsBySale(db, 'sale-2', 'accountant');
    assert.equal(seededSale2Payments.length, 2);

    const installmentRes = await recordSalePayment(db, 'accountant', {
      farmId: 'farm-1',
      saleId: partialRes.sale.id,
      amount: 12500,
      paymentDate: '2026-12-17',
      method: 'bkash',
      referenceNo: 'BKASH-8812',
      notesBn: 'দ্বিতীয় কিস্তি',
      recordedById: 'usr-acc',
      recordedByBn: 'হিসাবরক্ষক',
    });
    assert.equal(installmentRes.updatedSale.receivedAmount, 32500);
    assert.equal(installmentRes.updatedSale.dueAmount, 17500);

    const salePayments = await listPaymentsBySale(db, partialRes.sale.id, 'owner');
    assert.equal(salePayments.length, 2);
    const recalc = recalculateSalePaymentState(partialRes.sale.netTotal, salePayments);
    assert.equal(recalc.receivedAmount, 32500);
    assert.equal(recalc.dueAmount, 17500);
    assert.ok((await listPaymentsByFarm(db, 'farm-1', 'accountant')).length >= 5);

    // Double-count guard check inside filtered reports + inventory purchase exclusion
    await recordFeedPurchase(db, {
      farmId: 'farm-1',
      feedProductId: 'feed-1',
      supplierBn: 'মেগা ফিড ডিলার',
      purchaseDate: '2026-12-17',
      quantityKg: 100,
      unitCost: 65,
      paymentStatus: 'paid',
      actorId: 'usr-owner',
      actorNameBn: 'রহমান মিয়া',
    });

    const summaryAfterFeedPurchase = await getFarmFinancialSummary(db, 'farm-1', 'owner');
    assert.equal(summaryAfterFeedPurchase.totalOperatingExpenses, beforeSummary.totalOperatingExpenses);

    // S17 Daily / Weekly / Monthly / Cycle / Custom / Pond-wise reports
    const monthlyReport = await getFarmFilteredFinancialReport(db, {
      farmId: 'farm-1',
      role: 'owner',
      period: 'monthly',
      referenceDate: '2026-12-17',
    });
    assert.equal(monthlyReport.summary.totalRevenue, monthlyBefore.summary.totalRevenue + 50000);
    assert.equal(monthlyReport.summary.cashReceived, monthlyBefore.summary.cashReceived + 32500);
    assert.equal(monthlyReport.summary.totalReceivable, monthlyBefore.summary.totalReceivable + 17500);
    // Feed purchase is inventory asset, NOT counted as operating expense directly (avoids double count with feed_logs)
    assert.equal(monthlyReport.summary.totalOperatingExpenses, monthlyBefore.summary.totalOperatingExpenses);
    assert.ok(monthlyReport.series.length >= 1);

    const pond2Daily = await getFarmFilteredFinancialReport(db, {
      farmId: 'farm-1',
      role: 'accountant',
      period: 'daily',
      pondId: 'pond-2',
      referenceDate: '2026-12-17',
    });
    assert.equal(pond2Daily.summary.totalRevenue, 50000);
    assert.equal(pond2Daily.harvestWeightKg, 200);
    assert.equal(pond2Daily.harvestFishCount, 250);

    const weeklyReport = await getFarmFilteredFinancialReport(db, {
      farmId: 'farm-1',
      role: 'owner',
      period: 'weekly',
      referenceDate: '2026-12-17',
    });
    assert.ok(weeklyReport.series.length >= 1);

    const cycle1Report = await getFarmFilteredFinancialReport(db, {
      farmId: 'farm-1',
      role: 'owner',
      period: 'cycle',
      cycleId: 'cycle-1',
    });
    assert.ok(cycle1Report.feedConsumedKg > 0);

    const customReport = await getFarmFilteredFinancialReport(db, {
      farmId: 'farm-1',
      role: 'owner',
      period: 'custom',
      startDate: '2026-10-01',
      endDate: '2026-12-31',
    });
    assert.ok(customReport.activeSaleCount >= 3);
    assert.ok((await listHarvestsByFarm(db, 'farm-1', 'owner')).length >= 2);

    // Final harvest closes cycle on explicit confirmation
    await recordHarvestAndSale(db, 'owner', {
      farmId: 'farm-1',
      pondId: 'pond-2',
      cycleId: 'cycle-2',
      harvestType: 'FINAL',
      harvestDate: '2026-12-17',
      speciesBn: 'রুই',
      fishCount: 100,
      totalWeightKg: 85,
      pricePerKg: 270,
      deductions: 0,
      buyerNameBn: 'করিম মৎস্য',
      initialPaymentAmount: 22950,
      closeCycleOnFinal: true,
      recordedById: 'usr-owner',
      recordedByBn: 'রহমান মিয়া',
    });
    const pond2Cycles = await listCyclesByPond(db, 'pond-2');
    assert.equal(pond2Cycles.find((c) => c.id === 'cycle-2')?.status, 'CLOSED');

    // ComputeFilteredFinancialReport direct pure function check
    const emptyCustom = computeFilteredFinancialReport({
      sales: [],
      expenses: [],
      feedLogs: [],
      harvests: [],
      period: 'custom',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    });
    assert.equal(emptyCustom.summary.totalRevenue, 0);

    // Strict Worker & Manager domain & route blocking for S14-S17
    for (const restrictedRole of ['worker', 'manager']) {
      await assert.rejects(() => listExpensesByFarm(db, 'farm-1', restrictedRole), RolePermissionError);
      await assert.rejects(() => listSalesByFarm(db, 'farm-1', restrictedRole), RolePermissionError);
      await assert.rejects(() => listPaymentsBySale(db, 'sale-1', restrictedRole), RolePermissionError);
      await assert.rejects(() => listPaymentsByFarm(db, 'farm-1', restrictedRole), RolePermissionError);
      await assert.rejects(() => listHarvestsByFarm(db, 'farm-1', restrictedRole), RolePermissionError);
      await assert.rejects(
        () =>
          recordExpense(db, restrictedRole, {
            farmId: 'farm-1',
            categoryBn: 'বিদ্যুৎ বিল',
            amount: 500,
            expenseDate: '2026-12-17',
            createdById: 'usr-x',
            createdByBn: 'টেস্ট',
          }),
        RolePermissionError
      );
      await assert.rejects(
        () =>
          updateExpense(db, restrictedRole, exp.id, {
            categoryBn: 'বিদ্যুৎ বিল',
            amount: 500,
            expenseDate: '2026-12-17',
            correctionReasonBn: 'অননুমোদিত চেষ্টা',
            actorId: 'usr-x',
            actorNameBn: 'টেস্ট',
          }),
        RolePermissionError
      );
      await assert.rejects(
        () =>
          recordHarvestAndSale(db, restrictedRole, {
            farmId: 'farm-1',
            pondId: 'pond-1',
            cycleId: 'cycle-1',
            harvestDate: '2026-12-17',
            speciesBn: 'পাঙ্গাস',
            fishCount: 10,
            totalWeightKg: 10,
            pricePerKg: 150,
            buyerNameBn: 'টেস্ট ক্রেতা',
            recordedById: 'usr-x',
            recordedByBn: 'টেস্ট',
          }),
        RolePermissionError
      );
      await assert.rejects(
        () =>
          recordSalePayment(db, restrictedRole, {
            farmId: 'farm-1',
            saleId: 'sale-1',
            amount: 1000,
            paymentDate: '2026-12-17',
            recordedById: 'usr-x',
            recordedByBn: 'টেস্ট',
          }),
        RolePermissionError
      );
      await assert.rejects(
        () =>
          getFarmFilteredFinancialReport(db, {
            farmId: 'farm-1',
            role: restrictedRole,
            period: 'monthly',
          }),
        RolePermissionError
      );

      assert.equal(getRolePermissionProfile(restrictedRole).canSeeFinance, false);
      assert.equal(evaluateRouteAccess({ routeKey: 'finance/expenses', role: restrictedRole }).allowed, false);
      assert.equal(evaluateRouteAccess({ routeKey: 'finance/harvest', role: restrictedRole }).allowed, false);
      assert.equal(evaluateRouteAccess({ routeKey: 'finance/payments', role: restrictedRole }).allowed, false);
    }

    for (const financeRole of ['owner', 'accountant']) {
      assert.equal(getRolePermissionProfile(financeRole).canSeeFinance, true);
      assert.equal(evaluateRouteAccess({ routeKey: 'finance/expenses', role: financeRole }).allowed, true);
      assert.equal(evaluateRouteAccess({ routeKey: 'finance/harvest', role: financeRole }).allowed, true);
      assert.equal(evaluateRouteAccess({ routeKey: 'finance/payments', role: financeRole }).allowed, true);
    }

    rawDb.close();
  });

  await runCase('13. S18-S29 team invites, tasks, approvals, activity, notifications, preferences, honest integrations, backup & erase', async () => {
    const rawDb = new DatabaseSync(':memory:');
    const db = createNodeSqliteAdapter(rawDb);
    await initializeDatabase(db);

    // S18-S20 Team & Invitations
    const teamMembers = await listFarmTeamMembers(db, 'farm-1', 'owner');
    assert.equal(teamMembers.length, 4);
    await assert.rejects(() => listFarmTeamMembers(db, 'farm-1', 'worker'), RolePermissionError);
    await assert.rejects(() => listFarmTeamMembers(db, 'farm-1', 'accountant'), RolePermissionError);

    const invited = await inviteFarmMember(db, 'owner', {
      farmId: 'farm-1',
      nameBn: 'সোহেল রানা',
      phone: '01755-112233',
      role: 'worker',
      assignedPondIds: ['pond-1', 'pond-3'],
      actorId: 'usr-owner',
      actorNameBn: 'আতিকুর রহমান',
    });
    assert.equal(invited.inviteStatus, 'PENDING');
    assert.deepEqual(invited.assignedPondIds, ['pond-1', 'pond-3']);

    await assert.rejects(
      () =>
        inviteFarmMember(db, 'manager', {
          farmId: 'farm-1',
          nameBn: 'ম্যানেজার আমন্ত্রণ চেষ্টা',
          phone: '01711223344',
          role: 'worker',
          assignedPondIds: ['pond-1'],
          actorId: 'usr-mgr',
          actorNameBn: 'করিম উদ্দিন',
        }),
      RolePermissionError
    );

    await updateMemberInviteStatus(db, 'owner', {
      farmId: 'farm-1',
      memberId: invited.id,
      inviteStatus: 'ACCEPTED',
      actorId: 'usr-owner',
      actorNameBn: 'আতিকুর রহমান',
    });
    const afterAccept = await listFarmTeamMembers(db, 'farm-1', 'manager');
    assert.equal(afterAccept.find((m) => m.id === invited.id)?.inviteStatus, 'ACCEPTED');

    // S21 Tasks: Worker scoped, Manager/Owner assign, Accountant blocked
    const workerTasks = await listTasksByFarm(db, 'farm-1', 'worker', ['pond-1', 'pond-3']);
    assert.ok(workerTasks.every((t) => t.pondId !== 'pond-2'));
    const assignedTask = await createTask(db, 'manager', {
      farmId: 'farm-1',
      pondId: 'pond-3',
      pondNameBn: 'পুকুর ০৩ (তেলাপিয়া)',
      titleBn: 'পুকুর ০৩ বিকালের খাদ্য পরীক্ষা',
      assigneeMemberId: 'm-3',
      assigneeNameBn: 'রাশেদুল ইসলাম',
      dueLabelBn: 'বিকাল ৫:০০',
      dueDate: '2026-12-17',
      actorId: 'm-2',
      actorNameBn: 'করিম উদ্দিন',
    });
    assert.equal(assignedTask.completed, false);
    const nextDone = await toggleTaskCompletion(db, 'worker', assignedTask.id, 'রাশেদুল ইসলাম');
    assert.equal(nextDone, true);
    await assert.rejects(
      () => toggleTaskCompletion(db, 'accountant', assignedTask.id, 'সালমা আক্তার'),
      RolePermissionError
    );
    await assert.rejects(
      () =>
        createTask(db, 'worker', {
          farmId: 'farm-1',
          titleBn: 'কর্মীর কাজ তৈরির চেষ্টা',
          assigneeNameBn: 'রাশেদুল ইসলাম',
          dueDate: '2026-12-17',
          actorId: 'm-3',
          actorNameBn: 'রাশেদুল ইসলাম',
        }),
      RolePermissionError
    );

    // S22 Approvals: Owner sees BDT amount, Manager has amount masked, Worker blocked
    const ownerApprovals = await listApprovalsByFarm(db, 'farm-1', 'owner');
    assert.ok(ownerApprovals.length >= 2);
    assert.ok(ownerApprovals.some((a) => a.amount === 34000));
    const managerApprovals = await listApprovalsByFarm(db, 'farm-1', 'manager');
    assert.ok(managerApprovals.every((a) => a.amount === null));
    await assert.rejects(() => listApprovalsByFarm(db, 'farm-1', 'worker'), RolePermissionError);

    const newAp = await createApprovalRequest(db, 'accountant', {
      farmId: 'farm-1',
      titleBn: 'পুকুর ০৩ অক্সিজেন টেস্টিং কিট ক্রয়',
      requesterMemberId: 'm-4',
      requesterNameBn: 'সালমা আক্তার',
      amount: 1850,
      requestDate: '2026-12-17',
    });
    await assert.rejects(
      () =>
        resolveApprovalRequest(db, 'accountant', {
          farmId: 'farm-1',
          approvalId: newAp.id,
          status: 'approved',
          actorId: 'm-4',
          actorNameBn: 'সালমা আক্তার',
        }),
      RolePermissionError
    );
    await resolveApprovalRequest(db, 'owner', {
      farmId: 'farm-1',
      approvalId: newAp.id,
      status: 'approved',
      decisionReasonBn: 'অনুমোদিত',
      actorId: 'usr-owner',
      actorNameBn: 'আতিকুর রহমান',
    });
    const updatedApprovals = await listApprovalsByFarm(db, 'farm-1', 'owner');
    assert.equal(updatedApprovals.find((a) => a.id === newAp.id)?.status, 'approved');

    // S23 Activity History role & pond privacy
    const ownerActivity = await listFarmActivityHistory(db, 'farm-1', 'owner');
    assert.ok(ownerActivity.some((a) => a.category === 'finance' || a.category === 'harvest'));
    const workerActivity = await listFarmActivityHistory(db, 'farm-1', 'worker', ['pond-1', 'pond-3']);
    assert.ok(workerActivity.every((a) => a.category !== 'finance' && a.category !== 'harvest' && a.pondId !== 'pond-2'));

    // S24 Notifications: Worker never sees receivable reminders + Read/Unread toggle
    const ownerNotifs = await listNotificationsByFarm(db, 'farm-1', 'owner');
    assert.ok(ownerNotifs.some((n) => n.targetRole === 'owner'));
    const workerNotifs = await listNotificationsByFarm(db, 'farm-1', 'worker');
    assert.ok(workerNotifs.every((n) => n.targetRole === 'all' || n.targetRole === 'worker'));
    await toggleNotificationReadState(db, workerNotifs[0].id, true);
    await markAllNotificationsRead(db, 'farm-1', 'owner');
    assert.equal((await listNotificationsByFarm(db, 'farm-1', 'owner')).filter((n) => !n.read).length, 0);

    // S25 & Integration Gateways: honest NOT_CONNECTED state
    const gateways = getExternalIntegrationStatuses();
    assert.ok(gateways.length >= 6);
    assert.ok(gateways.every((g) => g.connected === false));

    // S27 Preferences Persistence
    const savedPrefs = await savePersistedSession(db, {
      locale: 'en',
      areaUnitPref: 'bigha',
      bighaDecimal: 20,
      weightUnitPref: 'maund',
      remindersEnabled: false,
    });
    const reloadedPrefs = await loadPersistedSession(db);
    assert.equal(reloadedPrefs?.locale, 'en');
    assert.equal(reloadedPrefs?.areaUnitPref, 'bigha');
    assert.equal(reloadedPrefs?.bighaDecimal, 20);
    assert.equal(reloadedPrefs?.weightUnitPref, 'maund');
    assert.equal(reloadedPrefs?.remindersEnabled, false);
    assert.equal(savedPrefs.bighaDecimal, 20);

    // S28 Local Backup & Restore verification
    const { snapshot, totalRecords } = await generateVerifiedLocalBackup(db);
    assert.ok(totalRecords > 25);
    const restored = await restoreVerifiedLocalBackup(db, snapshot);
    assert.equal(restored.restoredRows, totalRecords);

    // S29 Local Account & Data Erase + S25 Reset Demo Database
    await eraseAllLocalAccountData(db);
    const wipedFarms = await listActiveFarms(db);
    assert.equal(wipedFarms.length, 0);
    const wipedSession = await loadPersistedSession(db);
    assert.equal(wipedSession?.isAuthenticated, false);
    assert.equal(wipedSession?.selectedFarmId, '');

    await resetLocalDemoDatabase(db);
    assert.ok((await listActiveFarms(db)).length >= 2);

    // Route Guards S18-S29 across all 4 roles
    assert.equal(evaluateRouteAccess({ routeKey: 'team/invite', role: 'owner' }).allowed, true);
    assert.equal(evaluateRouteAccess({ routeKey: 'team/invite', role: 'manager' }).allowed, false);
    assert.equal(evaluateRouteAccess({ routeKey: 'team/invite', role: 'worker' }).allowed, false);
    assert.equal(evaluateRouteAccess({ routeKey: 'team/invite', role: 'accountant' }).allowed, false);

    assert.equal(evaluateRouteAccess({ routeKey: 'team/roles', role: 'manager' }).allowed, true);
    assert.equal(evaluateRouteAccess({ routeKey: 'team/roles', role: 'worker' }).allowed, false);

    assert.equal(evaluateRouteAccess({ routeKey: 'team/approvals', role: 'worker' }).allowed, false);
    assert.equal(evaluateRouteAccess({ routeKey: 'team/approvals', role: 'accountant' }).allowed, true);

    assert.equal(evaluateRouteAccess({ routeKey: 'settings/backup-subscription', role: 'owner' }).allowed, true);
    assert.equal(evaluateRouteAccess({ routeKey: 'settings/backup-subscription', role: 'accountant' }).allowed, true);
    assert.equal(evaluateRouteAccess({ routeKey: 'settings/backup-subscription', role: 'manager' }).allowed, false);
    assert.equal(evaluateRouteAccess({ routeKey: 'settings/backup-subscription', role: 'worker' }).allowed, false);

    rawDb.close();
  });

  console.log('\nALL 13 DOMAIN, SQLITE, OFFLINE SYNC, FARM, OPERATIONS, FINANCIAL, TEAM & SETTINGS TEST SUITES PASSED.');
}
