import { getPrisma } from "../../../database/prisma-client.js";

export interface FarmFinancialAggregateRow {
  currency: string;
  nonInventoryOperatingExpenses: string;
  inventoryPurchasesCashPaid: string;
  feedConsumedCost: string;
  totalRevenue: string;
  cashReceived: string;
  totalReceivable: string;
}

export class ReportsRepository {
  findCycleById(cycleId: string) {
    return getPrisma().cultureCycle.findUnique({
      where: { id: cycleId },
    });
  }

  async fetchCycleProductionAggregates(cycleId: string) {
    const prisma = getPrisma();
    return Promise.all([
      prisma.stockingEvent.aggregate({
        where: { cycleId },
        _sum: { fingerlingCount: true, initialBiomassKg: true },
      }),
      prisma.fishTransfer.aggregate({
        where: { toCycleId: cycleId },
        _sum: { fishCount: true, estimatedWeightKg: true },
      }),
      prisma.fishTransfer.aggregate({
        where: { fromCycleId: cycleId },
        _sum: { fishCount: true, estimatedWeightKg: true },
      }),
      prisma.mortalityLog.aggregate({
        where: { cycleId },
        _sum: { mortalityCount: true, estimatedWeightKg: true },
      }),
      prisma.harvest.aggregate({
        where: { cycleId },
        _sum: { fishCount: true, totalWeightKg: true },
      }),
      prisma.growthSample.findFirst({
        where: { cycleId },
        orderBy: { sampleDate: "desc" },
        select: { avgWeightG: true },
      }),
      prisma.feedLog.aggregate({
        where: { cycleId },
        _sum: { quantityKg: true },
      }),
    ]);
  }

  async fetchFarmFinancialAggregate(
    farmId: string
  ): Promise<FarmFinancialAggregateRow | null> {
    const rows = await getPrisma().$queryRaw<FarmFinancialAggregateRow[]>`
      SELECT
        f."currency" AS "currency",
        (
          SELECT COALESCE(SUM(e."amount"), 0)
          FROM "expenses" AS e
          WHERE e."farmId" = f."id"
            AND e."voided" = false
            AND e."isInventoryPurchase" = false
        )::text AS "nonInventoryOperatingExpenses",
        (
          SELECT COALESCE(SUM(e."amount"), 0)
          FROM "expenses" AS e
          WHERE e."farmId" = f."id"
            AND e."voided" = false
            AND e."isInventoryPurchase" = true
        )::text AS "inventoryPurchasesCashPaid",
        (
          SELECT COALESCE(SUM(fl."costSnapshot"), 0)
          FROM "feed_logs" AS fl
          WHERE fl."farmId" = f."id"
        )::text AS "feedConsumedCost",
        (
          SELECT COALESCE(SUM(s."netTotal"), 0)
          FROM "sales" AS s
          WHERE s."farmId" = f."id"
            AND s."voided" = false
        )::text AS "totalRevenue",
        (
          SELECT COALESCE(SUM(s."receivedAmount"), 0)
          FROM "sales" AS s
          WHERE s."farmId" = f."id"
            AND s."voided" = false
        )::text AS "cashReceived",
        (
          SELECT COALESCE(SUM(s."dueAmount"), 0)
          FROM "sales" AS s
          WHERE s."farmId" = f."id"
            AND s."voided" = false
        )::text AS "totalReceivable"
      FROM "farms" AS f
      WHERE f."id" = ${farmId}::uuid
    `;
    return rows[0] ?? null;
  }
}

export const reportsRepository = new ReportsRepository();
