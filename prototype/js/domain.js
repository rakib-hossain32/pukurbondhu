/**
 * PukurBondhu Pure Domain Calculations & Selectors
 * Aligned with PRD Section 9 (Business Rules & Formulas) and Section 24.6 (Test Dataset).
 */

export const AREA_TO_DECIMAL = {
  decimal: 1,
  acre: 100,
  hectare: 247.105,
  bigha: 33, // Configurable regional Bangladesh standard (33 decimal)
};

export function convertArea(value, fromUnit = 'decimal', toUnit = 'decimal', bighaDecimal = 33) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  const factors = { ...AREA_TO_DECIMAL, bigha: bighaDecimal };
  const inDecimal = num * (factors[fromUnit] || 1);
  const target = inDecimal / (factors[toUnit] || 1);
  return Math.round(target * 100) / 100;
}

export function calcInitialBiomassKg(stockedCount, avgWeightG) {
  const c = Number(stockedCount) || 0;
  const w = Number(avgWeightG) || 0;
  if (c <= 0 || w <= 0) return 0;
  return Math.round(((c * w) / 1000) * 100) / 100;
}

export function calcEstimatedSurvivingCount({
  stocked = 0,
  transferIn = 0,
  mortality = 0,
  liveHarvest = 0,
  transferOut = 0,
}) {
  const raw = Number(stocked) + Number(transferIn) - Number(mortality) - Number(liveHarvest) - Number(transferOut);
  return Math.max(0, Math.round(raw));
}

export function calcEstimatedStandingBiomassKg(survivingCount, latestMeanWeightG) {
  const c = Number(survivingCount) || 0;
  const w = Number(latestMeanWeightG) || 0;
  if (c <= 0 || w <= 0) return 0;
  return Math.round(((c * w) / 1000) * 10) / 10;
}

export function calcAdjustedBiomassGainKg({
  liveHarvestKg = 0,
  closingStandingKg = 0,
  mortalityKg = 0,
  transferOutKg = 0,
  initialStockedKg = 0,
  transferInKg = 0,
}) {
  const gain =
    Number(liveHarvestKg) +
    Number(closingStandingKg) +
    Number(mortalityKg) +
    Number(transferOutKg) -
    Number(initialStockedKg) -
    Number(transferInKg);
  return Math.round(gain * 100) / 100;
}

export function calcApparentFCR(feedConsumedKg, biomassGainKg) {
  const feed = Number(feedConsumedKg) || 0;
  const gain = Number(biomassGainKg) || 0;
  if (feed <= 0 || gain <= 0) {
    return { value: null, status: 'INSUFFICIENT_DATA', labelBn: 'পর্যাপ্ত তথ্য নেই', labelEn: 'Insufficient data' };
  }
  const fcr = Math.round((feed / gain) * 100) / 100;
  return { value: fcr, status: 'ESTIMATED', labelBn: `~${fcr} (আনুমানিক)`, labelEn: `~${fcr} (Est.)` };
}

export function calcInventoryBalance({
  opening = 0,
  purchased = 0,
  returned = 0,
  transferIn = 0,
  consumed = 0,
  spoiled = 0,
  transferOut = 0,
  adjusted = 0,
}) {
  const bal =
    Number(opening) +
    Number(purchased) +
    Number(returned) +
    Number(transferIn) -
    Number(consumed) -
    Number(spoiled) -
    Number(transferOut) +
    Number(adjusted);
  return Math.round(bal * 100) / 100;
}

/**
 * Financial calculations enforcing feed double-count prevention & Cash vs Revenue separation.
 */
export function calcFinancialSummary({ sales = [], expenses = [], feedLogs = [] }) {
  const activeExpenses = expenses.filter((e) => !e.voided);
  const nonFeedPurchaseExpenses = activeExpenses
    .filter((e) => !e.isInventoryPurchase)
    .reduce((s, e) => s + Number(e.amount || 0), 0);

  const feedConsumedCost = feedLogs.reduce((s, f) => s + Number(f.cost || 0), 0);
  const totalOperatingExpenses = nonFeedPurchaseExpenses + feedConsumedCost;

  const totalCashExpensesPaid = activeExpenses
    .filter((e) => e.paymentStatus === 'paid' || e.statusTone === 'positive')
    .reduce((s, e) => s + Number(e.amount || 0), 0);

  const totalRevenue = sales.reduce((s, x) => s + Number(x.netTotal || 0), 0);
  const cashReceived = sales.reduce((s, x) => s + Number(x.received || 0), 0);
  const totalReceivable = sales.reduce((s, x) => s + Number(x.due || 0), 0);
  const estimatedOperatingProfit = totalRevenue - totalOperatingExpenses;

  return {
    totalRevenue,
    cashReceived,
    totalReceivable,
    nonFeedPurchaseExpenses,
    feedConsumedCost,
    totalOperatingExpenses,
    totalCashExpensesPaid,
    estimatedOperatingProfit,
  };
}

/**
 * Single Source of Truth for Pond List (Fixes S06A blank list & count mismatch).
 */
export function getFarmScopedPonds(state) {
  const allActive = (state.ponds || []).filter(
    (p) => p.farmId === state.selectedFarmId && p.status !== 'ARCHIVED'
  );
  if (state.persona === 'worker') {
    const allowed = state.workerAssignedPondIds || ['pond-1', 'pond-3'];
    return allActive.filter((p) => allowed.includes(p.id));
  }
  return allActive;
}

