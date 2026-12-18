import { calcCycleMetricsSummary } from "../../../common/domain/calculations.js";
import { NotFoundError } from "../../../common/errors/app-error.js";
import type {
  CycleSummaryResponseDto,
  FinancialSummaryResponseDto,
} from "../dto/reports.dto.js";
import {
  reportsRepository,
  type ReportsRepository,
} from "../repositories/reports.repository.js";

export class ReportsService {
  constructor(private readonly repo: ReportsRepository = reportsRepository) {}

  async getCycleSummary(cycleId: string): Promise<CycleSummaryResponseDto> {
    const cycle = await this.repo.findCycleById(cycleId);
    if (!cycle) {
      throw new NotFoundError("চাষ চক্রটি খুঁজে পাওয়া যায়নি।");
    }

    const [
      stockings,
      transfersIn,
      transfersOut,
      mortalities,
      harvests,
      growthLatest,
      feedAgg,
    ] = await this.repo.fetchCycleProductionRecords(cycleId);

    const production = calcCycleMetricsSummary({
      stockedCount: stockings.reduce((s, r) => s + r.fingerlingCount, 0),
      stockedKg: stockings.reduce((s, r) => s + Number(r.initialBiomassKg), 0),
      transferInCount: transfersIn.reduce((s, r) => s + r.fishCount, 0),
      transferInKg: transfersIn.reduce((s, r) => s + Number(r.estimatedWeightKg), 0),
      transferOutCount: transfersOut.reduce((s, r) => s + r.fishCount, 0),
      transferOutKg: transfersOut.reduce((s, r) => s + Number(r.estimatedWeightKg), 0),
      mortalityCount: mortalities.reduce((s, r) => s + r.mortalityCount, 0),
      mortalityKg: mortalities.reduce((s, r) => s + Number(r.estimatedWeightKg ?? 0), 0),
      harvestedCount: harvests.reduce((s, r) => s + r.fishCount, 0),
      harvestedKg: harvests.reduce((s, r) => s + Number(r.totalWeightKg), 0),
      latestSampleAvgWeightG: growthLatest ? Number(growthLatest.avgWeightG) : null,
      totalFeedConsumedKg: Number(feedAgg._sum?.quantityKg ?? 0),
    });

    return {
      cycle: {
        id: cycle.id,
        nameBn: cycle.nameBn,
        status: cycle.status,
        speciesBn: cycle.speciesBn,
      },
      production,
    };
  }

  async getFarmFinancialSummary(
    farmId: string
  ): Promise<FinancialSummaryResponseDto> {
    const [expenses, feedLogsAgg, sales] =
      await this.repo.fetchFarmFinancialRecords(farmId);

    const nonInventoryOperatingExpenses = expenses
      .filter((e) => !e.isInventoryPurchase)
      .reduce((sum, e) => sum + Number(e.amount), 0);

    const inventoryPurchasesCashPaid = expenses
      .filter((e) => e.isInventoryPurchase)
      .reduce((sum, e) => sum + Number(e.amount), 0);

    const feedConsumedCost = Number(feedLogsAgg._sum?.costSnapshot ?? 0);
    const totalOperatingExpenses = Number(
      (nonInventoryOperatingExpenses + feedConsumedCost).toFixed(2)
    );

    const totalRevenue = Number(
      sales.reduce((sum, s) => sum + Number(s.netTotal), 0).toFixed(2)
    );
    const cashReceived = Number(
      sales.reduce((sum, s) => sum + Number(s.receivedAmount), 0).toFixed(2)
    );
    const totalReceivable = Number(
      sales.reduce((sum, s) => sum + Number(s.dueAmount), 0).toFixed(2)
    );
    const estimatedOperatingProfit = Number(
      (totalRevenue - totalOperatingExpenses).toFixed(2)
    );

    return {
      currency: "BDT",
      totalRevenue,
      cashReceived,
      totalReceivable,
      nonInventoryOperatingExpenses: Number(
        nonInventoryOperatingExpenses.toFixed(2)
      ),
      inventoryPurchasesCashPaid: Number(inventoryPurchasesCashPaid.toFixed(2)),
      feedConsumedCost: Number(feedConsumedCost.toFixed(2)),
      totalOperatingExpenses,
      estimatedOperatingProfit,
      isEstimated: true,
    };
  }
}

export const reportsService = new ReportsService();
