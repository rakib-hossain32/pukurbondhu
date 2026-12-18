/**
 * PukurBondhu Interactive Prototype & Design System Workbench Controller
 */

import { icon, brandLogoSvg, stateArtworkSvg } from './icons.js';
import { createInitialState, SCREEN_CATALOG, FLOWS, EDGE_STATES, PERSONAS, SYNC_STATES, formatBDT } from './data.js';
import { t, renderBottomNav } from './components.js';
import { renderS01, renderS02, renderS03, renderS04, renderS05, renderS06A, renderS06B, renderS06C, renderS07, renderS08 } from './screens-foundation.js';
import { renderS09, renderS10, renderS11, renderS12, renderS13, renderS14, renderS15, renderS16, renderS17 } from './screens-operations.js';
import { renderS18, renderS19, renderS20, renderS21, renderS22, renderS23, renderS24, renderS25, renderS26, renderS27, renderS28, renderS29 } from './screens-team.js';
import { DS_PAGES, renderDesignSystemPage } from './design-system-pages.js';
import {
  getQuickRecordActions,
  convertArea,
  calcInitialBiomassKg,
  calcInventoryBalance,
  getFarmScopedPonds,
} from './domain.js';

const SCREEN_RENDERERS = {
  S01: renderS01, S02: renderS02, S03: renderS03, S04: renderS04, S05: renderS05,
  S06A: renderS06A, S06B: renderS06B, S06C: renderS06C, S07: renderS07, S08: renderS08, S09: renderS09,
  S10: renderS10, S11: renderS11, S12: renderS12, S13: renderS13, S14: renderS14,
  S15: renderS15, S16: renderS16, S17: renderS17, S18: renderS18, S19: renderS19,
  S20: renderS20, S21: renderS21, S22: renderS22, S23: renderS23, S24: renderS24,
  S25: renderS25, S26: renderS26, S27: renderS27, S28: renderS28, S29: renderS29,
};

const STORAGE_KEY = 'pukurbondhu_proto_state_v2';

function loadPersistedState() {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...createInitialState(), ...parsed };
    }
  } catch (_) {}
  return createInitialState();
}

function persistState() {
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (_) {}
}

let state = loadPersistedState();
state.quickFeedQty = 20;
let workbenchMode = 'prototype';
let currentDsPage = '00';
let dsCompState = 'default';
let atlasFilter = 'all';
let screenFilterText = '';
let lastUndoBackup = null;
let toastTimer = null;

function renderScreenHtml(sId, customState = state) {
  if (customState.edgeStatePreview) {
    const es = EDGE_STATES.find((e) => e.id === customState.edgeStatePreview);
    if (es) return renderEdgeStateScreen(customState, es);
  }
  const fn = SCREEN_RENDERERS[sId] || renderS04;
  return fn(customState);
}

function renderEdgeStateScreen(st, es) {
  const artMap = { positive: 'success', warning: 'warning', danger: 'danger', offline: 'offline', neutral: 'pond' };
  const artKind = artMap[es.tone] || 'pond';
  return `
    <header class="app-topbar">
      <div class="app-topbar-left">
        <button class="pb-icon-btn is-ghost" data-action="clear-edge-preview" type="button" aria-label="Back">${icon('chevronLeft', 22)}</button>
        <div>
          <div class="app-topbar-title">${es.id} · ${es.titleEn}</div>
          <div class="app-topbar-sub">${t(st, 'অবস্থা প্রিভিউ (Edge State)', 'Edge State Preview')}</div>
        </div>
      </div>
    </header>
    <div class="screen-pad">
      <div class="state-box">
        <div style="margin:0 auto 12px;display:flex;justify-content:center;">${stateArtworkSvg(artKind, 82)}</div>
        <div style="font-size:18px;font-weight:700;color:var(--pb-forest-text);margin-bottom:8px;">${es.titleBn}</div>
        <div style="font-size:14px;color:var(--pb-text-secondary);line-height:1.55;margin-bottom:18px;">${es.descBn}</div>
        <button class="pb-btn pb-btn-primary" data-action="resolve-edge-preview" data-nav="${es.action}" type="button">${es.ctaBn}</button>
        <button class="pb-btn pb-btn-secondary" style="margin-top:8px;" data-action="clear-edge-preview" type="button">${t(st, 'আগের স্ক্রিনে ফিরুন', 'Return to Screen')}</button>
      </div>
    </div>
  `;
}

function renderAll() {
  persistState();
  // Workbench Logo
  document.getElementById('wb-logo-slot').innerHTML = brandLogoSvg(32, 'teal');

  // Mode panels
  document.getElementById('view-prototype').classList.toggle('hidden', workbenchMode !== 'prototype');
  document.getElementById('view-design-system').classList.toggle('hidden', workbenchMode !== 'design-system');
  document.getElementById('view-screen-atlas').classList.toggle('hidden', workbenchMode !== 'screen-atlas');

  if (workbenchMode === 'prototype') {
    renderPrototypeView();
  } else if (workbenchMode === 'design-system') {
    renderDesignSystemView();
  } else {
    renderAtlasView();
  }
}

