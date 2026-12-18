import type {
  FishTransfer,
  FeedLog,
  GrowthSample,
  Harvest,
  MortalityLog,
  StockingEvent,
  WeightUnit,
} from '@/types/domain';

export type EstimationStatus = 'ESTIMATED' | 'INSUFFICIENT_DATA';

export interface EstimatedMetricResult<T = number> {
  value: T | null;
  status: EstimationStatus;
  isEstimated: true;
  labelBn: string;
  labelEn: string;
}

export function normalizeWeightToGrams(
  weight: number,
  unit: WeightUnit = 'g'
): number {
  const num = Number(weight) || 0;
  if (num <= 0) return 0;
  return unit === 'kg' ? Math.round(num * 1000 * 100) / 100 : num;
}

export function calcInitialBiomassKg(
  stockedCount: number,
  avgWeight: number,
  weightUnit: WeightUnit = 'g'
): number {
  const c = Number(stockedCount) || 0;
  const g = normalizeWeightToGrams(avgWeight, weightUnit);
  if (c <= 0 || g <= 0) return 0;
  return Math.round(((c * g) / 1000) * 100) / 100;
}

export interface SurvivalInputs {
  stocked?: number;
  transferIn?: number;
  mortality?: number;
  liveHarvest?: number;
  transferOut?: number;
}

export function calcEstimatedSurvivingCount({
  stocked = 0,
  transferIn = 0,
  mortality = 0,
  liveHarvest = 0,
  transferOut = 0,
}: SurvivalInputs): number {
  const raw =
    Number(stocked) +
    Number(transferIn) -
    Number(mortality) -
    Number(liveHarvest) -
    Number(transferOut);
  return Math.max(0, Math.round(raw));
}

export function calcSurvivalRatePercent(params: {
  survivingCount: number;
  totalEntryCount: number;
}): EstimatedMetricResult<number> {
  const totalIn = Number(params.totalEntryCount) || 0;
  const surviving = Math.max(0, Number(params.survivingCount) || 0);
  if (totalIn <= 0) {
    return {
      value: null,
      status: 'INSUFFICIENT_DATA',
      isEstimated: true,
      labelBn: 'পর্যাপ্ত তথ্য নেই',
      labelEn: 'Insufficient data',
    };
  }
  const pct = Math.min(100, Math.round((surviving / totalIn) * 1000) / 10);
  return {
    value: pct,
    status: 'ESTIMATED',
    isEstimated: true,
    labelBn: `~${pct}% (আনুমানিক)`,
    labelEn: `~${pct}% (Est.)`,
  };
}

export function calcEstimatedStandingBiomassKg(
  survivingCount: number,
  latestMeanWeightG: number
): number {
  const c = Number(survivingCount) || 0;
  const w = Number(latestMeanWeightG) || 0;
  if (c <= 0 || w <= 0) return 0;
  return Math.round(((c * w) / 1000) * 10) / 10;
}

export function calcEstimatedStandingBiomassDetailed(
  survivingCount: number,
  latestMeanWeightG: number | null | undefined
): EstimatedMetricResult<number> {
  const c = Number(survivingCount) || 0;
  const w = Number(latestMeanWeightG) || 0;
  if (c <= 0 || w <= 0) {
    return {
      value: null,
      status: 'INSUFFICIENT_DATA',
      isEstimated: true,
      labelBn: 'নমুনা ওজন প্রয়োজন',
      labelEn: 'Growth sample required',
    };
  }
  const kg = calcEstimatedStandingBiomassKg(c, w);
  return {
    value: kg,
    status: 'ESTIMATED',
    isEstimated: true,
    labelBn: `~${kg} কেজি (আনুমানিক)`,
    labelEn: `~${kg} kg (Est.)`,
  };
}

export interface AdjustedBiomassInputs {
  liveHarvestKg?: number;
  closingStandingKg?: number;
  mortalityKg?: number;
  transferOutKg?: number;
  initialStockedKg?: number;
  transferInKg?: number;
}

