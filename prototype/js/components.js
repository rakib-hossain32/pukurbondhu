/**
 * PukurBondhu Reusable Android UI Components
 * Quiet Luxury Agritech — Editorial Minimalism, Centralized Typography, Role-Aware Navigation
 */

import { icon } from './icons.js';
import { SYNC_STATES, PERSONAS, formatBDT, formatNum } from './data.js';

export function t(state, bn, en) {
  return state.lang === 'en' ? en : bn;
}

export function fNum(state, val) {
  return formatNum(state.lang, val);
}

export function fMoney(state, val) {
  return formatBDT(val, state.lang);
}

export function renderSyncPill(state, compact = false) {
  const sync = SYNC_STATES[state.syncState] || SYNC_STATES.synced;
  const label = state.lang === 'en' ? sync.en : sync.bn;
  if (compact) {
    return `
      <button class="dash-sync-compact ${sync.tone}" data-nav="S25" type="button" aria-label="${label}">
        <span class="sync-dot" aria-hidden="true"></span>
        <span>${label}</span>
      </button>
    `;
  }
  return `
    <button class="sync-pill ${sync.tone}" data-nav="S25" type="button" aria-label="${label}">
      <span class="sync-dot" aria-hidden="true"></span>
      <span>${label}</span>
    </button>
  `;
}

export function renderDashboardHeader(state, { farmNameBn, farmNameEn, subtitleBn, subtitleEn, showFarmSwitcher = true }) {
  return `
    <header class="dash-top-header">
      ${showFarmSwitcher ? `
        <button class="dash-farm-trigger" data-action="open-context-switcher" type="button" aria-label="${t(state, 'খামার পরিবর্তন করুন', 'Switch Farm')}">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:5px;">
              <span class="dash-farm-name">${t(state, farmNameBn, farmNameEn)}</span>
              ${icon('chevronDown', 16)}
            </div>
            <div class="dash-farm-meta">${t(state, subtitleBn, subtitleEn)}</div>
          </div>
        </button>
      ` : `
        <div style="min-width:0;">
          <div class="dash-farm-name">${t(state, farmNameBn, farmNameEn)}</div>
          <div class="dash-farm-meta">${t(state, subtitleBn, subtitleEn)}</div>
        </div>
      `}
      <div class="app-topbar-actions">
        ${renderSyncPill(state, true)}
        <button class="pb-icon-btn" data-nav="S24" type="button" aria-label="${t(state, 'বিজ্ঞপ্তি', 'Notifications')}">
          ${icon('bell', 19)}
          <span class="pb-notif-dot" aria-hidden="true"></span>
        </button>
      </div>
    </header>
  `;
}

/**
 * Aquatic Intelligence Signature Hero Canopy with Role-Specific 3D Diorama Art
 * Protects UI legibility via directional scrims and graceful offline fallback.
 */
export function renderAquaticCanopyHeader(state, {
  tone = 'owner',
  farmNameBn,
  farmNameEn,
  subtitleBn,
  subtitleEn,
  showFarmSwitcher = true,
  artSrc = '',
  extraHeroHtml = '',
}) {
  const isLight = tone === 'worker' || tone === 'accountant';
  const ringStroke = isLight ? '#0B6657' : '#FFFFFF';
  return `
    <header class="aq-canopy is-${tone}${artSrc ? ' has-art' : ''}">
      ${artSrc ? `
        <img
          class="aq-canopy-art is-${tone}"
          src="${artSrc}"
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          onerror="this.style.display='none'"
        />
        <div class="aq-canopy-scrim is-${tone}" aria-hidden="true"></div>
      ` : `
        <svg class="aq-canopy-ripples" viewBox="0 0 180 140" fill="none" aria-hidden="true">
          <circle cx="142" cy="36" r="28" stroke="${ringStroke}" stroke-width="1.2"/>
          <circle cx="142" cy="36" r="50" stroke="${ringStroke}" stroke-width="1" stroke-dasharray="4 4"/>
          <circle cx="142" cy="36" r="76" stroke="#D99C2B" stroke-width="1.1"/>
          <circle cx="142" cy="36" r="102" stroke="${ringStroke}" stroke-width="0.9"/>
        </svg>
      `}
      <div class="aq-canopy-top">
        ${showFarmSwitcher ? `
          <button class="aq-canopy-switcher" data-action="open-context-switcher" type="button" aria-label="${t(state, 'খামার পরিবর্তন করুন', 'Switch Farm')}">
            <div style="min-width:0;">
              <div class="aq-canopy-farm-row">
                <span class="aq-canopy-farm-name">${t(state, farmNameBn, farmNameEn)}</span>
                ${icon('chevronDown', 16)}
              </div>
              <div class="aq-canopy-sub">${t(state, subtitleBn, subtitleEn)}</div>
            </div>
          </button>
        ` : `
          <div style="min-width:0;">
            <div class="aq-canopy-farm-name">${t(state, farmNameBn, farmNameEn)}</div>
            <div class="aq-canopy-sub">${t(state, subtitleBn, subtitleEn)}</div>
          </div>
        `}
        <div class="app-topbar-actions">
          ${renderSyncPill(state, true)}
          <button class="pb-icon-btn aq-canopy-bell" data-nav="S24" type="button" aria-label="${t(state, 'বিজ্ঞপ্তি', 'Notifications')}">
            ${icon('bell', 18)}
            <span class="pb-notif-dot" aria-hidden="true"></span>
          </button>
        </div>
      </div>
      ${extraHeroHtml}
      ${!isLight ? `
        <svg class="aq-canopy-arch" viewBox="0 0 393 16" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0,0 Q196.5,16 393,0 L393,16 L0,16 Z" fill="#FAFBF9"/>
        </svg>
      ` : ''}
    </header>
  `;
}