function renderPrototypeView() {
  // Device bezel size
  const bezel = document.getElementById('android-bezel');
  bezel.className = `android-bezel size-${state.deviceSize}`;

  // Statusbar dark on S01 Splash or Aquatic Hero canopies on S04
  const isSplash = state.currentScreen === 'S01' && !state.edgeStatePreview;
  const isHomeS04 = state.currentScreen === 'S04' && !state.edgeStatePreview;
  const sbEl = document.getElementById('android-statusbar');
  sbEl.classList.toggle('is-dark', isSplash);
  sbEl.classList.toggle('is-hero-dark', isHomeS04 && (state.persona === 'owner' || state.persona === 'manager'));
  sbEl.classList.toggle('is-hero-soft', isHomeS04 && state.persona === 'worker');
  document.querySelector('.android-gesturebar').classList.toggle('is-dark', isSplash);

  // Network indicator
  const netBadge = document.getElementById('sb-net-badge');
  if (state.syncState === 'offline') {
    netBadge.textContent = 'OFFLINE';
    netBadge.classList.add('is-offline');
  } else {
    netBadge.textContent = '4G';
    netBadge.classList.remove('is-offline');
  }

  // Screen content
  const mount = document.getElementById('app-screen-mount');
  mount.innerHTML = renderScreenHtml(state.currentScreen, state);
  mount.scrollTop = 0;

  // Bottom Navigation
  const screenMeta = SCREEN_CATALOG.find((s) => s.id === state.currentScreen);
  const bottomNavEl = document.getElementById('app-bottom-nav');
  const showBottomNav = Boolean(screenMeta && screenMeta.nav && !state.edgeStatePreview);
  mount.classList.toggle('has-bottom-nav', showBottomNav);
  if (showBottomNav) {
    bottomNavEl.classList.remove('hidden');
    bottomNavEl.innerHTML = renderBottomNav(state, screenMeta.nav);
  } else {
    bottomNavEl.classList.add('hidden');
  }

  // Flow Banner
  const flowBanner = document.getElementById('flow-banner');
  if (state.activeFlow) {
    const flow = FLOWS.find((f) => f.id === state.activeFlow);
    const step = flow.steps[state.flowStep] || flow.steps[0];
    flowBanner.classList.remove('hidden');
    flowBanner.innerHTML = `
      <div class="flow-banner-info">
        <div><strong>${flow.title}</strong> · Step ${state.flowStep + 1}/${flow.steps.length}</div>
        <div style="color:var(--pb-text-secondary);margin-top:2px;">${step.hint}</div>
      </div>
      <div class="flow-banner-actions">
        <button class="flow-mini-btn" data-action="flow-prev" type="button">Prev</button>
        <button class="flow-mini-btn primary" data-action="flow-next" type="button">${state.flowStep < flow.steps.length - 1 ? 'Next' : 'Finish'}</button>
        <button class="flow-mini-btn" data-action="flow-close" type="button">×</button>
      </div>
    `;
  } else {
    flowBanner.classList.add('hidden');
  }

  // Sidebar Flows & Screen Nav
  document.getElementById('flow-list').innerHTML = FLOWS.map((f) => `
    <button class="wb-flow-btn ${state.activeFlow === f.id ? 'is-active' : ''}" data-action="launch-flow" data-flow="${f.id}" type="button">
      <div class="wb-flow-title">${f.title}</div>
      <div class="wb-flow-sub">${f.subtitle}</div>
    </button>
  `).join('');

  const filteredScreens = SCREEN_CATALOG.filter((s) =>
    `${s.id} ${s.titleBn} ${s.titleEn}`.toLowerCase().includes(screenFilterText.toLowerCase())
  );
  let lastGroup = '';
  document.getElementById('screen-nav-list').innerHTML = filteredScreens.map((s) => {
    const groupHdr = s.group !== lastGroup ? `<div class="wb-screen-group-label">${s.group}</div>` : '';
    lastGroup = s.group;
    return `
      ${groupHdr}
      <button class="wb-screen-item ${state.currentScreen === s.id && !state.edgeStatePreview ? 'is-active' : ''}" data-nav="${s.id}" type="button">
        <span class="wb-screen-id">${s.id}</span>
        <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${s.titleBn}</span>
      </button>
    `;
  }).join('');

  // Right Inspector
  const persona = PERSONAS[state.persona];
  const syncMeta = SYNC_STATES[state.syncState];
  document.getElementById('inspector-content').innerHTML = `
    <div class="insp-card">
      <div class="insp-title">Active Screen Spec</div>
      <div style="font-size:15px;font-weight:700;color:var(--pb-deep-teal);">${screenMeta?.id} — ${screenMeta?.titleEn}</div>
      <div style="font-size:12.5px;color:var(--pb-text-secondary);margin-top:2px;">${screenMeta?.titleBn}</div>
      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
        <span class="pb-badge positive">${state.deviceSize.replace('x', '×')} dp</span>
        <span class="pb-badge neutral">${persona.roleEn}</span>
      </div>
    </div>

    <div class="insp-card">
      <div class="insp-title">Mandatory UX Guardrails</div>
      <ul class="insp-list">
        <li><strong>Context Safety:</strong> Selected Farm, Pond &amp; Cycle locked in entry forms.</li>
        <li><strong>Offline Honesty:</strong> Currently <em>${syncMeta.en}</em>.</li>
        <li><strong>Touch Targets:</strong> ≥ 48dp buttons &amp; rows, 16sp Bengali body.</li>
        <li><strong>Role Privacy:</strong> ${persona.canSeeFinance ? 'Financial totals visible' : 'Private financials hidden for this role'}.</li>
      </ul>
    </div>

    <div class="insp-card">
      <div class="insp-title">Quick Edge-State Preview (21 States)</div>
      <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;">
        ${EDGE_STATES.slice(0, 9).map((e) => `
          <button class="pb-chip ${state.edgeStatePreview === e.id ? 'is-selected' : ''}" style="min-height:30px;padding:0 9px;font-size:11px;" data-action="preview-edge-in-device" data-edge="${e.id}" type="button">${e.id}</button>
        `).join('')}
        <button class="pb-link-btn" style="font-size:11.5px;padding:4px 0;" data-action="open-all-edges-atlas" type="button">View all 21 states →</button>
      </div>
    </div>
  `;
}

function renderDesignSystemView() {
  document.getElementById('ds-page-nav').innerHTML = `
    <div class="wb-side-heading">Figma Page Architecture (00–16)</div>
    <div style="display:flex;flex-direction:column;gap:4px;">
      ${DS_PAGES.map((p) => `
        <button class="wb-screen-item ${currentDsPage === p.id ? 'is-active' : ''}" data-action="select-ds-page" data-page="${p.id}" type="button">
          <span style="font-size:12.5px;">${p.title}</span>
        </button>
      `).join('')}
    </div>
  `;
  document.getElementById('ds-page-canvas').innerHTML = renderDesignSystemPage(currentDsPage, dsCompState);
}

function renderAtlasView() {
  const groups = ['all', 'A. Foundation & Onboarding', 'B. Home & Farms', 'C. Culture & Stock', 'D. Daily Operations', 'E. Business & Finance', 'F. Team & Supporting', 'edge-states'];
  document.getElementById('atlas-filters').innerHTML = groups.map((g) => `
    <button class="pb-chip ${atlasFilter === g ? 'is-selected' : ''}" data-action="set-atlas-filter" data-filter="${g}" type="button">
      ${g === 'all' ? 'All (51 Frames)' : g === 'edge-states' ? '21 Edge States' : g}
    </button>
  `).join('');

  const cards = [];
  if (atlasFilter !== 'edge-states') {
    SCREEN_CATALOG.filter((s) => atlasFilter === 'all' || s.group === atlasFilter).forEach((s) => {
      const snapState = { ...state, currentScreen: s.id, edgeStatePreview: null };
      cards.push(`
        <div class="atlas-frame-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <span class="wb-screen-id">${s.id}</span>
              <strong style="margin-left:6px;font-size:14px;">${s.titleBn}</strong>
              <div style="font-size:11.5px;color:var(--pb-text-secondary);margin-top:2px;">${s.titleEn} · ${s.group}</div>
            </div>
            <button class="pb-btn pb-btn-soft pb-btn-sm" data-action="open-screen-from-ds" data-screen="${s.id}" type="button">Inspect</button>
          </div>
          <div class="atlas-mini-viewport">
            <div class="app-screen-mount">${renderScreenHtml(s.id, snapState)}</div>
          </div>
        </div>
      `);
    });
  }

  if (atlasFilter === 'all' || atlasFilter === 'edge-states') {
    EDGE_STATES.forEach((es) => {
      const snapState = { ...state, edgeStatePreview: es.id };
      cards.push(`
        <div class="atlas-frame-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <span class="wb-screen-id">${es.id}</span>
              <strong style="margin-left:6px;font-size:14px;">${es.titleBn}</strong>
              <div style="font-size:11.5px;color:var(--pb-text-secondary);margin-top:2px;">${es.titleEn} · Edge State</div>
            </div>
            <button class="pb-btn pb-btn-soft pb-btn-sm" data-action="preview-edge-in-device" data-edge="${es.id}" type="button">Preview</button>
          </div>
          <div class="atlas-mini-viewport">
            <div class="app-screen-mount">${renderEdgeStateScreen(snapState, es)}</div>
          </div>
        </div>
      `);
    });
  }

  document.getElementById('atlas-grid').innerHTML = cards.join('');
}