export function calcAdjustedBiomassGainKg({
  liveHarvestKg = 0,
  closingStandingKg = 0,
  mortalityKg = 0,
  transferOutKg = 0,
  initialStockedKg = 0,
  transferInKg = 0,
}: AdjustedBiomassInputs): number {
  const gain =
    Number(liveHarvestKg) +
    Number(closingStandingKg) +
    Number(mortalityKg) +
    Number(transferOutKg) -
    Number(initialStockedKg) -
    Number(transferInKg);
  return Math.round(gain * 100) / 100;
}

export function calcApparentFCR(
  feedConsumedKg: number,
  biomassGainKg: number | null | undefined
): EstimatedMetricResult<number> {
  const feed = Number(feedConsumedKg) || 0;
  const gain = Number(biomassGainKg) || 0;
  if (feed <= 0 || gain <= 0) {
    return {
      value: null,
      status: 'INSUFFICIENT_DATA',
      isEstimated: true,
      labelBn: 'পর্যাপ্ত তথ্য নেই',
      labelEn: 'Insufficient data',
    };
  }
  const fcr = Math.round((feed / gain) * 100) / 100;
  return {
    value: fcr,
    status: 'ESTIMATED',
    isEstimated: true,
    labelBn: `~${fcr} (আনুমানিক)`,
    labelEn: `~${fcr} (Est.)`,
  };
}

export function evaluateWaterQualityFlag(reading: {
  dissolvedOxygenMgL?: number | null;
  ammoniaMgL?: number | null;
  ph?: number | null;
}): 'normal' | 'warning' | 'critical' {
  const doVal = reading.dissolvedOxygenMgL;
  const nh3 = reading.ammoniaMgL;
  const ph = reading.ph;

  if (
    (typeof doVal === 'number' && doVal < 3.0) ||
    (typeof nh3 === 'number' && nh3 >= 0.8)
  ) {
    return 'critical';
  }
  if (
    (typeof doVal === 'number' && doVal < 4.5) ||
    (typeof nh3 === 'number' && nh3 >= 0.35) ||
    (typeof ph === 'number' && (ph < 6.5 || ph > 8.8))
  ) {
    return 'warning';
  }
  return 'normal';
}

export interface CycleProductionSummary {
  totalStockedCount: number;
  totalInitialBiomassKg: number;
  transferInCount: number;
  transferOutCount: number;
  transferInKg: number;
  transferOutKg: number;
  mortalityCount: number;
  mortalityKg: number;
  partialHarvestCount: number;
  partialHarvestKg: number;
  finalHarvestCount: number;
  finalHarvestKg: number;
  totalHarvestedCount: number;
  totalHarvestedKg: number;
  totalFeedConsumedKg: number;
  estimatedSurvivingCount: number;
  survivalRate: EstimatedMetricResult<number>;
  standingBiomass: EstimatedMetricResult<number>;
  adjustedBiomassGainKg: number | null;
  apparentFCR: EstimatedMetricResult<number>;
  isEstimated: true;
}