export function getPondFilterCounts(state) {
  const ponds = getFarmScopedPonds(state);
  return {
    all: ponds.length,
    active: ponds.filter((p) => Boolean(p.cycleId)).length,
    alert: ponds.filter((p) => p.latestWater?.status === 'warning' || p.latestWater?.do < 4.5).length,
    idle: ponds.filter((p) => !p.cycleId).length,
  };
}

export function getVisiblePonds(state) {
  const ponds = getFarmScopedPonds(state);
  const filter = state.pondFilter || 'all';
  const query = (state.pondSearchQuery || '').trim().toLowerCase();

  return ponds.filter((p) => {
    if (filter === 'active' && !p.cycleId) return false;
    if (filter === 'alert' && !(p.latestWater?.status === 'warning' || p.latestWater?.do < 4.5)) return false;
    if (filter === 'idle' && Boolean(p.cycleId)) return false;

    if (query) {
      const hay = `${p.nameBn} ${p.nameEn} ${p.speciesBn} ${p.speciesEn} ${p.cycleNameBn || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

export function getQuickRecordActions(personaKey) {
  switch (personaKey) {
    case 'owner':
      return [
        { screen: 'S05', icon: 'home', titleBn: 'নতুন খামার যোগ', titleEn: 'Add Farm', subBn: 'জেলা, উপজেলা ও ধরনসহ খামার তৈরি' },
        { screen: 'S06C', icon: 'pond', titleBn: 'নতুন পুকুর যোগ', titleEn: 'Add Pond', subBn: 'আয়তন (শতাংশ/বিঘা), গভীরতা ও ধরন' },
        { screen: 'S14', icon: 'wallet', titleBn: 'খরচ লিখুন', titleEn: 'Add Expense', subBn: 'পোনা, চুন, মজুরি বা অন্যান্য খরচ' },
        { screen: 'S15', icon: 'scale', titleBn: 'মাছ আহরণ ও বিক্রি', titleEn: 'Add Harvest', subBn: 'আংশিক বা চূড়ান্ত আহরণ ও বিক্রয়' },
      ];
    case 'manager':
      return [
        { screen: 'S09', icon: 'feed', titleBn: 'দ্রুত খাদ্য এন্ট্রি', titleEn: 'Record Feeding', subBn: 'পুকুর ও চাষ চক্র অনুযায়ী খাদ্য লগ' },
        { screen: 'S11', icon: 'droplet', titleBn: 'পানির গুণমান পরীক্ষা', titleEn: 'Record Water Test', subBn: 'pH, অক্সিজেন, তাপমাত্রা ও অ্যামোনিয়া' },
        { screen: 'S12', icon: 'alert', titleBn: 'মৃত্যুহার ও স্বাস্থ্য লগ', titleEn: 'Report Mortality', subBn: 'লক্ষণ, সংখ্যা ও বিশেষজ্ঞ নোট' },
        { screen: 'S21', icon: 'check', titleBn: 'কর্মী কাজ নির্ধারণ', titleEn: 'Assign Task', subBn: 'পুকুরভিত্তিক দৈনিক কাজ বণ্টন' },
      ];
    case 'worker':
      return [
        { screen: 'S09', icon: 'feed', titleBn: 'খাদ্য এন্ট্রি দিন', titleEn: 'Record Feeding', subBn: 'নির্ধারিত পুকুরে দৈনিক খাদ্য লিখুন' },
        { screen: 'S21', icon: 'check', titleBn: 'কাজ সম্পন্ন করুন', titleEn: 'Complete Task', subBn: 'আজকের নির্ধারিত কাজ শেষ চিহ্নিত করুন' },
        { screen: 'S12', icon: 'alert', titleBn: 'মাছের সমস্যা জানান', titleEn: 'Report Fish Issue', subBn: 'অস্বাভাবিক সাঁতার বা মৃত্যুহার জানান' },
        { screen: 'S11', icon: 'droplet', titleBn: 'পানির পর্যবেক্ষণ লিখুন', titleEn: 'Submit Observation', subBn: 'পানির রঙ, তাপমাত্রা বা রিডিং' },
      ];
    case 'accountant':
      return [
        { screen: 'S14', icon: 'wallet', titleBn: 'খরচ লিখুন', titleEn: 'Add Expense', subBn: 'ভাউচার ও পরিশোধের অবস্থা অনুযায়ী' },
        { screen: 'S15', icon: 'scale', titleBn: 'বিক্রি এন্ট্রি দিন', titleEn: 'Record Sale', subBn: 'আড়ৎ বা ক্রেতার বিক্রয় হিসাব' },
        { screen: 'S16', icon: 'check', titleBn: 'পেমেন্ট গ্রহণ লিখুন', titleEn: 'Record Payment', subBn: 'নগদ/বিকাশ/ব্যাংক কিস্তি জমা' },
        { screen: 'S16', icon: 'report', titleBn: 'বকেয়া তালিকা দেখুন', titleEn: 'View Outstanding Balance', subBn: 'ক্রেতাদের কাছে বাকি পাওনা হিসাব' },
      ];
    default:
      return [];
  }
}
