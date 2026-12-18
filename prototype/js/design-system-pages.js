/**
 * PukurBondhu Design System & Figma Page Architecture (Pages 00 — 16)
 */

import { icon, brandLogoSvg, stateArtworkSvg } from './icons.js';
import { renderBottomNavBackdrop } from './components.js';
import { SCREEN_CATALOG, EDGE_STATES, FLOWS, SYNC_STATES } from './data.js';

export const DS_PAGES = [
  { id: '00', title: '00 — Project Overview' },
  { id: '01', title: '01 — Brand Identity & Moodboard' },
  { id: '02', title: '02 — Design Tokens' },
  { id: '03', title: '03 — Typography & Colours' },
  { id: '04', title: '04 — Components (All States)' },
  { id: '05', title: '05 — Navigation & User Flows' },
  { id: '06', title: '06 — Onboarding (S01–S03)' },
  { id: '07', title: '07 — Farm Management (S04–S05)' },
  { id: '08', title: '08 — Pond Management (S06–S08)' },
  { id: '09', title: '09 — Operations (S09–S13)' },
  { id: '10', title: '10 — Finance (S14–S16)' },
  { id: '11', title: '11 — Reports & Analytics (S17)' },
  { id: '12', title: '12 — Team & Permissions (S18–S24)' },
  { id: '13', title: '13 — Settings & Account (S25–S29)' },
  { id: '14', title: '14 — Empty, Loading & Error States' },
  { id: '15', title: '15 — Interactive Prototype' },
  { id: '16', title: '16 — Developer Handoff (RN + Expo)' },
];