function showOverlay(html, isDialog = false) {
  const el = document.getElementById('app-overlay-mount');
  el.className = `app-overlay-mount ${isDialog ? 'is-dialog' : ''}`;
  el.innerHTML = html;
}

function closeOverlay() {
  const el = document.getElementById('app-overlay-mount');
  el.className = 'app-overlay-mount hidden';
  el.innerHTML = '';
}

function showToast(msg, undoAction = null) {
  const el = document.getElementById('app-toast-mount');
  el.classList.remove('hidden');
  el.innerHTML = `
    <span>${msg}</span>
    ${undoAction ? `<button class="toast-undo-btn" data-action="${undoAction}" type="button">${t(state, 'পূর্বাবস্থায় ফেরান', 'UNDO')}</button>` : ''}
  `;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 4200);
}

function openRecordSheet() {
  const persona = PERSONAS[state.persona];
  const farm = state.farms.find((f) => f.id === state.selectedFarmId) || state.farms[0];
  const pond = state.ponds.find((p) => p.id === state.selectedPondId);
  const items = getQuickRecordActions(state.persona);

  showOverlay(`
    <div class="pb-sheet" role="dialog" aria-modal="true" aria-label="${t(state, 'দ্রুত রেকর্ড', 'Quick Record')}">
      <div class="pb-sheet-handle"></div>
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px;">
        <div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="font-size:17px;font-weight:700;color:var(--pb-forest-text);">${t(state, 'দ্রুত রেকর্ড নির্বাচন করুন', 'Quick Record Actions')}</span>
            <span class="pb-badge positive">${t(state, persona.roleBn, persona.roleEn)}</span>
          </div>
          <div style="font-size:12px;color:var(--pb-text-secondary);margin-top:3px;">
            ${t(state, farm.nameBn, farm.nameEn)}${pond ? ` · ${t(state, pond.nameBn, pond.nameEn)}` : ''}
          </div>
        </div>
        <button class="pb-link-btn" data-action="close-overlay" type="button">${t(state, 'বন্ধ করুন', 'Close')}</button>
      </div>
      ${items.map((it) => `
        <button class="pb-list-item is-clickable" style="width:100%;background:transparent;border:none;border-bottom:1px solid var(--pb-border);text-align:left;" data-action="sheet-nav" data-nav="${it.screen}" type="button">
          <div class="pb-list-left">
            <div class="pb-list-icon">${icon(it.icon, 18)}</div>
            <div>
              <div class="pb-list-title">${t(state, it.titleBn, it.titleEn)}</div>
              <div class="pb-list-sub">${it.subBn}</div>
            </div>
          </div>
          <div style="color:var(--pb-text-muted);">${icon('chevronRight', 18)}</div>
        </button>
      `).join('')}
    </div>
  `);
}

function openFeedPurchaseModal(feedId) {
  const feed = state.feedInventory.find((f) => f.id === feedId) || state.feedInventory[0];
  showOverlay(`
    <div class="pb-dialog">
      <div style="font-size:16px;font-weight:700;color:var(--pb-forest-text);margin-bottom:8px;">
        ${t(state, 'নতুন খাদ্য ক্রয় (Stock In)', 'Record Feed Purchase')}
      </div>
      <div style="font-size:12.5px;color:var(--pb-text-secondary);margin-bottom:10px;">${feed.nameBn}</div>
      <div class="pb-field">
        <label class="pb-label"><span>${t(state, 'ক্রয়কৃত পরিমাণ (কেজি)', 'Purchased Qty (kg)')}</span></label>
        <input id="buy-feed-qty" class="pb-input" type="number" value="100" />
      </div>
      <div class="pb-field">
        <label class="pb-label"><span>${t(state, 'প্রতি কেজি ক্রয়মূল্য (৳)', 'Price per kg')}</span></label>
        <input id="buy-feed-price" class="pb-input" type="number" value="${feed.pricePerKg}" />
      </div>
      <div style="display:flex;gap:8px;">
        <button class="pb-btn pb-btn-secondary pb-btn-sm" style="flex:1;min-height:46px;" data-action="close-overlay" type="button">${t(state, 'বাতিল', 'Cancel')}</button>
        <button class="pb-btn pb-btn-primary pb-btn-sm" style="flex:1;min-height:46px;" data-action="confirm-feed-purchase" data-feed="${feed.id}" type="button">${t(state, 'স্টকে যোগ করুন', 'Add Stock')}</button>
      </div>
    </div>
  `, true);
}

function openFeedAdjustModal(feedId) {
  const feed = state.feedInventory.find((f) => f.id === feedId) || state.feedInventory[0];
  showOverlay(`
    <div class="pb-dialog">
      <div style="font-size:16px;font-weight:700;color:var(--pb-forest-text);margin-bottom:6px;">
        ${t(state, 'স্টক সমন্বয় (অডিট নোটসহ)', 'Stock Adjustment (Audited)')}
      </div>
      <div class="pb-field">
        <label class="pb-label"><span>${t(state, 'সমন্বয় কেজি (+ বা -)', 'Adjustment kg (+/-)')}</span></label>
        <input id="adj-feed-qty" class="pb-input" type="number" value="-5" />
      </div>
      <div class="pb-field">
        <label class="pb-label"><span>${t(state, 'কারণ', 'Reason')} <span class="pb-req">*</span></span></label>
        <input id="adj-feed-reason" class="pb-input" value="আর্দ্রতায় নষ্ট / ওজন ঘাটতি" />
      </div>
      <div style="display:flex;gap:8px;">
        <button class="pb-btn pb-btn-secondary pb-btn-sm" style="flex:1;min-height:46px;" data-action="close-overlay" type="button">${t(state, 'বাতিল', 'Cancel')}</button>
        <button class="pb-btn pb-btn-primary pb-btn-sm" style="flex:1;min-height:46px;" data-action="confirm-feed-adjust" data-feed="${feed.id}" type="button">${t(state, 'সমন্বয় সেভ', 'Save')}</button>
      </div>
    </div>
  `, true);
}

function openContextSwitcher() {
  showOverlay(`
    <div class="pb-sheet">
      <div class="pb-sheet-handle"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div style="font-size:17px;font-weight:700;color:var(--pb-forest-text);">${t(state, 'খামার ও পুকুর পরিবর্তন করুন', 'Switch Farm & Pond')}</div>
        <button class="pb-link-btn" data-action="close-overlay" type="button">${t(state, 'বন্ধ করুন', 'Close')}</button>
      </div>
      <div class="pb-label">${t(state, 'খামার', 'Farm')}</div>
      <div class="chip-row">
        ${state.farms.map((f) => `
          <button class="pb-chip ${state.selectedFarmId === f.id ? 'is-selected' : ''}" data-action="pick-farm" data-farm="${f.id}" type="button">${f.nameBn}</button>
        `).join('')}
      </div>
      <div class="pb-label">${t(state, 'পুকুর (নির্বাচিত খামার)', 'Ponds in Selected Farm')}</div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${getFarmScopedPonds(state).map((p) => `
          <button class="pb-btn ${state.selectedPondId === p.id ? 'pb-btn-soft' : 'pb-btn-secondary'}" style="justify-content:space-between;" data-action="pick-pond" data-pond="${p.id}" type="button">
            <span>${p.nameBn} (${p.speciesBn})</span>
            <span style="font-size:12px;">${p.areaDecimal} শতাংশ</span>
          </button>
        `).join('')}
      </div>
    </div>
  `);
}

