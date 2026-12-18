import { WeightUnit } from "../../../generated/prisma/client.js";
const AREA_TO_DECIMAL = {
    DECIMAL: 1,
    ACRE: 100,
    HECTARE: 247.105,
    BIGHA: 33,
};
export function toAreaDecimal(value, unit) {
    return Number((value * AREA_TO_DECIMAL[unit]).toFixed(4));
}
export function normalizeWeightToGrams(value, unit) {
    return unit === WeightUnit.KG ? Number((value * 1000).toFixed(3)) : Number(value.toFixed(3));
}
export function calcInitialBiomassKg(fingerlingCount, avgWeightG) {
    return Number(((fingerlingCount * avgWeightG) / 1000).toFixed(3));
}
export function calcCycleMetricsSummary(params) {
    const survivingCount = Math.max(0, params.stockedCount +
        params.transferInCount -
        params.mortalityCount -
        params.harvestedCount -
        params.transferOutCount);
    const survivalRatePct = params.stockedCount + params.transferInCount > 0
        ? Number((((params.stockedCount +
            params.transferInCount -
            params.mortalityCount) /
            (params.stockedCount + params.transferInCount)) *
            100).toFixed(2))
        : null;
    const estimatedStandingBiomassKg = survivingCount > 0 && params.latestSampleAvgWeightG && params.latestSampleAvgWeightG > 0
        ? Number(((survivingCount * params.latestSampleAvgWeightG) / 1000).toFixed(3))
        : null;
    const adjustedBiomassGainKg = estimatedStandingBiomassKg !== null
        ? Number((params.harvestedKg +
            estimatedStandingBiomassKg +
            params.mortalityKg +
            params.transferOutKg -
            params.stockedKg -
            params.transferInKg).toFixed(3))
        : null;
    const apparentFcr = adjustedBiomassGainKg !== null &&
        adjustedBiomassGainKg > 0 &&
        params.totalFeedConsumedKg > 0
        ? Number((params.totalFeedConsumedKg / adjustedBiomassGainKg).toFixed(2))
        : null;
    return {
        survivingCount,
        survivalRatePct: survivalRatePct !== null
            ? { status: "ESTIMATED", value: survivalRatePct, isEstimated: true }
            : { status: "INSUFFICIENT_DATA", value: null, isEstimated: true },
        estimatedStandingBiomassKg: estimatedStandingBiomassKg !== null
            ? {
                status: "ESTIMATED",
                value: estimatedStandingBiomassKg,
                isEstimated: true,
            }
            : { status: "INSUFFICIENT_DATA", value: null, isEstimated: true },
        adjustedBiomassGainKg,
        apparentFcr: apparentFcr !== null
            ? { status: "ESTIMATED", value: apparentFcr, isEstimated: true }
            : { status: "INSUFFICIENT_DATA", value: null, isEstimated: true },
    };
}
//# sourceMappingURL=calculations.js.map