export function renderDesignSystemPage(pageId, compState = 'default') {
  switch (pageId) {
    case '00':
      return `
        <div class="ds-page-header">
          <div class="ds-page-kicker">00 — PROJECT OVERVIEW</div>
          <h1 class="ds-page-title">পুকুরবন্ধু (PukurBondhu) — Smart Fish Farm Management</h1>
          <p style="color:var(--pb-text-secondary);max-width:760px;line-height:1.6;">
            Quiet Luxury Agritech Android-first UI/UX design system for Bangladeshi commercial fish farmers, managers, workers, and accountants. Designed for React Native + Expo with offline-first honesty, context-locked data entry, and Bengali-first readability.
          </p>
        </div>
        <div class="ds-grid-3" style="margin-bottom:20px;">
          <div class="ds-card"><div class="metric-label">Primary Target Frame</div><div class="metric-value">393 × 852 dp</div><div class="metric-sub">Also verified at 360×800 &amp; 412×915</div></div>
          <div class="ds-card"><div class="metric-label">Screen Inventory</div><div class="metric-value">30 Screens</div><div class="metric-sub">S01–S29 + 21 Edge/Error States</div></div>
          <div class="ds-card"><div class="metric-label">Core Promise</div><div style="font-size:16px;font-weight:700;margin-top:6px;">আপনার পুকুর, আপনার হিসাব, আপনার লাভ।</div><div class="metric-sub">Your ponds. Your operations. Your numbers.</div></div>
        </div>
        <div class="ds-card">
          <h3 style="margin-top:0;">4 User Personas &amp; Role Separation</h3>
          <div class="ds-grid-2">
            <div><strong>Persona A — Farm Owner:</strong> Multi-farm overview, feed stock, revenue, receivables, estimated profit, team approvals, audit trail.</div>
            <div><strong>Persona B — Farm Manager:</strong> Assigned ponds, daily feeding, water quality tests, mortality logs, task assignment, daily reporting.</div>
            <div><strong>Persona C — Farm Worker:</strong> Ultra-simple task &amp; quick feeding view. Private financial figures strictly hidden by default.</div>
            <div><strong>Persona D — Farm Accountant:</strong> Expense ledger (with audit-safe void/correction), harvest sales, buyer dues, financial reports.</div>
          </div>
        </div>
      `;

    case '01':
      return `
        <div class="ds-page-header">
          <div class="ds-page-kicker">01 — BRAND IDENTITY &amp; MOODBOARD</div>
          <h1 class="ds-page-title">Quiet Luxury Agritech — Visual Direction</h1>
        </div>
        <div class="ds-grid-2">
          <div class="ds-card">
            <h3 style="margin-top:0;">Original Brand Mark (Pond Ripple + Rui Fin)</h3>
            <div style="display:flex;gap:16px;align-items:center;margin:16px 0;">
              <div style="padding:20px;background:#FAFBF9;border:1px solid var(--pb-border);border-radius:18px;">${brandLogoSvg(56, 'teal')}</div>
              <div style="padding:20px;background:#0B6657;border-radius:18px;">${brandLogoSvg(56, 'white')}</div>
            </div>
            <p style="font-size:13.5px;color:var(--pb-text-secondary);line-height:1.55;">
              Continuous 2px stroke geometry combining calm water ripples and a refined Rui/Pangas silhouette, accented with a single Warm Gold (#D99C2B) focal eye. Exportable pure SVG for splash, headers, and PDF receipts.
            </p>
          </div>
          <div class="ds-card">
            <h3 style="margin-top:0;">Visual Moodboard &amp; Guardrails</h3>
            <ul style="font-size:13.5px;line-height:1.65;color:var(--pb-text-body);padding-left:18px;">
              <li><strong>Materials:</strong> Botanical paper canvas (#FAFBF9), crisp ledger white (#FFFFFF), calm river deep teal (#0B6657), hairline borders (#E3EAE5).</li>
              <li><strong>Restraint:</strong> Gold (#D99C2B) reserved strictly for subtle highlights, active attention cues, and pending states.</li>
              <li><strong>Strictly Avoided:</strong> Heavy drop shadows, neon/crypto dark cards, glassmorphism blurs, emoji icons, and overcrowded grids.</li>
            </ul>
          </div>
        </div>
      `;

    case '02':
      return `
        <div class="ds-page-header">
          <div class="ds-page-kicker">02 — DESIGN TOKENS</div>
          <h1 class="ds-page-title">Three-Layer Token Architecture</h1>
          <p style="color:var(--pb-text-secondary);">Exported cleanly in <code>tokens/pukurbondhu.tokens.json</code> and <code>tokens/theme.ts</code> for React Native + Expo.</p>
        </div>
        <div class="ds-grid-2">
          <div class="ds-card">
            <h3 style="margin-top:0;">Spacing &amp; Touch Targets</h3>
            <table class="chart-table">
              <thead><tr><th>Token</th><th>Value</th><th>Usage</th></tr></thead>
              <tbody>
                <tr><td><code>space.xs / sm</code></td><td class="num">4dp / 8dp</td><td>Inline icon gaps, chip gaps</td></tr>
                <tr><td><code>space.md / lg</code></td><td class="num">12dp / 16dp</td><td>Screen horizontal gutter, card padding</td></tr>
                <tr><td><code>space.xl / 2xl</code></td><td class="num">20dp / 24dp</td><td>Section vertical rhythm</td></tr>
                <tr><td><code>touchTarget.min</code></td><td class="num">48 × 48 dp</td><td>Mandatory Android button/row minimum</td></tr>
              </tbody>
            </table>
          </div>
          <div class="ds-card">
            <h3 style="margin-top:0;">Corner Radii &amp; Elevation</h3>
            <table class="chart-table">
              <thead><tr><th>Token</th><th>Value</th><th>Surface</th></tr></thead>
              <tbody>
                <tr><td><code>radius.sm</code></td><td class="num">10–12dp</td><td>Badges, chips, segmented controls</td></tr>
                <tr><td><code>radius.md</code></td><td class="num">14–16dp</td><td>Standard cards, inputs, primary buttons</td></tr>
                <tr><td><code>radius.xl</code></td><td class="num">20dp</td><td>Hero summary cards, context bars</td></tr>
                <tr><td><code>radius.sheet</code></td><td class="num">24dp</td><td>Bottom sheets &amp; confirmation dialogs</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      `;

    case '03': {
      const swatches = [
        { name: 'Primary Deep Teal', hex: '#0B6657', role: 'Primary buttons, active nav, hero card' },
        { name: 'Dark Forest Text', hex: '#174A3E', role: 'Headings & high-contrast body text' },
        { name: 'Pale Green', hex: '#E8F3EE', role: 'Selected chips, positive badge tint' },
        { name: 'Soft Surface', hex: '#F4F8F6', role: 'Context lock bar, nested metric surface' },
        { name: 'Warm Accent', hex: '#D99C2B', role: 'Subtle highlights & pending cues' },
        { name: 'Error', hex: '#A33D36', role: 'Validation errors, critical alerts, void' },
        { name: 'Main Background', hex: '#FAFBF9', role: 'Screen canvas background' },
        { name: 'White Surface', hex: '#FFFFFF', role: 'Cards, sheets, bottom bar' },
        { name: 'Secondary Text', hex: '#66746E', role: 'Labels, timestamps, unit hints' },
        { name: 'Border', hex: '#E3EAE5', role: '1dp structural card & row hairlines' },
        { name: 'Subtle Background', hex: '#EEF3F0', role: 'Tracks, table headers, offline chips' },
      ];
      return `
        <div class="ds-page-header">
          <div class="ds-page-kicker">03 — TYPOGRAPHY &amp; COLOURS</div>
          <h1 class="ds-page-title">Colour System &amp; Bengali/Latin Type Scale</h1>
        </div>
        <div class="ds-grid-3" style="margin-bottom:24px;">
          ${swatches.map((s) => `
            <div class="ds-card" style="padding:14px;">
              <div class="swatch-chip" style="background:${s.hex};"></div>
              <div style="font-weight:700;font-size:14px;">${s.name}</div>
              <div class="num" style="font-size:12px;color:var(--pb-deep-teal);font-weight:600;">${s.hex}</div>
              <div style="font-size:12px;color:var(--pb-text-secondary);margin-top:4px;">${s.role}</div>
            </div>
          `).join('')}
        </div>
        <div class="ds-card">
          <h3 style="margin-top:0;">Typography Pair: Noto Sans Bengali + Inter (Tabular Numerals)</h3>
          <div style="display:flex;flex-direction:column;gap:12px;">
            <div><span class="pb-badge neutral">Display · 26sp / 36sp · 700</span> <div style="font-size:26px;font-weight:700;margin-top:4px;">রহমান ফিশ ফার্ম · Rahman Fish Farm</div></div>
            <div><span class="pb-badge neutral">Metric Large · 28sp · Tabular</span> <div class="num" style="font-size:28px;font-weight:700;color:var(--pb-deep-teal);">৳৫০,০০০ · ২০ কেজি</div></div>
            <div><span class="pb-badge neutral">H2 Section · 18sp / 26sp · 600</span> <div style="font-size:18px;font-weight:600;">আজকের খাদ্য ও পুকুরের সারসংক্ষেপ</div></div>
            <div><span class="pb-badge neutral">Body · 16sp / 25sp · 400</span> <div style="font-size:16px;line-height:1.56;">পুকুর ০১-এ সকাল ৭:৩০ টায় ২০ কেজি মেগা ফ্লোটিং ফিড দেওয়া হয়েছে।</div></div>
          </div>
        </div>
      `;
    }

    case '04':
      return `
        <div class="ds-page-header">
          <div class="ds-page-kicker">04 — REUSABLE COMPONENT &amp; SIGNATURE BUTTON SYSTEM</div>
          <h1 class="ds-page-title">PukurBondhu Signature Buttons &amp; Luxury Components</h1>
          <div class="chip-row" style="margin:12px 0 0;padding:0;flex-wrap:wrap;overflow:visible;">
            ${['default', 'selected', 'disabled', 'loading', 'success', 'error'].map((st) => `
              <button class="pb-chip ${compState === st ? 'is-selected' : ''}" data-action="set-ds-comp-state" data-state="${st}" type="button">State: ${st.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>
        <div class="ds-grid-2">
          <div class="ds-card">
            <h3 style="margin-top:0;">A–E. Signature Button System (≥ 48dp Targets)</h3>
            <div style="display:flex;flex-direction:column;gap:10px;">
              <button class="pb-btn pb-btn-primary ${compState === 'disabled' ? 'is-disabled' : ''} ${compState === 'loading' ? 'is-loading' : ''} ${compState === 'success' ? 'is-success' : ''} ${compState === 'error' ? 'is-error' : ''}" ${compState === 'disabled' ? 'disabled' : ''} type="button">
                ${compState === 'loading' ? 'সংরক্ষণ হচ্ছে...' : compState === 'success' ? 'সংরক্ষিত হয়েছে' : 'Primary Signature · তথ্য সংরক্ষণ করুন'}
              </button>
              <button class="pb-btn pb-btn-secondary ${compState === 'disabled' ? 'is-disabled' : ''}" ${compState === 'disabled' ? 'disabled' : ''} type="button">
                Secondary · লোকাল মোডে চালু করুন
              </button>
              <button class="pb-btn pb-btn-soft ${compState === 'selected' ? 'is-selected' : ''}" type="button">
                Tertiary / Soft · আরও তথ্য যোগ করুন
              </button>
              <button class="pb-btn pb-btn-danger" type="button">
                ${icon('trash', 17)}
                <span>Destructive · পুকুর আর্কাইভ বা বাতিল</span>
              </button>
              <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                <button class="pb-icon-btn" type="button" aria-label="Notifications">${icon('bell', 20)}<span class="pb-notif-dot"></span></button>
                <button class="pb-icon-btn" type="button" aria-label="Edit">${icon('edit', 19)}</button>
                <button class="pb-link-btn" type="button">Text Action · সব দেখুন ${icon('chevronRight', 15)}</button>
                <button class="pb-toggle ${compState === 'selected' || compState === 'success' ? 'is-on' : ''}" type="button" aria-label="Toggle switch"></button>
              </div>
            </div>
          </div>

          <div class="ds-card">
            <h3 style="margin-top:0;">F. Specialized Operational Tiles, Inputs &amp; Pond-Ripple Art</h3>
            <div class="dash-action-rail" style="margin-bottom:12px;">
              <button class="dash-action-btn" type="button"><span class="dash-action-icon">${icon('feed', 18)}</span><span class="dash-action-label">খাদ্য এন্ট্রি</span></button>
              <button class="dash-action-btn" type="button"><span class="dash-action-icon">${icon('droplet', 18)}</span><span class="dash-action-label">পানি পরীক্ষা</span></button>
            </div>
            <div class="pb-field">
              <label class="pb-label"><span>খাদ্যের পরিমাণ (Numeric Input)</span></label>
              <div class="pb-input-wrap">
                <input class="pb-input pb-input-numeric ${compState === 'error' ? 'is-error' : ''}" value="${compState === 'error' ? '0' : '20'}" ${compState === 'disabled' ? 'disabled' : ''} />
                <span class="pb-input-unit">কেজি</span>
              </div>
              ${compState === 'error' ? `<div class="pb-error-msg">খাদ্যের পরিমাণ ০ কেজির বেশি হতে হবে।</div>` : ''}
            </div>
            <div style="display:flex;gap:14px;align-items:center;justify-content:space-around;padding-top:6px;">
              ${stateArtworkSvg('pond', 58)}
              ${stateArtworkSvg('success', 58)}
              ${stateArtworkSvg('warning', 58)}
              ${stateArtworkSvg('offline', 58)}
            </div>
          </div>
        </div>
      `;

    case '05':
      return `
        <div class="ds-page-header">
          <div class="ds-page-kicker">05 — NAVIGATION &amp; USER FLOWS</div>
          <h1 class="ds-page-title">5-Tab Bottom Navigation &amp; Flows A–F</h1>
        </div>
        <div class="ds-card" style="margin-bottom:18px;">
          <h3 style="margin-top:0;">Primary Android Bottom Navigation Destinations</h3>
          <div style="max-width:410px;border:1px solid var(--pb-border);border-radius:16px;padding-top:34px;background:var(--pb-bg-main);overflow:hidden;">
            <div class="app-bottom-nav" style="position:relative;bottom:auto;">
              ${renderBottomNavBackdrop()}
              <div class="bnav-item is-active"><span class="bnav-icon-wrap">${icon('home', 20)}</span><span class="bnav-label">হোম</span></div>
              <div class="bnav-item"><span class="bnav-icon-wrap">${icon('pond', 20)}</span><span class="bnav-label">পুকুর</span></div>
              <div class="bnav-center-slot"><div class="bnav-signature-btn"><span class="bnav-signature-squircle">${icon('quickRecord', 23)}</span><span class="bnav-signature-label">রেকর্ড</span></div></div>
              <div class="bnav-item"><span class="bnav-icon-wrap">${icon('report', 20)}</span><span class="bnav-label">রিপোর্ট</span></div>
              <div class="bnav-item"><span class="bnav-icon-wrap">${icon('profile', 20)}</span><span class="bnav-label">প্রোফাইল</span></div>
            </div>
          </div>
        </div>
        <div class="ds-grid-2">
          ${FLOWS.map((fl) => `
            <div class="ds-card">
              <div style="font-weight:700;font-size:15px;color:var(--pb-forest-text);">${fl.title}</div>
              <div style="font-size:12.5px;color:var(--pb-text-secondary);margin:4px 0 10px;">${fl.subtitle}</div>
              <button class="pb-btn pb-btn-soft pb-btn-sm" data-action="launch-flow" data-flow="${fl.id}" type="button">Run Clickable Flow ${fl.id}</button>
            </div>
          `).join('')}
        </div>
      `;

    case '14':
      return `
        <div class="ds-page-header">
          <div class="ds-page-kicker">14 — EMPTY, LOADING &amp; ERROR STATES</div>
          <h1 class="ds-page-title">All 21 Mandatory Edge, Sync &amp; Error States</h1>
        </div>
        <div class="ds-grid-3">
          ${EDGE_STATES.map((es) => `
            <div class="ds-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <span class="pb-badge ${es.tone === 'offline' ? 'neutral' : es.tone}">${es.id} · ${es.titleEn}</span>
              </div>
              <div style="font-weight:700;font-size:15px;margin-bottom:4px;">${es.titleBn}</div>
              <div style="font-size:12.5px;color:var(--pb-text-secondary);line-height:1.5;margin-bottom:10px;">${es.descBn}</div>
              <button class="pb-btn pb-btn-soft pb-btn-sm" data-action="preview-edge-in-device" data-edge="${es.id}" type="button">${es.ctaBn}</button>
            </div>
          `).join('')}
        </div>
      `;

    case '16':
      return `
        <div class="ds-page-header">
          <div class="ds-page-kicker">16 — DEVELOPER HANDOFF (REACT NATIVE + EXPO)</div>
          <h1 class="ds-page-title">Production Implementation Blueprint</h1>
        </div>
        <div class="ds-grid-2">
          <div class="ds-card">
            <h3 style="margin-top:0;">Expo &amp; Navigation Stack</h3>
            <ul style="font-size:13.5px;line-height:1.65;padding-left:18px;">
              <li><strong>Routing:</strong> <code>expo-router</code> with Bottom Tabs (<code>(tabs)/home</code>, <code>ponds</code>, <code>reports</code>, <code>profile</code>) + Modal Stack for central <code>RecordSheet</code>.</li>
              <li><strong>Fonts:</strong> <code>@expo-google-fonts/noto-sans-bengali</code> + <code>@expo-google-fonts/inter</code>.</li>
              <li><strong>Icons:</strong> <code>phosphor-react-native</code> (1.75–2px regular/bold) or custom <code>react-native-svg</code> for brand mark.</li>
              <li><strong>Offline Storage:</strong> Local SQLite (<code>expo-sqlite</code>) + write-ahead sync queue honoring the 7 <code>SYNC_STATES</code>.</li>
              <li><strong>Safe Areas &amp; Keyboard:</strong> <code>react-native-safe-area-context</code> + <code>KeyboardAvoidingView</code> + <code>android_ripple</code> on <code>Pressable</code> with <code>hitSlop</code> for ≥48dp targets.</li>
            </ul>
          </div>
          <div class="ds-card">
            <h3 style="margin-top:0;">Token Files &amp; Specs</h3>
            <p style="font-size:13px;color:var(--pb-text-secondary);line-height:1.55;">
              All colour, typography, spacing, border radius, and Android elevation values are codified in:
            </p>
            <ul style="font-size:13px;line-height:1.7;">
              <li><code>tokens/pukurbondhu.tokens.json</code> (W3C Design Tokens)</li>
              <li><code>tokens/theme.ts</code> (TypeScript theme export)</li>
              <li><code>design-system/pukurbondhu/MASTER.md</code> (Design System Master)</li>
            </ul>
          </div>
        </div>
      `;

    default: {
      const groupFilterMap = {
        '06': ['S01', 'S02', 'S03'],
        '07': ['S04', 'S05'],
        '08': ['S06A', 'S06B', 'S07', 'S08'],
        '09': ['S09', 'S10', 'S11', 'S12', 'S13'],
        '10': ['S14', 'S15', 'S16'],
        '11': ['S17'],
        '12': ['S18', 'S19', 'S20', 'S21', 'S22', 'S23', 'S24'],
        '13': ['S25', 'S26', 'S27', 'S28', 'S29'],
        '15': SCREEN_CATALOG.map((s) => s.id),
      };
      const ids = groupFilterMap[pageId] || [];
      const screens = SCREEN_CATALOG.filter((s) => ids.includes(s.id));
      const meta = DS_PAGES.find((p) => p.id === pageId);
      return `
        <div class="ds-page-header">
          <div class="ds-page-kicker">${meta?.title || ''}</div>
          <h1 class="ds-page-title">Screen Specifications &amp; Interactive Launch</h1>
        </div>
        <div class="ds-grid-3">
          ${screens.map((s) => `
            <div class="ds-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <span class="wb-screen-id">${s.id}</span>
                <span class="pb-badge neutral">${s.nav || 'modal/flow'}</span>
              </div>
              <div style="font-weight:700;font-size:16px;color:var(--pb-forest-text);">${s.titleBn}</div>
              <div style="font-size:13px;color:var(--pb-text-secondary);margin:4px 0 14px;">${s.titleEn}</div>
              <button class="pb-btn pb-btn-soft pb-btn-sm" data-action="open-screen-from-ds" data-screen="${s.id}" type="button">
                Open ${s.id} in Android Frame
              </button>
            </div>
          `).join('')}
        </div>
      `;
    }
  }
}