export function computeCycleProductionSummary(params: {
  stockingEvents: readonly StockingEvent[];
  transfersIn: readonly FishTransfer[];
  transfersOut: readonly FishTransfer[];
  mortalityLogs: readonly MortalityLog[];
  harvests: readonly Harvest[];
  feedLogs: readonly FeedLog[];
  latestGrowthSample?: GrowthSample | null;
}): CycleProductionSummary {
  const totalStockedCount = params.stockingEvents.reduce(
    (sum, ev) => sum + Number(ev.fingerlingCount || 0),
    0
  );
  const totalInitialBiomassKg =
    Math.round(
      params.stockingEvents.reduce(
        (sum, ev) =>
          sum +
          (Number(ev.initialBiomassKg) > 0
            ? Number(ev.initialBiomassKg)
            : calcInitialBiomassKg(
                ev.fingerlingCount,
                ev.avgInitialWeight,
                ev.weightUnit
              )),
        0
      ) * 100
    ) / 100;

  const transferInCount = params.transfersIn.reduce(
    (s, tr) => s + Number(tr.fishCount || 0),
    0
  );
  const transferOutCount = params.transfersOut.reduce(
    (s, tr) => s + Number(tr.fishCount || 0),
    0
  );
  const transferInKg =
    Math.round(
      params.transfersIn.reduce((s, tr) => s + Number(tr.estimatedWeightKg || 0), 0) * 100
    ) / 100;
  const transferOutKg =
    Math.round(
      params.transfersOut.reduce((s, tr) => s + Number(tr.estimatedWeightKg || 0), 0) * 100
    ) / 100;

  const mortalityCount = params.mortalityLogs.reduce(
    (s, m) => s + Number(m.mortalityCount || 0),
    0
  );
  const mortalityKg =
    Math.round(
      params.mortalityLogs.reduce((s, m) => s + Number(m.estimatedWeightKg || 0), 0) * 100
    ) / 100;

  let partialHarvestCount = 0;
  let partialHarvestKg = 0;
  let finalHarvestCount = 0;
  let finalHarvestKg = 0;
  for (const h of params.harvests) {
    if (h.harvestType === 'FINAL') {
      finalHarvestCount += Number(h.fishCount || 0);
      finalHarvestKg += Number(h.totalWeightKg || 0);
    } else {
      partialHarvestCount += Number(h.fishCount || 0);
      partialHarvestKg += Number(h.totalWeightKg || 0);
    }
  }
  const totalHarvestedCount = partialHarvestCount + finalHarvestCount;
  const totalHarvestedKg =
    Math.round((partialHarvestKg + finalHarvestKg) * 100) / 100;

  const totalFeedConsumedKg =
    Math.round(
      params.feedLogs.reduce((s, fl) => s + Number(fl.quantityKg || 0), 0) * 100
    ) / 100;

  const estimatedSurvivingCount = calcEstimatedSurvivingCount({
    stocked: totalStockedCount,
    transferIn: transferInCount,
    mortality: mortalityCount,
    liveHarvest: totalHarvestedCount,
    transferOut: transferOutCount,
  });

  const survivalRate = calcSurvivalRatePercent({
    survivingCount: estimatedSurvivingCount,
    totalEntryCount: totalStockedCount + transferInCount,
  });

  const meanWeightG =
    params.latestGrowthSample?.avgWeightG ??
    (params.stockingEvents.length > 0 && estimatedSurvivingCount > 0 && totalHarvestedCount === 0
      ? params.stockingEvents[params.stockingEvents.length - 1].avgInitialWeightG
      : null);

  const standingBiomass = calcEstimatedStandingBiomassDetailed(
    estimatedSurvivingCount,
    meanWeightG
  );

  // Never compute bogus FCR or gain if initial stocking hasn't happened or closing standing weight is missing while fish remain
  const hasClosingWeight =
    estimatedSurvivingCount === 0 || standingBiomass.value !== null;
  const adjustedBiomassGainKg =
    totalInitialBiomassKg > 0 && hasClosingWeight
      ? calcAdjustedBiomassGainKg({
          liveHarvestKg: totalHarvestedKg,
          closingStandingKg: standingBiomass.value ?? 0,
          mortalityKg,
          transferOutKg,
          initialStockedKg: totalInitialBiomassKg,
          transferInKg,
        })
      : null;

  const apparentFCR = calcApparentFCR(
    totalFeedConsumedKg,
    adjustedBiomassGainKg
  );

  return {
    totalStockedCount,
    totalInitialBiomassKg,
    transferInCount,
    transferOutCount,
    transferInKg,
    transferOutKg,
    mortalityCount,
    mortalityKg,
    partialHarvestCount,
    partialHarvestKg: Math.round(partialHarvestKg * 100) / 100,
    finalHarvestCount,
    finalHarvestKg: Math.round(finalHarvestKg * 100) / 100,
    totalHarvestedCount,
    totalHarvestedKg,
    totalFeedConsumedKg,
    estimatedSurvivingCount,
    survivalRate,
    standingBiomass,
    adjustedBiomassGainKg,
    apparentFCR,
    isEstimated: true,
  };
}
