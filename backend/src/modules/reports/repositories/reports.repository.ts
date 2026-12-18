import { getPrisma } from "../../../database/prisma-client.js";

export class ReportsRepository {
  findCycleById(cycleId: string) {
    return getPrisma().cultureCycle.findUnique({
      where: { id: cycleId },
    });
  }

  async fetchCycleProductionRecords(cycleId: string) {
    const prisma = getPrisma();
    return Promise.all([
      prisma.stockingEvent.findMany({ where: { cycleId } }),
      prisma.fishTransfer.findMany({ where: { toCycleId: cycleId } }),
      prisma.fishTransfer.findMany({ where: { fromCycleId: cycleId } }),
      prisma.mortalityLog.findMany({ where: { cycleId } }),
      prisma.harvest.findMany({ where: { cycleId } }),
      prisma.growthSample.findFirst({
        where: { cycleId },
        orderBy: { sampleDate: "desc" },
      }),
      prisma.feedLog.aggregate({
        where: { cycleId },
        _sum: { quantityKg: true },
      }),
    ]);
  }

  async fetchFarmFinancialRecords(farmId: string) {
    const prisma = getPrisma();
    return Promise.all([
      prisma.expense.findMany({
        where: { farmId, voided: false },
      }),
      prisma.feedLog.aggregate({
        where: { farmId },
        _sum: { costSnapshot: true },
      }),
      prisma.sale.findMany({
        where: { farmId, voided: false },
      }),
    ]);
  }
}

export const reportsRepository = new ReportsRepository();
