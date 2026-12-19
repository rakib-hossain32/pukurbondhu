export interface CycleSummaryResponseDto {
  cycle: {
    id: string;
    nameBn: string;
    status: string;
    speciesBn: string;
  };
  production: ReturnType<
    typeof import("../../../common/domain/calculations.js").calcCycleMetricsSummary
  >;
}

export interface FinancialSummaryResponseDto {
  currency: string;
  totalRevenue: number;
  cashReceived: number;
  totalReceivable: number;
  nonInventoryOperatingExpenses: number;
  inventoryPurchasesCashPaid: number;
  feedConsumedCost: number;
  totalOperatingExpenses: number;
  estimatedOperatingProfit: number;
  isEstimated: true;
}