export function renderTieredAlert(state, { tier = 'warning', whatBn, whatEn, whyBn, whyEn, ctaBn, ctaEn, nav }) {
  return `
    <div class="dash-alert-row tier-${tier}" data-nav="${nav}" role="button" tabindex="0">
      <div style="flex:1;min-width:0;">
        <div class="dash-alert-what">${t(state, whatBn, whatEn)}</div>
        <div class="dash-alert-why">${t(state, whyBn, whyEn)}</div>
        <div class="dash-alert-cta">
          <span>${t(state, ctaBn, ctaEn)}</span>
          ${icon('chevronRight', 14)}
        </div>
      </div>
    </div>
  `;
}

export function renderTopBar(state, { titleBn, titleEn, subBn = '', subEn = '', backScreen = null, showSync = true, rightAction = '' }) {
  return `
    <header class="app-topbar">
      <div class="app-topbar-left">
        ${backScreen ? `
          <button class="pb-icon-btn is-ghost" data-nav="${backScreen}" type="button" aria-label="${t(state, 'পিছনে যান', 'Go back')}">
            ${icon('chevronLeft', 22)}
          </button>
        ` : ''}
        <div style="min-width:0">
          <div class="app-topbar-title">${t(state, titleBn, titleEn)}</div>
          ${subBn ? `<div class="app-topbar-sub">${t(state, subBn, subEn)}</div>` : ''}
        </div>
      </div>
      <div class="app-topbar-actions">
        ${showSync ? renderSyncPill(state, true) : ''}
        ${rightAction}
      </div>
    </header>
  `;
}

export function renderContextLockBar(state, { showPond = true, showCycle = true } = {}) {
  const farm = state.farms.find((f) => f.id === state.selectedFarmId) || state.farms[0];
  const pond = state.ponds.find((p) => p.id === state.selectedPondId) || state.ponds[0];
  const parts = [t(state, farm.nameBn, farm.nameEn)];
  if (showPond && pond) parts.push(t(state, pond.nameBn, pond.nameEn));
  if (showCycle && pond) parts.push(pond.cycleId ? pond.cycleNameBn : t(state, 'সক্রিয় চক্র নেই', 'No active cycle'));

  return `
    <div class="context-lock-bar" role="region" aria-label="${t(state, 'নির্বাচিত খামার ও পুকুর', 'Selected Farm and Pond Context')}">
      <div class="context-lock-meta">
        <div class="context-lock-kicker">${t(state, 'বর্তমান খামার ও পুকুর (নিশ্চিতকৃত)', 'Active Context (Locked)')}</div>
        <div class="context-lock-value">${parts.join(' · ')}</div>
      </div>
      <button class="context-switch-btn" data-action="open-context-switcher" type="button">
        ${t(state, 'বদলান', 'Switch')}
      </button>
    </div>
  `;
}

/**
 * Shared SVG surface for the negative-space curved bottom navigation bar.
 * Leaves the central Record action surrounded by open app canvas.
 */
export function renderBottomNavBackdrop() {
  return `
    <svg class="bnav-backdrop-svg" viewBox="0 0 393 68" preserveAspectRatio="none" aria-hidden="true">
      <path
        d="M0,1 L142,1 C162,1 163,44 196.5,44 C230,44 231,1 251,1 L393,1 L393,68 L0,68 Z"
        fill="#FFFFFF"
      />
      <path
        d="M0,1 L142,1 C162,1 163,44 196.5,44 C230,44 231,1 251,1 L393,1"
        fill="none"
        stroke="#E3EAE5"
        stroke-width="1"
        vector-effect="non-scaling-stroke"
      />
    </svg>
  `;
}

/**
 * Role-Aware Bottom Navigation:
 * Each persona sees destinations tailored to their responsibility and permissions.
 */