function openVoidExpenseDialog(expId) {
  showOverlay(`
    <div class="pb-dialog">
      <div style="font-size:17px;font-weight:700;color:var(--pb-forest-text);margin-bottom:6px;">
        ${t(state, 'আর্থিক রেকর্ড সংশোধন / বাতিল', 'Audit-Safe Correction / Void')}
      </div>
      <div style="font-size:13px;color:var(--pb-text-secondary);line-height:1.5;margin-bottom:12px;">
        ${t(state, 'আর্থিক হিসাবের নিরাপত্তার জন্য পুরোনো এন্ট্রি নীরবে মোছা হয় না। অনুগ্রহ করে বাতিলের কারণ উল্লেখ করুন।', 'Financial records are never silently deleted. State a clear reason to void this entry.')}
      </div>
      <div class="pb-field">
        <label class="pb-label"><span>${t(state, 'বাতিলের কারণ', 'Reason')} <span class="pb-req">*</span></span></label>
        <input class="pb-input" value="ভুল পুকুরে এন্ট্রি হয়েছিল — পুনরায় পুকুর ০২-এ লিখতে হবে" />
      </div>
      <div style="display:flex;gap:8px;">
        <button class="pb-btn pb-btn-secondary pb-btn-sm" style="flex:1;min-height:46px;" data-action="close-overlay" type="button">${t(state, 'ফিরে যান', 'Cancel')}</button>
        <button class="pb-btn pb-btn-danger pb-btn-sm" style="flex:1;min-height:46px;" data-action="confirm-void-expense" data-id="${expId}" type="button">${t(state, 'বাতিল নিশ্চিত করুন', 'Confirm Void')}</button>
      </div>
    </div>
  `, true);
}

function openDeleteAccountDialog() {
  showOverlay(`
    <div class="pb-dialog">
      <div style="font-size:17px;font-weight:700;color:var(--pb-error);margin-bottom:6px;">
        ${t(state, 'স্থায়ীভাবে অ্যাকাউন্ট মুছবেন?', 'Confirm Account Deletion?')}
      </div>
      <div style="font-size:13px;color:var(--pb-text-secondary);line-height:1.5;margin-bottom:14px;">
        ${t(state, 'মুছে ফেলার আগে আপনার সব খামার ও আর্থিক হিসাবের ব্যাকআপ ডাউনলোড করে নেওয়ার পরামর্শ দেওয়া হচ্ছে।', 'Export your farm and financial backups before proceeding.')}
      </div>
      <div style="display:flex;gap:8px;">
        <button class="pb-btn pb-btn-secondary pb-btn-sm" style="flex:1;min-height:46px;" data-action="close-overlay" type="button">${t(state, 'বাতিল', 'Cancel')}</button>
        <button class="pb-btn pb-btn-danger pb-btn-sm" style="flex:1;min-height:46px;" data-action="confirm-delete-account" type="button">${t(state, 'হ্যাঁ, অনুরোধ পাঠান', 'Confirm')}</button>
      </div>
    </div>
  `, true);
}

