import { AreaUnit, WeightUnit } from "../../../generated/prisma/client.js";

const AREA_TO_DECIMAL: Record<AreaUnit, number> = {
  DECIMAL: 1,
  ACRE: 100,
  HECTARE: 247.105,
  BIGHA: 33,
};

export function toAreaDecimal(value: number, unit: AreaUnit): number {
  return Number((value * AREA_TO_DECIMAL[unit]).toFixed(4));
}

export function normalizeWeightToGrams(value: number, unit: WeightUnit): number {
  return unit === WeightUnit.KG ? Number((value * 1000).toFixed(3)) : Number(value.toFixed(3));
}

export function calcInitialBiomassKg(
  fingerlingCount: number,
  avgWeightG: number
): number {
  return Number(((fingerlingCount * avgWeightG) / 1000).toFixed(3));
}

export function calcCycleMetricsSummary(params: {
  stockedCount: number;
  stockedKg: number;
  transferInCount: number;
  transferInKg: number;
  transferOutCount: number;
  transferOutKg: number;
  mortalityCount: number;
  mortalityKg: number;
  harvestedCount: number;
  harvestedKg: number;
  latestSampleAvgWeightG: number | null;
  totalFeedConsumedKg: number;
}) {
  const survivingCount = Math.max(
    0,
    params.stockedCount +
      params.transferInCount -
      params.mortalityCount -
      params.harvestedCount -
      params.transferOutCount
  );

  const survivalRatePct =
    params.stockedCount + params.transferInCount > 0
      ? Number(
          (
            ((params.stockedCount +
              params.transferInCount -
              params.mortalityCount) /
              (params.stockedCount + params.transferInCount)) *
            100
          ).toFixed(2)
        )
      : null;

  const estimatedStandingBiomassKg =
    survivingCount > 0 && params.latestSampleAvgWeightG && params.latestSampleAvgWeightG > 0
      ? Number(((survivingCount * params.latestSampleAvgWeightG) / 1000).toFixed(3))
      : null;

  const adjustedBiomassGainKg =
    estimatedStandingBiomassKg !== null
      ? Number(
          (
            params.harvestedKg +
            estimatedStandingBiomassKg +
            params.mortalityKg +
            params.transferOutKg -
            params.stockedKg -
            params.transferInKg
          ).toFixed(3)
        )
      : null;

  const apparentFcr =
    adjustedBiomassGainKg !== null &&
    adjustedBiomassGainKg > 0 &&
    params.totalFeedConsumedKg > 0
      ? Number((params.totalFeedConsumedKg / adjustedBiomassGainKg).toFixed(2))
      : null;

  return {
    survivingCount,
    survivalRatePct:
      survivalRatePct !== null
        ? { status: "ESTIMATED" as const, value: survivalRatePct, isEstimated: true }
        : { status: "INSUFFICIENT_DATA" as const, value: null, isEstimated: true },
    estimatedStandingBiomassKg:
      estimatedStandingBiomassKg !== null
        ? {
            status: "ESTIMATED" as const,
            value: estimatedStandingBiomassKg,
            isEstimated: true,
          }
        : { status: "INSUFFICIENT_DATA" as const, value: null, isEstimated: true },
    adjustedBiomassGainKg,
    apparentFcr:
      apparentFcr !== null
        ? { status: "ESTIMATED" as const, value: apparentFcr, isEstimated: true }
        : { status: "INSUFFICIENT_DATA" as const, value: null, isEstimated: true },
  };
}