export function renderBottomNav(state, activeTab) {
  const navByRole = {
    owner: [
      { id: 'home', screen: 'S04', icon: 'home', bn: 'হোম', en: 'Home' },
      { id: 'ponds', screen: 'S06A', icon: 'pond', bn: 'পুকুর', en: 'Ponds' },
      { id: 'record', screen: 'S09', icon: 'quickRecord', bn: 'রেকর্ড', en: 'Record', center: true },
      { id: 'reports', screen: 'S17', icon: 'report', bn: 'রিপোর্ট', en: 'Reports' },
      { id: 'profile', screen: 'S26', icon: 'profile', bn: 'প্রোফাইল', en: 'Profile' },
    ],
    manager: [
      { id: 'home', screen: 'S04', icon: 'home', bn: 'হোম', en: 'Home' },
      { id: 'ponds', screen: 'S06A', icon: 'pond', bn: 'পুকুর', en: 'Ponds' },
      { id: 'record', screen: 'S09', icon: 'quickRecord', bn: 'রেকর্ড', en: 'Record', center: true },
      { id: 'reports', screen: 'S21', icon: 'check', bn: 'কাজ', en: 'Tasks' },
      { id: 'profile', screen: 'S26', icon: 'profile', bn: 'প্রোফাইল', en: 'Profile' },
    ],
    worker: [
      { id: 'home', screen: 'S04', icon: 'home', bn: 'হোম', en: 'Home' },
      { id: 'ponds', screen: 'S06A', icon: 'pond', bn: 'আমার পুকুর', en: 'My Ponds' },
      { id: 'record', screen: 'S09', icon: 'quickRecord', bn: 'দ্রুত কাজ', en: 'Quick Log', center: true },
      { id: 'reports', screen: 'S21', icon: 'check', bn: 'কাজ', en: 'Tasks' },
      { id: 'profile', screen: 'S26', icon: 'profile', bn: 'প্রোফাইল', en: 'Profile' },
    ],
    accountant: [
      { id: 'home', screen: 'S04', icon: 'home', bn: 'হোম', en: 'Home' },
      { id: 'ponds', screen: 'S14', icon: 'wallet', bn: 'খাতা', en: 'Ledger' },
      { id: 'record', screen: 'S14', icon: 'quickRecord', bn: 'হিসাব', en: 'Entry', center: true },
      { id: 'reports', screen: 'S17', icon: 'report', bn: 'রিপোর্ট', en: 'Reports' },
      { id: 'profile', screen: 'S26', icon: 'profile', bn: 'প্রোফাইল', en: 'Profile' },
    ],
  };

  const items = navByRole[state.persona] || navByRole.owner;

  return renderBottomNavBackdrop() + items.map((item) => {
    if (item.center) {
      return `
        <div class="bnav-center-slot">
          <button
            class="bnav-signature-btn"
            data-action="open-record-sheet"
            data-nav="${item.screen}"
            type="button"
            aria-label="${t(state, 'দ্রুত রেকর্ড মেনু খুলুন', 'Open Quick Record Actions')}"
          >
            <span class="bnav-signature-squircle">
              ${icon(item.icon, 23)}
            </span>
            <span class="bnav-signature-label">${t(state, item.bn, item.en)}</span>
          </button>
        </div>
      `;
    }
    return `
      <button
        class="bnav-item ${activeTab === item.id ? 'is-active' : ''}"
        data-action="nav"
        data-nav="${item.screen}"
        type="button"
        aria-label="${t(state, item.bn, item.en)}"
        aria-current="${activeTab === item.id ? 'page' : 'false'}"
      >
        <span class="bnav-icon-wrap">${icon(item.icon, 20)}</span>
        <span class="bnav-label">${t(state, item.bn, item.en)}</span>
      </button>
    `;
  }).join('');
}

export function renderProgressiveDisclosure(state, id, contentHtml) {
  return `
    <button class="pb-disclosure-btn" data-action="toggle-disclosure" data-target="${id}" type="button" aria-expanded="false">
      <span>${t(state, 'আরও তথ্য যোগ করুন (ঐচ্ছিক)', 'Add more details (Optional)')}</span>
      ${icon('chevronDown', 18)}
    </button>
    <div id="${id}" class="hidden" style="margin-bottom:14px;">
      ${contentHtml}
    </div>
  `;
}

