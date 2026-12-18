import type { Expense, FeedLog, Harvest, Payment, Sale } from '@/types/domain';

export interface FinancialSummary {
  totalRevenue: number;
  cashReceived: number;
  totalReceivable: number;
  nonFeedPurchaseExpenses: number;
  feedConsumedCost: number;
  totalOperatingExpenses: number;
  totalCashExpensesPaid: number;
  estimatedOperatingProfit: number;
  isEstimated: true;
}

function roundMoney(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * Financial calculations enforcing feed double-count prevention (PRD §9.4)
 * and strict separation of Booked Revenue vs Cash Received vs Receivables.
 */
export function calcFinancialSummary(params: {
  sales?: readonly Sale[];
  expenses?: readonly Expense[];
  feedLogs?: readonly FeedLog[];
}): FinancialSummary {
  const activeSales = (params.sales ?? []).filter((s) => !s.voided);
  const activeExpenses = (params.expenses ?? []).filter((e) => !e.voided);
  const feedLogs = params.feedLogs ?? [];

  const nonFeedPurchaseExpenses = roundMoney(
    activeExpenses
      .filter((e) => !e.isInventoryPurchase)
      .reduce((sum, e) => sum + Number(e.amount || 0), 0)
  );

  const feedConsumedCost = roundMoney(
    feedLogs.reduce((sum, f) => sum + Number(f.costSnapshot || 0), 0)
  );

  const totalOperatingExpenses = roundMoney(
    nonFeedPurchaseExpenses + feedConsumedCost
  );

  const totalCashExpensesPaid = roundMoney(
    activeExpenses
      .filter((e) => e.paymentStatus === 'paid')
      .reduce((sum, e) => sum + Number(e.amount || 0), 0)
  );

  const totalRevenue = roundMoney(
    activeSales.reduce((sum, s) => sum + Number(s.netTotal || 0), 0)
  );
  const cashReceived = roundMoney(
    activeSales.reduce((sum, s) => sum + Number(s.receivedAmount || 0), 0)
  );
  const totalReceivable = roundMoney(
    activeSales.reduce((sum, s) => sum + Number(s.dueAmount || 0), 0)
  );
  const estimatedOperatingProfit = roundMoney(totalRevenue - totalOperatingExpenses);

  return {
    totalRevenue,
    cashReceived,
    totalReceivable,
    nonFeedPurchaseExpenses,
    feedConsumedCost,
    totalOperatingExpenses,
    totalCashExpensesPaid,
    estimatedOperatingProfit,
    isEstimated: true,
  };
}

export function recalculateSalePaymentState(
  netTotal: number,
  payments: readonly Pick<Payment, 'amount' | 'voided'>[]
): { receivedAmount: number; dueAmount: number } {
  const safeNet = Math.max(0, roundMoney(Number(netTotal) || 0));
  const paid = roundMoney(
    payments
      .filter((p) => !p.voided)
      .reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0)
  );
  const receivedAmount = Math.min(safeNet, paid);
  const dueAmount = Math.max(0, roundMoney(safeNet - receivedAmount));
  return { receivedAmount, dueAmount };
}

export type ReportPeriodKey = 'daily' | 'weekly' | 'monthly' | 'cycle' | 'custom';

export interface FinancialReportSeriesPoint {
  periodKey: string;
  labelBn: string;
  revenue: number;
  expenses: number;
}

export interface FilteredFinancialReport {
  summary: FinancialSummary;
  harvestWeightKg: number;
  harvestFishCount: number;
  activeSaleCount: number;
  activeExpenseCount: number;
  feedLogCount: number;
  feedConsumedKg: number;
  series: FinancialReportSeriesPoint[];
}

