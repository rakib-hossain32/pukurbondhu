/**
 * PukurBondhu Automated Verification Suite (Phase 12)
 * Run with: node tests/verify-pukurbondhu.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createInitialState,
  SCREEN_CATALOG,
  EDGE_STATES,
  FLOWS,
  PERSONAS,
  SYNC_STATES,
} from '../prototype/js/data.js';
import {
  convertArea,
  calcInitialBiomassKg,
  calcEstimatedSurvivingCount,
  calcAdjustedBiomassGainKg,
  calcApparentFCR,
  calcInventoryBalance,
  calcFinancialSummary,
  getFarmScopedPonds,
  getPondFilterCounts,
  getVisiblePonds,
  getQuickRecordActions,
} from '../prototype/js/domain.js';
import { renderBottomNav } from '../prototype/js/components.js';
import {
  renderS01, renderS02, renderS03, renderS04, renderS05,
  renderS06A, renderS06B, renderS06C, renderS07, renderS08,
} from '../prototype/js/screens-foundation.js';
import {
  renderS09, renderS10, renderS11, renderS12, renderS13,
  renderS14, renderS15, renderS16, renderS17,
} from '../prototype/js/screens-operations.js';
import {
  renderS18, renderS19, renderS20, renderS21, renderS22,
  renderS23, renderS24, renderS25, renderS26, renderS27,
  renderS28, renderS29,
} from '../prototype/js/screens-team.js';
import { DS_PAGES, renderDesignSystemPage } from '../prototype/js/design-system-pages.js';
import { stateArtworkSvg } from '../prototype/js/icons.js';

const RENDERERS = {
  S01: renderS01, S02: renderS02, S03: renderS03, S04: renderS04, S05: renderS05,
  S06A: renderS06A, S06B: renderS06B, S06C: renderS06C, S07: renderS07, S08: renderS08,
  S09: renderS09, S10: renderS10, S11: renderS11, S12: renderS12, S13: renderS13,
  S14: renderS14, S15: renderS15, S16: renderS16, S17: renderS17, S18: renderS18,
  S19: renderS19, S20: renderS20, S21: renderS21, S22: renderS22, S23: renderS23,
  S24: renderS24, S25: renderS25, S26: renderS26, S27: renderS27, S28: renderS28,
  S29: renderS29,
};

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
}

// 1. Token JSON & Font Assets Check
test('Tokens JSON & local font assets exist', () => {
  const tokens = JSON.parse(fs.readFileSync('tokens/pukurbondhu.tokens.json', 'utf8'));
  assert.equal(tokens.color.brand.deepTeal.value, '#0B6657');
  assert.equal(tokens.color.brand.forestText.value, '#174A3E');
  assert.equal(tokens.color.brand.warmAccent.value, '#D99C2B');
  for (const w of ['400', '500', '600', '700']) {
    assert.ok(fs.existsSync(`prototype/assets/fonts/noto-sans-bengali-bengali-${w}-normal.woff2`));
    assert.ok(fs.existsSync(`prototype/assets/fonts/inter-latin-${w}-normal.woff2`));
  }
});

// 2. Domain Formulas & PRD §24.6 Calculations
test('Area conversions (Decimal / Acre / Bigha / Hectare)', () => {
  assert.equal(convertArea(1, 'acre', 'decimal'), 100);
  assert.equal(convertArea(1, 'bigha', 'decimal', 33), 33);
  assert.equal(convertArea(66, 'decimal', 'bigha', 33), 2);
});

test('PRD §9.3 Biomass Gain & Apparent FCR worked example', () => {
  const initBio = calcInitialBiomassKg(10000, 4);
  assert.equal(initBio, 40);
  const gain = calcAdjustedBiomassGainKg({
    liveHarvestKg: 300,
    closingStandingKg: 100,
    mortalityKg: 10,
    initialStockedKg: initBio,
  });
  assert.equal(gain, 370);
  const fcr = calcApparentFCR(450, gain);
  assert.equal(fcr.status, 'ESTIMATED');
  assert.equal(fcr.value, 1.22);
  const missingFcr = calcApparentFCR(450, 0);
  assert.equal(missingFcr.status, 'INSUFFICIENT_DATA');
});

test('Surviving fish count & Inventory closing balance', () => {
  assert.equal(calcEstimatedSurvivingCount({ stocked: 4500, mortality: 4, liveHarvest: 820 }), 3676);
  assert.equal(calcInventoryBalance({ opening: 100, purchased: 400, consumed: 320, adjusted: -5 }), 175);
});

test('Financial summary prevents feed double-count & separates Cash vs Revenue', () => {
  const fin = calcFinancialSummary({
    sales: [{ netTotal: 50000, received: 30000, due: 20000 }],
    expenses: [
      { amount: 6000, isInventoryPurchase: true, paymentStatus: 'paid', voided: false },
      { amount: 2000, isInventoryPurchase: false, paymentStatus: 'paid', voided: false },
      { amount: 9999, isInventoryPurchase: false, paymentStatus: 'paid', voided: true },
    ],
    feedLogs: [{ cost: 1200 }],
  });
  assert.equal(fin.totalRevenue, 50000);
  assert.equal(fin.cashReceived, 30000);
  assert.equal(fin.totalReceivable, 20000);
  assert.equal(fin.totalOperatingExpenses, 3200); // 2000 + 1200 (not 6000 + 1200!)
  assert.equal(fin.estimatedOperatingProfit, 46800);
});

// 3. Pond List Bug Regression & Consistency Tests
test('Pond List farm-1 counts match rendered records and filters', () => {
  const st = createInitialState();
  const counts = getPondFilterCounts(st);
  assert.equal(counts.all, 4);
  assert.equal(counts.active, 3);
  assert.equal(counts.alert, 1);
  assert.equal(counts.idle, 1);

  assert.equal(getVisiblePonds(st).length, 4);
  st.pondFilter = 'active';
  assert.equal(getVisiblePonds(st).length, 3);
  st.pondFilter = 'alert';
  assert.equal(getVisiblePonds(st).length, 1);
  st.pondFilter = 'idle';
  assert.equal(getVisiblePonds(st).length, 1);

  st.pondFilter = 'all';
  st.pondSearchQuery = 'Tilapia';
  assert.equal(getVisiblePonds(st).length, 1);
  st.pondSearchQuery = 'পাঙ্গাস';
  assert.equal(getVisiblePonds(st).length, 1);
});

test('Pond List farm-2 shows 2 real ponds and never renders blank list', () => {
  const st = createInitialState();
  st.selectedFarmId = 'farm-2';
  const counts = getPondFilterCounts(st);
  assert.equal(counts.all, 2);
  const html = renderS06A(st);
  assert.ok(html.includes('হ্যাচারি পুকুর ০১'));
  assert.ok(html.includes('হ্যাচারি পুকুর ০২'));
  assert.ok(html.includes('সকল (২)'));
  assert.ok(!html.includes('সকল (৪)'));
});

test('Pond List renders contextual empty state when search/farm has 0 ponds', () => {
  const st = createInitialState();
  st.pondSearchQuery = 'রুই-৯৯-নাই';
  const html = renderS06A(st);
  assert.ok(html.includes('ফিল্টার অনুযায়ী কোনো পুকুর পাওয়া যায়নি'));
});

test('Worker persona scopes Pond List to assigned ponds only', () => {
  const st = createInitialState();
  st.persona = 'worker';
  const scoped = getFarmScopedPonds(st);
  assert.equal(scoped.length, 2);
});

// 4. All 31 Screens × 4 Personas Render & Permission Isolation
test('All 31 screens render cleanly across all 4 personas with strict financial privacy', () => {
  for (const p of Object.keys(PERSONAS)) {
    const st = createInitialState();
    st.persona = p;
    for (const s of SCREEN_CATALOG) {
      const html = RENDERERS[s.id](st);
      assert.ok(html && html.length > 80, `Empty render on ${s.id} for ${p}`);
      if (p === 'worker' && ['S04', 'S14', 'S15', 'S16', 'S17'].includes(s.id)) {
        assert.ok(!html.includes('১,৮৫,০০০'), `Finance leak in ${s.id} for worker`);
        assert.ok(!html.includes('৳৫০,০০০'), `Profit leak in ${s.id} for worker`);
      }
      if (p === 'manager' && s.id === 'S04') {
        assert.ok(!html.includes('১,৮৫,০০০'), 'Owner revenue leaked to Manager dashboard');
      }
    }
  }
});

// 5. Distinct Role Dashboards & Central Quick Record Action
test('All 4 role dashboards are genuinely distinct', () => {
  const outputs = Object.keys(PERSONAS).map((p) => {
    const st = createInitialState();
    st.persona = p;
    return renderS04(st);
  });
  assert.equal(new Set(outputs).size, 4);
});

test('Role-specific 3D WebP hero assets exist locally and render cleanly per persona', () => {
  const expectedAssets = {
    owner: 'assets/illustrations/dashboard/owner-aquaculture.webp',
    manager: 'assets/illustrations/dashboard/manager-operations.webp',
    worker: 'assets/illustrations/dashboard/worker-feeding.webp',
    accountant: 'assets/illustrations/dashboard/accountant-harvest.webp',
  };
  for (const [role, relPath] of Object.entries(expectedAssets)) {
    assert.ok(fs.existsSync(`prototype/${relPath}`), `Missing WebP hero asset prototype/${relPath}`);
    const st = createInitialState();
    st.persona = role;
    const html = renderS04(st);
    assert.ok(html.includes(relPath), `Role ${role} did not render its dedicated 3D hero asset`);
    assert.ok(html.includes('onerror="this.style.display=\'none\'"'), `Missing image error fallback on ${role}`);
  }
});

test('Central Quick Record action uses bespoke Signature Squircle & role-specific sheet actions', () => {
  const st = createInitialState();
  for (const p of Object.keys(PERSONAS)) {
    st.persona = p;
    const navHtml = renderBottomNav(st, 'home');
    assert.ok(navHtml.includes('bnav-signature-squircle'), `Missing signature squircle for ${p}`);
    assert.ok(navHtml.includes('data-action="open-record-sheet"'), `Missing bottom sheet trigger for ${p}`);
    assert.ok(!navHtml.includes('M12 5v14M5 12h14'), `Generic plus icon must not be used in ${p} bottom nav`);
    const actions = getQuickRecordActions(p);
    assert.equal(actions.length, 4);
  }
  assert.equal(getQuickRecordActions('owner')[0].titleEn, 'Add Farm');
  assert.equal(getQuickRecordActions('manager')[0].titleEn, 'Record Feeding');
  assert.equal(getQuickRecordActions('worker')[1].titleEn, 'Complete Task');
  assert.equal(getQuickRecordActions('accountant')[2].titleEn, 'Record Payment');
});

// 6. Sync States, Edge States & Design System Pages
test('All 7 sync states, 21 edge states, 6 flows, and 17 DS pages present', () => {
  assert.equal(Object.keys(SYNC_STATES).length, 7);
  assert.equal(EDGE_STATES.length, 21);
  assert.equal(FLOWS.length, 6);
  assert.equal(DS_PAGES.length, 17);
  for (const p of DS_PAGES) {
    assert.ok(renderDesignSystemPage(p.id).length > 50);
  }
});

test('Signature button system, reduced motion, custom SVG artwork, and 8 design-system docs exist', () => {
  const css = fs.readFileSync('prototype/styles.css', 'utf8');
  for (const cls of ['.pb-btn-primary', '.pb-btn-secondary', '.pb-btn-soft', '.pb-btn-danger', '.pb-toggle', '.bnav-signature-squircle', 'prefers-reduced-motion']) {
    assert.ok(css.includes(cls), `Missing CSS rule ${cls}`);
  }
  for (const kind of ['pond', 'success', 'warning', 'danger', 'offline', 'ledger']) {
    assert.ok(stateArtworkSvg(kind).includes('<svg'));
  }
  const docs = ['MASTER.md', 'BUTTON_SYSTEM.md', 'COMPONENT_SYSTEM.md', 'TYPOGRAPHY_SYSTEM.md', 'NAVIGATION_SYSTEM.md', 'INTERACTION_GUIDELINES.md', 'ROLE_DASHBOARD_GUIDELINES.md', 'DEVELOPER_HANDOFF.md'];
  for (const f of docs) {
    assert.ok(fs.existsSync(`docs/design-system/${f}`), `Missing doc ${f}`);
  }
});

console.log(`ALL ${passed} AUTOMATED TEST SUITES PASSED (31 screens × 4 personas = 124 renders verified).`);