export function renderPermissionRestricted(state, titleBn = 'আর্থিক তথ্য সংরক্ষিত', descBn = 'খামার মালিকের অনুমতি ছাড়া এই অংশের আয়, ব্যয় বা লাভের হিসাব কর্মী অ্যাকাউন্টে প্রদর্শন করা হয় না।') {
  return `
    <div class="state-box">
      <div class="state-icon">${icon('lock', 24)}</div>
      <div style="font-size:16px;font-weight:700;color:var(--pb-forest-text);margin-bottom:6px;">
        ${t(state, titleBn, 'Financial Access Restricted')}
      </div>
      <div style="font-size:13.5px;color:var(--pb-text-secondary);line-height:1.5;margin-bottom:16px;">
        ${t(state, descBn, 'Revenue, expenses, and profit figures are protected and hidden for this role unless explicitly permitted.')}
      </div>
      <button class="pb-btn pb-btn-soft" data-nav="S04" type="button">
        ${t(state, 'হোম পেজে ফিরে যান', 'Return to Home')}
      </button>
    </div>
  `;
}

export function renderChartCard(state, { titleBn, titleEn, periodBn, unitBn, legend = [], bars = [], insightBn, tableRows = [], showTable = false }) {
  const maxVal = Math.max(...bars.map((b) => Math.max(b.v1 || 0, b.v2 || 0)), 1);
  const svgW = 320;
  const svgH = 148;
  const barGroupW = svgW / Math.max(bars.length, 1);

  const svgBars = bars.map((b, i) => {
    const xBase = i * barGroupW + 10;
    const h1 = Math.round(((b.v1 || 0) / maxVal) * 98);
    const y1 = 116 - h1;
    const hasSecond = typeof b.v2 === 'number';
    const w = hasSecond ? Math.min(18, barGroupW * 0.34) : Math.min(28, barGroupW * 0.52);
    const h2 = hasSecond ? Math.round((b.v2 / maxVal) * 98) : 0;
    const y2 = 116 - h2;

    return `
      <g>
        <rect x="${xBase}" y="${y1}" width="${w}" height="${h1}" rx="4" fill="#0B6657"/>
        ${hasSecond ? `<rect x="${xBase + w + 4}" y="${y2}" width="${w}" height="${h2}" rx="4" fill="#D99C2B"/>` : ''}
        <text x="${xBase + (hasSecond ? w + 2 : w / 2)}" y="135" text-anchor="middle" font-size="10" fill="#66746E" font-family="Noto Sans Bengali, Inter, sans-serif">${b.label}</text>
      </g>
    `;
  }).join('');

  return `
    <div class="chart-card">
      <div class="chart-header">
        <div>
          <div class="chart-title">${t(state, titleBn, titleEn)}</div>
          <div class="chart-meta">${periodBn} · ${t(state, 'একক:', 'Unit:')} ${unitBn}</div>
        </div>
        <button class="pb-chip" style="min-height:32px;padding:0 10px;font-size:11.5px;" data-action="toggle-report-table" type="button">
          ${icon('table', 14)}
          <span>${showTable ? t(state, 'চার্ট দেখুন', 'Chart') : t(state, 'তালিকা', 'Table')}</span>
        </button>
      </div>

      ${legend.length ? `
        <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:8px;font-size:11.5px;color:var(--pb-text-secondary);">
          ${legend.map((l) => `
            <span style="display:inline-flex;align-items:center;gap:5px;">
              <span style="width:9px;height:9px;border-radius:3px;background:${l.color};display:inline-block;"></span>
              ${l.label}
            </span>
          `).join('')}
        </div>
      ` : ''}

      ${showTable ? `
        <table class="chart-table">
          <thead>
            <tr>
              <th>${t(state, 'সময় / খাত', 'Period / Item')}</th>
              <th style="text-align:right">${legend[0]?.label || t(state, 'মান', 'Value')}</th>
              ${legend[1] ? `<th style="text-align:right">${legend[1].label}</th>` : ''}
            </tr>
          </thead>
          <tbody>
            ${tableRows.map((r) => `
              <tr>
                <td>${r.label}</td>
                <td style="text-align:right;font-weight:600;">${r.c1}</td>
                ${legend[1] ? `<td style="text-align:right;font-weight:600;">${r.c2}</td>` : ''}
              </tr>
            `).join('')}
          </tbody>
        </table>
      ` : `
        <svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="148" role="img" aria-label="${t(state, titleBn, titleEn)}">
          <line x1="4" y1="20" x2="${svgW - 4}" y2="20" stroke="#EEF3F0" stroke-dasharray="3 3"/>
          <line x1="4" y1="68" x2="${svgW - 4}" y2="68" stroke="#EEF3F0" stroke-dasharray="3 3"/>
          <line x1="4" y1="116" x2="${svgW - 4}" y2="116" stroke="#E3EAE5"/>
          ${svgBars}
        </svg>
      `}

      <div class="chart-insight">
        <strong>${t(state, 'সহজ ব্যাখ্যা:', 'Insight:')}</strong> ${insightBn}
      </div>
    </div>
  `;
}

export function renderDemoSampleBadge(state) {
  return `<span class="pb-badge neutral">${t(state, 'নমুনা ও আনুমানিক তথ্য', 'Demo & Estimated Data')}</span>`;
}
