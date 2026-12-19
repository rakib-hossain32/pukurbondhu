import { calcCycleMetricsSummary } from "../../../common/domain/calculations.js";
import {
  minorUnitsToNumber,
  parseDecimalToMinorUnits,
} from "../../../common/domain/money.js";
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
      stockingAgg,
      transferInAgg,
      transferOutAgg,
      mortalityAgg,
      harvestAgg,
      growthLatest,
      feedAgg,
    ] = await this.repo.fetchCycleProductionAggregates(cycleId);

    const production = calcCycleMetricsSummary({
      stockedCount: Number(stockingAgg._sum?.fingerlingCount ?? 0),
      stockedKg: Number(stockingAgg._sum?.initialBiomassKg ?? 0),
      transferInCount: Number(transferInAgg._sum?.fishCount ?? 0),
      transferInKg: Number(transferInAgg._sum?.estimatedWeightKg ?? 0),
      transferOutCount: Number(transferOutAgg._sum?.fishCount ?? 0),
      transferOutKg: Number(transferOutAgg._sum?.estimatedWeightKg ?? 0),
      mortalityCount: Number(mortalityAgg._sum?.mortalityCount ?? 0),
      mortalityKg: Number(mortalityAgg._sum?.estimatedWeightKg ?? 0),
      harvestedCount: Number(harvestAgg._sum?.fishCount ?? 0),
      harvestedKg: Number(harvestAgg._sum?.totalWeightKg ?? 0),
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
    const aggregate = await this.repo.fetchFarmFinancialAggregate(farmId);
    if (!aggregate) {
      throw new NotFoundError("Farm not found.");
    }

    const nonInventoryMinor = parseDecimalToMinorUnits(
      aggregate.nonInventoryOperatingExpenses
    );
    const inventoryMinor = parseDecimalToMinorUnits(
      aggregate.inventoryPurchasesCashPaid
    );
    const feedMinor = parseDecimalToMinorUnits(aggregate.feedConsumedCost);
    const totalOperatingMinor = nonInventoryMinor + feedMinor;
    const totalRevenueMinor = parseDecimalToMinorUnits(aggregate.totalRevenue);
    const cashReceivedMinor = parseDecimalToMinorUnits(aggregate.cashReceived);
    const totalReceivableMinor = parseDecimalToMinorUnits(
      aggregate.totalReceivable
    );
    const profitMinor = totalRevenueMinor - totalOperatingMinor;

    return {
      currency: aggregate.currency,
      totalRevenue: minorUnitsToNumber(totalRevenueMinor),
      cashReceived: minorUnitsToNumber(cashReceivedMinor),
      totalReceivable: minorUnitsToNumber(totalReceivableMinor),
      nonInventoryOperatingExpenses: minorUnitsToNumber(nonInventoryMinor),
      inventoryPurchasesCashPaid: minorUnitsToNumber(inventoryMinor),
      feedConsumedCost: minorUnitsToNumber(feedMinor),
      totalOperatingExpenses: minorUnitsToNumber(totalOperatingMinor),
      estimatedOperatingProfit: minorUnitsToNumber(profitMinor),
      isEstimated: true,
    };
  }
}

export const reportsService = new ReportsService();