// Event Delegation
document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-action], [data-nav], [data-mode]');
  if (!target) {
    if (e.target.id === 'app-overlay-mount') closeOverlay();
    return;
  }

  // Mode Tabs
  if (target.dataset.mode) {
    workbenchMode = target.dataset.mode;
    document.querySelectorAll('.wb-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === workbenchMode));
    renderAll();
    return;
  }

  const action = target.dataset.action;

  if (action === 'open-record-sheet') {
    openRecordSheet();
    return;
  }
  if (action === 'open-context-switcher') {
    openContextSwitcher();
    return;
  }
  if (action === 'close-overlay') {
    closeOverlay();
    return;
  }
  if (action === 'sheet-nav') {
    closeOverlay();
    state.edgeStatePreview = null;
    state.currentScreen = target.dataset.nav;
    renderAll();
    return;
  }
  if (action === 'toggle-disclosure') {
    const panel = document.getElementById(target.dataset.target);
    if (panel) {
      panel.classList.toggle('hidden');
      target.setAttribute('aria-expanded', String(!panel.classList.contains('hidden')));
    }
    return;
  }
  if (action === 'set-lang') {
    state.lang = target.dataset.lang;
    renderAll();
    return;
  }
  if (action === 'set-onboarding-step') {
    state.onboardingStep = Number(target.dataset.step);
    renderAll();
    return;
  }
  if (action === 'next-onboarding') {
    state.onboardingStep = (state.onboardingStep || 0) + 1;
    renderAll();
    return;
  }
  if (action === 'enter-local-mode') {
    state.syncState = 'local';
    state.currentScreen = 'S04';
    document.getElementById('ctrl-sync').value = 'local';
    renderAll();
    showToast(t(state, 'লোকাল মোডে চালু হয়েছে (ইন্টারনেট ছাড়াই প্রস্তুত)', 'Started in Local Mode'));
    return;
  }
  if (action === 'send-otp' || action === 'resend-otp') {
    state.authOtpSent = true;
    state.authError = false;
    renderAll();
    showToast(t(state, '৬ সংখ্যার ওটিপি পাঠানো হয়েছে (ডেমো: 482915)', 'Demo OTP sent: 482915'));
    return;
  }
  if (action === 'toggle-auth-error') {
    state.authError = !state.authError;
    renderAll();
    return;
  }
  if (action === 'save-farm') {
    const name = (document.getElementById('farm-name-input')?.value || '').trim();
    const district = document.getElementById('farm-district-input')?.value || 'ময়মনসিংহ';
    const upazila = (document.getElementById('farm-upazila-input')?.value || '').trim();
    if (!name || !upazila) {
      showToast(t(state, 'খামারের নাম ও উপজেলা লিখুন', 'Please enter farm name and upazila'));
      return;
    }
    const farmType = document.getElementById('farm-type-input')?.value || 'বাণিজ্যিক খামার';
    const status = document.getElementById('farm-status-input')?.value || 'ACTIVE';
    const address = document.getElementById('farm-address-input')?.value || '';
    const coords = document.getElementById('farm-coords-input')?.value || '';
    if (state.farmEditId) {
      const f = state.farms.find((x) => x.id === state.farmEditId);
      if (f) {
        f.nameBn = name; f.districtBn = district; f.upazilaBn = upazila;
        f.farmTypeBn = farmType; f.status = status; f.addressBn = address; f.coordinates = coords;
      }
      state.farmEditId = null;
    } else {
      const newFarm = {
        id: 'farm-' + Date.now(),
        nameBn: name,
        nameEn: name,
        districtBn: district,
        upazilaBn: upazila,
        addressBn: address,
        coordinates: coords,
        farmTypeBn: farmType,
        status,
        createdAtBn: '১৭ ডিসেম্বর ২০২৬',
        ownerNameBn: 'আতিকুর রহমান',
      };
      state.farms.push(newFarm);
      state.selectedFarmId = newFarm.id;
    }
    state.syncState = 'pending';
    document.getElementById('ctrl-sync').value = 'pending';
    state.currentScreen = 'S06A';
    renderAll();
    showToast(t(state, 'খামার লোকালি সংরক্ষিত হয়েছে', 'Farm saved locally'));
    return;
  }
  if (action === 'set-pond-filter') {
    state.pondFilter = target.dataset.filter || 'all';
    renderAll();
    return;
  }
  if (action === 'clear-pond-search') {
    state.pondSearchQuery = '';
    renderAll();
    return;
  }
  if (action === 'reset-pond-filters') {
    state.pondFilter = 'all';
    state.pondSearchQuery = '';
    renderAll();
    return;
  }
  if (action === 'open-create-pond') {
    state.pondEditId = null;
    state.currentScreen = 'S06C';
    renderAll();
    return;
  }
  if (action === 'open-edit-pond') {
    state.pondEditId = target.dataset.pond;
    state.currentScreen = 'S06C';
    renderAll();
    return;
  }
  if (action === 'save-pond') {
    const name = (document.getElementById('pond-name-input')?.value || '').trim();
    const areaVal = Number(document.getElementById('pond-area-input')?.value || 0);
    const areaUnit = document.getElementById('pond-unit-select')?.value || 'decimal';
    const depthFt = Number(document.getElementById('pond-depth-input')?.value || 6);
    const pondTypeBn = document.getElementById('pond-type-select')?.value || 'মাটির পুকুর (স্থায়ী)';
    const cultureSystemBn = document.getElementById('pond-system-select')?.value || 'আধা-নিবিড় (Semi-Intensive)';
    const locationBn = document.getElementById('pond-loc-input')?.value || '';
    if (!name || areaVal <= 0) {
      showToast(t(state, 'পুকুরের নাম ও সঠিক আয়তন দিন', 'Enter pond name and valid area > 0'));
      return;
    }
    const areaDecimal = convertArea(areaVal, areaUnit, 'decimal', state.bighaDecimal || 33);
    if (state.pondEditId) {
      const p = state.ponds.find((x) => x.id === state.pondEditId);
      if (p) {
        p.nameBn = name; p.nameEn = name; p.areaValue = areaVal; p.areaUnit = areaUnit;
        p.areaDecimal = areaDecimal; p.waterDepthFt = depthFt; p.pondTypeBn = pondTypeBn;
        p.cultureSystemBn = cultureSystemBn; p.locationBn = locationBn;
      }
      state.pondEditId = null;
    } else {
      const newPond = {
        id: 'pond-' + Date.now(),
        farmId: state.selectedFarmId,
        nameBn: name,
        nameEn: name,
        areaDecimal,
        areaValue: areaVal,
        areaUnit,
        waterDepthFt: depthFt,
        pondTypeBn,
        cultureSystemBn,
        locationBn,
        status: 'ACTIVE',
        createdAtBn: '১৭ ডিসেম্বর ২০২৬',
        speciesBn: 'প্রস্তুতি পর্যায়',
        speciesEn: 'Preparation',
        statusBn: 'চাষ চক্র নেই',
        statusTone: 'neutral',
        cycleId: null,
        cycleNameBn: 'নতুন চক্র শুরু করুন',
        todayFeedKg: 0,
        monthlyExpense: 0,
        stockedCount: 0,
        avgWeightG: 0,
        estimatedBiomassKg: 0,
        latestActivityBn: 'নতুন পুকুর তৈরি হয়েছে',
        latestWater: { ph: 7.4, do: 5.5, temp: 28.0, ammonia: 0.08, alkalinity: 110, transparency: 35, status: 'normal', deviceBn: 'প্রাথমিক', dateBn: '১৭ ডিসে ২০২৬' },
      };
      state.ponds.push(newPond);
      state.selectedPondId = newPond.id;
    }
    state.syncState = 'pending';
    document.getElementById('ctrl-sync').value = 'pending';
    state.currentScreen = 'S06A';
    renderAll();
    showToast(t(state, 'পুকুর লোকালি সংরক্ষিত হয়েছে', 'Pond saved locally'));
    return;
  }
  if (action === 'archive-pond') {
    const pond = state.ponds.find((p) => p.id === target.dataset.pond);
    if (pond) pond.status = 'ARCHIVED';
    state.currentScreen = 'S06A';
    renderAll();
    showToast(t(state, 'পুকুর আর্কাইভ করা হয়েছে (ইতিহাস সংরক্ষিত)', 'Pond archived safely'));
    return;
  }
  if (action === 'set-pond-tab') {
    state.pondDetailTab = target.dataset.tab || 'overview';
    renderAll();
    return;
  }
  if (action === 'select-pond') {
    state.selectedPondId = target.dataset.pond;
    state.pondDetailTab = 'overview';
    state.currentScreen = 'S06B';
    renderAll();
    return;
  }
  if (action === 'set-cycle-step') {
    state.cycleSetupStep = Number(target.dataset.step);
    renderAll();
    return;
  }
  if (action === 'save-cycle') {
    const pond = state.ponds.find((p) => p.id === state.selectedPondId);
    if (pond) {
      pond.cycleId = 'cycle-' + Date.now();
      pond.cycleNameBn = 'ডিসেম্বর ২০২৬–মে ২০২৭';
      pond.statusBn = 'সক্রিয় চাষ';
      pond.statusTone = 'positive';
    }
    state.cycleSetupStep = 1;
    state.currentScreen = 'S08';
    renderAll();
    showToast(t(state, 'চাষ চক্র সংরক্ষিত হয়েছে — এখন পোনা মজুদ যোগ করুন', 'Cycle saved — add stocking'));
    return;
  }
  if (action === 'save-stocking') {
    const qty = Number(document.getElementById('stock-qty-input')?.value || 0);
    const avgW = Number(document.getElementById('stock-weight-input')?.value || 0);
    const price = Number(document.getElementById('stock-price-input')?.value || 0);
    const speciesBn = document.getElementById('stock-species-select')?.value || 'পাঙ্গাস';
    const hatcheryBn = document.getElementById('stock-hatchery-input')?.value || 'ব্রহ্মপুত্র হ্যাচারি';
    if (qty <= 0 || avgW <= 0) {
      showToast(t(state, 'সঠিক পোনা সংখ্যা ও ওজন দিন (> ০)', 'Enter valid quantity and weight > 0'));
      return;
    }
    const pond = state.ponds.find((p) => p.id === state.selectedPondId);
    if (pond) {
      pond.stockedCount += qty;
      pond.speciesBn = speciesBn;
      pond.estimatedBiomassKg = Math.round((pond.estimatedBiomassKg + calcInitialBiomassKg(qty, avgW)) * 10) / 10;
    }
    state.stockingEvents.unshift({
      id: 'se-' + Date.now(),
      pondId: state.selectedPondId,
      cycleId: pond?.cycleId || 'cycle-1',
      speciesBn,
      hatcheryBn,
      dateBn: '১৭ ডিসে ২০২৬',
      qty,
      avgWeightG: avgW,
      weightUnit: 'g',
      unitPrice: price,
      totalCost: Math.round(qty * price),
      notesBn: 'লোকালি সংরক্ষিত',
    });
    renderAll();
    showToast(t(state, 'পোনা মজুদ লোকালি সংরক্ষিত হয়েছে', 'Stocking event saved locally'));
    return;
  }
  if (action === 'repeat-last-feed') {
    const last = state.feedLogs.find((fl) => fl.pondId === state.selectedPondId) || state.feedLogs[0];
    if (last) {
      state.quickFeedQty = last.qtyKg;
      state.selectedFeedId = last.feedId;
      renderAll();
      showToast(t(state, `গতকালের ${last.qtyKg} কেজি বসানো হয়েছে`, `Loaded ${last.qtyKg} kg`));
    }
    return;
  }
  if (action === 'open-feed-purchase') {
    openFeedPurchaseModal(target.dataset.feed);
    return;
  }
  if (action === 'confirm-feed-purchase') {
    const qty = Number(document.getElementById('buy-feed-qty')?.value || 0);
    const price = Number(document.getElementById('buy-feed-price')?.value || 0);
    const feed = state.feedInventory.find((f) => f.id === target.dataset.feed) || state.feedInventory[0];
    if (qty <= 0) {
      showToast(t(state, 'সঠিক পরিমাণ দিন (> ০)', 'Quantity must be > 0'));
      return;
    }
    feed.purchasedKg += qty;
    feed.pricePerKg = price || feed.pricePerKg;
    feed.remainingKg = calcInventoryBalance({ opening: feed.openingKg || 0, purchased: feed.purchasedKg, consumed: feed.consumedKg, adjusted: feed.adjustedKg || 0 });
    state.inventoryMovements.unshift({
      id: 'im-' + Date.now(),
      feedId: feed.id,
      type: 'PURCHASE',
      qtyKg: qty,
      unitCost: feed.pricePerKg,
      actorBn: PERSONAS[state.persona].nameBn,
      dateBn: 'আজ, ১৭ ডিসে ২০২৬',
      reasonBn: `${feed.nameBn} ক্রয়`,
    });
    closeOverlay();
    renderAll();
    showToast(t(state, `${qty} কেজি ফিড স্টকে যোগ হয়েছে`, `Added ${qty} kg to inventory`));
    return;
  }
  if (action === 'open-feed-adjust') {
    openFeedAdjustModal(target.dataset.feed);
    return;
  }
  if (action === 'confirm-feed-adjust') {
    const qty = Number(document.getElementById('adj-feed-qty')?.value || 0);
    const reason = (document.getElementById('adj-feed-reason')?.value || '').trim();
    const feed = state.feedInventory.find((f) => f.id === target.dataset.feed) || state.feedInventory[0];
    if (!reason || qty === 0) {
      showToast(t(state, 'সমন্বয়ের পরিমাণ ও কারণ আবশ্যিক', 'Reason and non-zero quantity required'));
      return;
    }
    feed.adjustedKg = (feed.adjustedKg || 0) + qty;
    feed.remainingKg = Math.max(0, calcInventoryBalance({ opening: feed.openingKg || 0, purchased: feed.purchasedKg, consumed: feed.consumedKg, adjusted: feed.adjustedKg }));
    state.inventoryMovements.unshift({
      id: 'im-' + Date.now(),
      feedId: feed.id,
      type: 'ADJUSTMENT',
      qtyKg: qty,
      unitCost: feed.pricePerKg,
      actorBn: PERSONAS[state.persona].nameBn,
      dateBn: 'আজ, ১৭ ডিসে ২০২৬',
      reasonBn: reason,
    });
    closeOverlay();
    renderAll();
    showToast(t(state, 'কারণসহ স্টক সমন্বয় সংরক্ষিত হয়েছে', 'Stock adjustment audited & saved'));
    return;
  }
  if (action === 'save-water-test') {
    const ph = Number(document.getElementById('water-ph-input')?.value || 7.4);
    const doVal = Number(document.getElementById('water-do-input')?.value || 5.5);
    const temp = Number(document.getElementById('water-temp-input')?.value || 28.0);
    const ammonia = Number(document.getElementById('water-nh3-input')?.value || 0.1);
    const methodBn = document.getElementById('water-method-select')?.value || 'ডিজিটাল মিটার';
    const flag = doVal < 4.5 || ph < 6.5 || ph > 8.8 ? 'warning' : 'normal';
    const pond = state.ponds.find((p) => p.id === state.selectedPondId);
    if (pond) {
      pond.latestWater = { ...pond.latestWater, ph, do: doVal, temp, ammonia, status: flag, deviceBn: methodBn, dateBn: 'আজ, ১৭ ডিসে ২০২৬' };
    }
    state.waterLogs.unshift({
      id: 'wl-' + Date.now(),
      pondId: state.selectedPondId,
      dateBn: 'আজ, ১৭ ডিসে ২০২৬',
      ph, do: doVal, temp, ammonia, alkalinity: 115, transparency: 32, methodBn, flag,
    });
    renderAll();
    showToast(t(state, 'পানির গুণমান পরিমাপ লোকালি সংরক্ষিত হয়েছে', 'Water test saved locally'));
    return;
  }
  if (action === 'save-mortality') {
    const qty = Number(document.getElementById('mort-qty-input')?.value || 0);
    if (qty <= 0) {
      showToast(t(state, 'মৃত মাছের সংখ্যা ০-এর বেশি হতে হবে', 'Mortality count must be > 0'));
      return;
    }
    const symptomsBn = document.getElementById('mort-symptoms-input')?.value || '';
    const actionBn = document.getElementById('mort-action-input')?.value || 'পর্যবেক্ষণ লগ করা হয়েছে';
    state.mortalityLogs.unshift({
      id: 'ml-' + Date.now(),
      pondId: state.selectedPondId,
      dateBn: 'আজ, ১৭ ডিসে ২০২৬',
      qty,
      speciesBn: 'পাঙ্গাস',
      symptomsBn,
      actionBn,
      consulted: true,
    });
    renderAll();
    showToast(t(state, 'মৃত্যুহার ও পর্যবেক্ষণ নিরাপদে সংরক্ষিত হয়েছে', 'Mortality record saved locally'));
    return;
  }
  if (action === 'save-growth-sample') {
    const count = Number(document.getElementById('growth-count-input')?.value || 0);
    const totalKg = Number(document.getElementById('growth-kg-input')?.value || 0);
    if (count <= 0 || totalKg <= 0) {
      showToast(t(state, 'নমুনা সংখ্যা ও মোট ওজন ০-এর বেশি দিন', 'Sample count and weight must be > 0'));
      return;
    }
    const avgG = Math.round((totalKg * 1000) / count);
    const pond = state.ponds.find((p) => p.id === state.selectedPondId);
    const estBiomassKg = pond ? Math.round((pond.stockedCount * avgG) / 1000) : 0;
    if (pond) {
      pond.avgWeightG = avgG;
      pond.estimatedBiomassKg = estBiomassKg;
    }
    state.growthSamples.unshift({
      id: 'gs-' + Date.now(),
      pondId: state.selectedPondId,
      dateBn: 'আজ, ১৭ ডিসে ২০২৬',
      count,
      totalKg,
      avgG,
      prevAvgG: pond?.avgWeightG || avgG,
      methodBn: document.getElementById('growth-method-select')?.value || 'ঝাঁকি জাল নমুনা',
      estBiomassKg,
    });
    renderAll();
    showToast(t(state, `গড় ওজন ${avgG} গ্রাম সংরক্ষিত হয়েছে`, `Saved avg weight ${avgG} g`));
    return;
  }
  if (action === 'save-harvest-sale') {
    const weightKg = Number(document.getElementById('harvest-kg-input')?.value || 0);
    const pricePerKg = Number(document.getElementById('harvest-price-input')?.value || 0);
    const qty = Number(document.getElementById('harvest-qty-input')?.value || 0);
    const deductions = Number(document.getElementById('harvest-ded-input')?.value || 0);
    const buyerBn = (document.getElementById('harvest-buyer-input')?.value || '').trim();
    if (weightKg <= 0 || pricePerKg <= 0 || !buyerBn) {
      showToast(t(state, 'ওজন, দর ও ক্রেতার নাম দিন', 'Enter valid weight, price and buyer'));
      return;
    }
    const gross = Math.round(weightKg * pricePerKg);
    const netTotal = Math.max(0, gross - deductions);
    state.sales.unshift({
      id: 'sale-' + Date.now(),
      pondId: state.selectedPondId,
      typeBn: 'আংশিক আহরণ',
      speciesBn: 'পাঙ্গাস',
      qty,
      weightKg,
      avgSizeG: qty > 0 ? Math.round((weightKg * 1000) / qty) : 0,
      buyerBn,
      pricePerKg,
      gross,
      deductions,
      netTotal,
      received: 0,
      due: netTotal,
      dateBn: 'আজ, ১৭ ডিসে ২০২৬',
      payments: [],
    });
    renderAll();
    showToast(t(state, `${formatBDT(netTotal)} নিট বিক্রয় সংরক্ষিত হয়েছে`, `Sale ${formatBDT(netTotal)} saved`));
    return;
  }
  if (action === 'set-feed-qty') {
    state.quickFeedQty = Number(target.dataset.qty);
    renderAll();
    return;
  }
  if (action === 'save-quick-feed') {
    const input = document.getElementById('quick-feed-qty');
    const qty = Number(input ? input.value : state.quickFeedQty);
    if (!qty || qty <= 0) {
      state.quickFeedQty = 0;
      renderAll();
      return;
    }
    const feed = state.feedInventory[0];
    lastUndoBackup = { prevRemaining: feed.remainingKg, prevConsumed: feed.consumedKg, qty };
    feed.remainingKg = Math.max(0, feed.remainingKg - qty);
    feed.consumedKg += qty;
    state.feedLogs.unshift({
      id: 'fl-new-' + Date.now(),
      pondId: state.selectedPondId,
      feedId: feed.id,
      feedNameBn: feed.nameBn,
      qtyKg: qty,
      cost: qty * feed.pricePerKg,
      sessionBn: 'সকাল',
      workerBn: PERSONAS[state.persona].nameBn,
      timeBn: 'এইমাত্র',
      sync: 'local',
    });
    state.syncState = state.syncState === 'offline' ? 'offline' : 'pending';
    document.getElementById('ctrl-sync').value = state.syncState;
    renderAll();
    showToast(t(state, `${qty} কেজি খাদ্য লোকালি সংরক্ষিত · স্টক ${feed.remainingKg} কেজি`, `Saved ${qty} kg locally · Stock ${feed.remainingKg} kg`), 'undo-feed');
    return;
  }
  if (action === 'undo-feed' && lastUndoBackup) {
    const feed = state.feedInventory[0];
    feed.remainingKg = lastUndoBackup.prevRemaining;
    feed.consumedKg = lastUndoBackup.prevConsumed;
    state.feedLogs.shift();
    lastUndoBackup = null;
    renderAll();
    showToast(t(state, 'সর্বশেষ খাদ্য এন্ট্রি পূর্বাবস্থায় ফেরানো হয়েছে', 'Last feed entry undone'));
    return;
  }
  if (action === 'save-expense') {
    const amt = Number(document.getElementById('expense-amount-input')?.value || 0);
    if (amt <= 0) {
      showToast(t(state, 'খরচের পরিমাণ ০-এর বেশি হতে হবে', 'Amount must be > 0'));
      return;
    }
    const categoryBn = document.getElementById('expense-cat-select')?.value || 'নতুন খামার খরচ';
    const statusVal = document.getElementById('expense-status-select')?.value || 'paid';
    const supplierBn = document.getElementById('expense-supplier-input')?.value || 'ত্রিশাল ফিশ কেয়ার';
    const pond = state.ponds.find((p) => p.id === state.selectedPondId);
    state.expenses.unshift({
      id: 'ex-' + Date.now(),
      categoryBn,
      amount: amt,
      dateBn: 'আজ, ১৭ ডিসে ২০২৬',
      pondBn: pond ? pond.nameBn : 'পুকুর ০১',
      supplierBn,
      paymentStatus: statusVal,
      statusBn: statusVal === 'paid' ? 'পরিশোধিত' : 'বাকি আছে',
      statusTone: statusVal === 'paid' ? 'positive' : 'warning',
      voided: false,
    });
    renderAll();
    showToast(t(state, `${formatBDT(amt)} খরচ সংরক্ষিত হয়েছে`, `${formatBDT(amt)} expense saved`));
    return;
  }
  if (action === 'open-void-expense') {
    openVoidExpenseDialog(target.dataset.id);
    return;
  }
  if (action === 'confirm-void-expense') {
    const ex = state.expenses.find((x) => x.id === target.dataset.id);
    if (ex) ex.voided = true;
    closeOverlay();
    renderAll();
    showToast(t(state, 'খরচটি কারণসহ বাতিল (Void) চিহ্নিত করা হয়েছে', 'Expense marked void with reason'));
    return;
  }
  if (action === 'receive-payment') {
    const amt = Number(document.getElementById('payment-receive-input')?.value || 0);
    const methodBn = document.getElementById('payment-method-select')?.value || 'নগদ';
    const refBn = document.getElementById('payment-ref-input')?.value || 'রশিদ';
    const sale = state.sales[0];
    if (amt <= 0 || amt > sale.due) {
      showToast(t(state, 'সঠিক জমার পরিমাণ দিন (বকেয়ার বেশি নয়)', 'Enter valid payment amount <= due'));
      return;
    }
    sale.received += amt;
    sale.due -= amt;
    sale.payments.unshift({ dateBn: 'আজ, ১৭ ডিসে ২০২৬', amount: amt, noteBn: `${methodBn} · ${refBn}` });
    renderAll();
    showToast(t(state, `${formatBDT(amt)} জমা হয়েছে · বাকি ${formatBDT(sale.due)}`, `Payment recorded · Due ${formatBDT(sale.due)}`));
    return;
  }
  if (action === 'set-report-period') {
    state.reportPeriod = target.dataset.period;
    renderAll();
    return;
  }
  if (action === 'toggle-report-table') {
    state.reportTableMode = !state.reportTableMode;
    renderAll();
    return;
  }
  if (action === 'toggle-task') {
    const tk = state.tasks.find((x) => x.id === target.dataset.id);
    if (tk) tk.completed = !tk.completed;
    renderAll();
    return;
  }
  if (action === 'resolve-approval') {
    const ap = state.approvals.find((x) => x.id === target.dataset.id);
    if (ap) ap.status = target.dataset.status;
    renderAll();
    showToast(t(state, 'সিদ্ধান্ত সংরক্ষিত ও ইতিহাসভুক্ত হয়েছে', 'Decision recorded in activity history'));
    return;
  }
  if (action === 'set-sync') {
    state.syncState = target.dataset.sync;
    document.getElementById('ctrl-sync').value = state.syncState;
    renderAll();
    return;
  }
  if (action === 'reset-demo') {
    try { window.localStorage?.removeItem(STORAGE_KEY); } catch (_) {}
    state = createInitialState();
    state.quickFeedQty = 20;
    document.getElementById('ctrl-persona').value = state.persona;
    document.getElementById('ctrl-sync').value = state.syncState;
    renderAll();
    showToast(t(state, 'নমুনা তথ্য রিসেট করা হয়েছে', 'Demo data reset'));
    return;
  }
  if (action === 'pick-farm') {
    state.selectedFarmId = target.dataset.farm;
    state.pondFilter = 'all';
    state.pondSearchQuery = '';
    const farmPonds = getFarmScopedPonds(state);
    if (farmPonds.length) state.selectedPondId = farmPonds[0].id;
    closeOverlay();
    renderAll();
    return;
  }
  if (action === 'pick-pond') {
    state.selectedPondId = target.dataset.pond;
    closeOverlay();
    renderAll();
    return;
  }
  if (action === 'open-delete-account') {
    openDeleteAccountDialog();
    return;
  }
  if (action === 'confirm-delete-account') {
    closeOverlay();
    showToast(t(state, 'অ্যাকাউন্ট মুছে ফেলার অনুরোধ গ্রহণ করা হয়েছে', 'Deletion request logged safely'));
    return;
  }
  if (action === 'toast') {
    showToast(target.dataset.msg || 'Saved');
    return;
  }
  if (action === 'launch-flow') {
    const flow = FLOWS.find((f) => f.id === target.dataset.flow);
    if (flow) {
      workbenchMode = 'prototype';
      document.querySelectorAll('.wb-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === 'prototype'));
      state.activeFlow = flow.id;
      state.flowStep = 0;
      state.edgeStatePreview = null;
      state.currentScreen = flow.steps[0].screen;
      renderAll();
    }
    return;
  }
  if (action === 'flow-next') {
    const flow = FLOWS.find((f) => f.id === state.activeFlow);
    if (flow && state.flowStep < flow.steps.length - 1) {
      state.flowStep += 1;
      state.currentScreen = flow.steps[state.flowStep].screen;
    } else {
      state.activeFlow = null;
      showToast(t(state, 'ইন্টারেক্টিভ ফ্লো সম্পন্ন হয়েছে', 'Flow completed'));
    }
    renderAll();
    return;
  }
  if (action === 'flow-prev') {
    const flow = FLOWS.find((f) => f.id === state.activeFlow);
    if (flow && state.flowStep > 0) {
      state.flowStep -= 1;
      state.currentScreen = flow.steps[state.flowStep].screen;
      renderAll();
    }
    return;
  }
  if (action === 'flow-close') {
    state.activeFlow = null;
    renderAll();
    return;
  }
  if (action === 'select-ds-page') {
    currentDsPage = target.dataset.page;
    renderAll();
    return;
  }
  if (action === 'set-ds-comp-state') {
    dsCompState = target.dataset.state;
    renderAll();
    return;
  }
  if (action === 'open-screen-from-ds') {
    workbenchMode = 'prototype';
    document.querySelectorAll('.wb-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === 'prototype'));
    state.edgeStatePreview = null;
    state.currentScreen = target.dataset.screen;
    renderAll();
    return;
  }
  if (action === 'preview-edge-in-device') {
    workbenchMode = 'prototype';
    document.querySelectorAll('.wb-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === 'prototype'));
    state.edgeStatePreview = target.dataset.edge;
    renderAll();
    return;
  }
  if (action === 'clear-edge-preview') {
    state.edgeStatePreview = null;
    renderAll();
    return;
  }
  if (action === 'resolve-edge-preview') {
    state.edgeStatePreview = null;
    state.currentScreen = target.dataset.nav || 'S04';
    renderAll();
    return;
  }
  if (action === 'open-all-edges-atlas') {
    workbenchMode = 'screen-atlas';
    atlasFilter = 'edge-states';
    document.querySelectorAll('.wb-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === 'screen-atlas'));
    renderAll();
    return;
  }
  if (action === 'set-atlas-filter') {
    atlasFilter = target.dataset.filter;
    renderAll();
    return;
  }

  // Standard screen navigation
  if (target.dataset.nav) {
    state.edgeStatePreview = null;
    state.currentScreen = target.dataset.nav;
    renderAll();
  }
});

// Top Controls Wiring
document.getElementById('ctrl-device').addEventListener('change', (e) => {
  state.deviceSize = e.target.value;
  renderAll();
});

document.getElementById('ctrl-persona').addEventListener('change', (e) => {
  state.persona = e.target.value;
  state.edgeStatePreview = null;
  renderAll();
  showToast(`${PERSONAS[state.persona].roleBn} (${PERSONAS[state.persona].roleEn})`);
});

document.getElementById('ctrl-sync').addEventListener('change', (e) => {
  state.syncState = e.target.value;
  renderAll();
});

document.getElementById('ctrl-lang').addEventListener('click', () => {
  state.lang = state.lang === 'bn' ? 'en' : 'bn';
  renderAll();
});

document.getElementById('screen-jump-search').addEventListener('input', (e) => {
  screenFilterText = e.target.value;
  renderPrototypeView();
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'pond-search-input') {
    const pos = e.target.selectionStart;
    state.pondSearchQuery = e.target.value;
    renderAll();
    const nextInput = document.getElementById('pond-search-input');
    if (nextInput) {
      nextInput.focus();
      if (typeof pos === 'number') nextInput.setSelectionRange(pos, pos);
    }
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'feed-product-select') {
    state.selectedFeedId = e.target.value;
    renderAll();
  }
});

// Initialize from URL query parameters if provided (for multi-role / multi-device verification)
const params = new URLSearchParams(window.location.search);
if (params.get('farm') && state.farms.some((f) => f.id === params.get('farm'))) {
  state.selectedFarmId = params.get('farm');
  const fp = getFarmScopedPonds(state);
  if (fp.length) state.selectedPondId = fp[0].id;
}
if (params.get('persona') && PERSONAS[params.get('persona')]) {
  state.persona = params.get('persona');
  document.getElementById('ctrl-persona').value = state.persona;
}
if (params.get('device')) {
  state.deviceSize = params.get('device');
  document.getElementById('ctrl-device').value = state.deviceSize;
}
if (params.get('screen')) {
  state.currentScreen = params.get('screen');
}
if (params.get('sync') && SYNC_STATES[params.get('sync')]) {
  state.syncState = params.get('sync');
  document.getElementById('ctrl-sync').value = state.syncState;
}
if (params.get('lang')) {
  state.lang = params.get('lang');
}

renderAll();