function addDaysToIso(isoDate: string, deltaDays: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

const BN_MONTHS: Record<string, string> = {
  '01': 'জানু',
  '02': 'ফেব্রু',
  '03': 'মার্চ',
  '04': 'এপ্রি',
  '05': 'মে',
  '06': 'জুন',
  '07': 'জুলাই',
  '08': 'আগস্ট',
  '09': 'সেপ্টে',
  '10': 'অক্টো',
  '11': 'নভে',
  '12': 'ডিসে',
};

export function computeFilteredFinancialReport(params: {
  sales?: readonly Sale[];
  expenses?: readonly Expense[];
  feedLogs?: readonly FeedLog[];
  harvests?: readonly Harvest[];
  period: ReportPeriodKey;
  referenceDate?: string;
  pondId?: string | null;
  cycleId?: string | null;
  startDate?: string;
  endDate?: string;
}): FilteredFinancialReport {
  const refDate = params.referenceDate ?? '2026-12-17';

  let rangeStart = '0000-01-01';
  let rangeEnd = '9999-12-31';
  if (params.period === 'daily') {
    rangeStart = refDate;
    rangeEnd = refDate;
  } else if (params.period === 'weekly') {
    rangeStart = addDaysToIso(refDate, -6);
    rangeEnd = refDate;
  } else if (params.period === 'monthly') {
    rangeStart = addDaysToIso(refDate, -29);
    rangeEnd = refDate;
  } else if (params.period === 'custom') {
    rangeStart = params.startDate && /^\d{4}-\d{2}-\d{2}$/.test(params.startDate) ? params.startDate : '0000-01-01';
    rangeEnd = params.endDate && /^\d{4}-\d{2}-\d{2}$/.test(params.endDate) ? params.endDate : '9999-12-31';
  }

  const matchesScope = (item: { pondId: string | null; cycleId: string | null }, dateStr: string): boolean => {
    if (params.pondId && item.pondId !== params.pondId) return false;
    if (params.period === 'cycle' && params.cycleId && item.cycleId !== params.cycleId) {
      return false;
    }
    if (params.cycleId && params.period !== 'cycle' && item.cycleId && item.cycleId !== params.cycleId) {
      // Allow farm/pond-level records with null cycleId inside date filters, block mismatched cycle records when specific cycle selected
      return false;
    }
    if (params.period !== 'cycle') {
      if (dateStr < rangeStart || dateStr > rangeEnd) return false;
    }
    return true;
  };

  const filteredSales = (params.sales ?? []).filter(
    (s) => !s.voided && matchesScope(s, s.saleDate)
  );
  const filteredExpenses = (params.expenses ?? []).filter(
    (e) => !e.voided && matchesScope(e, e.expenseDate)
  );
  const filteredFeedLogs = (params.feedLogs ?? []).filter((f) =>
    matchesScope(f, f.feedDate)
  );
  const filteredHarvests = (params.harvests ?? []).filter((h) =>
    matchesScope(h, h.harvestDate)
  );

  const summary = calcFinancialSummary({
    sales: filteredSales,
    expenses: filteredExpenses,
    feedLogs: filteredFeedLogs,
  });

  const harvestWeightKg = roundMoney(
    filteredHarvests.reduce((sum, h) => sum + Number(h.totalWeightKg || 0), 0)
  );
  const harvestFishCount = filteredHarvests.reduce(
    (sum, h) => sum + Number(h.fishCount || 0),
    0
  );
  const feedConsumedKg = roundMoney(
    filteredFeedLogs.reduce((sum, f) => sum + Number(f.quantityKg || 0), 0)
  );

  // Build chronological series grouped by YYYY-MM (or YYYY-MM-DD for short ranges)
  const useDailyBuckets = params.period === 'daily' || params.period === 'weekly';
  const buckets = new Map<string, { revenue: number; expenses: number }>();
  const ensureBucket = (key: string) => {
    let entry = buckets.get(key);
    if (!entry) {
      entry = { revenue: 0, expenses: 0 };
      buckets.set(key, entry);
    }
    return entry;
  };

  for (const s of filteredSales) {
    const k = useDailyBuckets ? s.saleDate : s.saleDate.slice(0, 7);
    ensureBucket(k).revenue += Number(s.netTotal || 0);
  }
  for (const e of filteredExpenses) {
    if (e.isInventoryPurchase) continue;
    const k = useDailyBuckets ? e.expenseDate : e.expenseDate.slice(0, 7);
    ensureBucket(k).expenses += Number(e.amount || 0);
  }
  for (const fl of filteredFeedLogs) {
    const k = useDailyBuckets ? fl.feedDate : fl.feedDate.slice(0, 7);
    ensureBucket(k).expenses += Number(fl.costSnapshot || 0);
  }

  const series: FinancialReportSeriesPoint[] = [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, val]) => {
      const labelBn = useDailyBuckets
        ? key.slice(5)
        : BN_MONTHS[key.slice(5, 7)] ?? key;
      return {
        periodKey: key,
        labelBn,
        revenue: roundMoney(val.revenue),
        expenses: roundMoney(val.expenses),
      };
    });

  return {
    summary,
    harvestWeightKg,
    harvestFishCount,
    activeSaleCount: filteredSales.length,
    activeExpenseCount: filteredExpenses.length,
    feedLogCount: filteredFeedLogs.length,
    feedConsumedKg,
    series,
  };
}
