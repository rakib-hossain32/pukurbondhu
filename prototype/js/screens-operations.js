/**
 * Batch 2 Screens: S09 — S17 (Complete PRD Fields, Validations, Formulas & Live Saves)
 */

import { icon } from './icons.js';
import { PERSONAS } from './data.js';
import {
  t,
  fNum,
  fMoney,
  renderTopBar,
  renderContextLockBar,
  renderProgressiveDisclosure,
  renderPermissionRestricted,
  renderChartCard,
  renderDemoSampleBadge,
} from './components.js';
import { calcFinancialSummary, calcApparentFCR, calcInventoryBalance } from './domain.js';

export function renderS09(state) {
  const persona = PERSONAS[state.persona];
  const selectedFeedId = state.selectedFeedId || state.feedInventory[0].id;
  const selectedFeed = state.feedInventory.find((f) => f.id === selectedFeedId) || state.feedInventory[0];
  const qty = state.quickFeedQty ?? 20;
  const invalidQty = Number(qty) <= 0 || Number.isNaN(Number(qty));
  const exceedsStock = Number(qty) > selectedFeed.remainingKg;
  const lastLog = state.feedLogs.find((fl) => fl.pondId === state.selectedPondId) || state.feedLogs[0];

  return `
    ${renderTopBar(state, { titleBn: 'দ্রুত খাদ্য এন্ট্রি', titleEn: 'Quick Feeding Entry', backScreen: 'S04' })}
    <div class="screen-pad">
      ${renderContextLockBar(state)}

      ${lastLog ? `
        <button class="pb-btn pb-btn-soft pb-btn-sm" style="width:100%;margin-bottom:12px;min-height:44px;justify-content:space-between;" data-action="repeat-last-feed" type="button">
          <span>${t(state, `গতকালের মতো দিন: ${fNum(state, lastLog.qtyKg)} কেজি (${lastLog.feedNameBn})`, `Repeat Last: ${lastLog.qtyKg} kg`)}</span>
          <span style="font-size:12px;">${t(state, '১-ট্যাপ', '1-Tap')}</span>
        </button>
      ` : ''}

      <div class="pb-card">
        <div class="pb-field">
          <label class="pb-label" for="feed-product-select">
            <span>${t(state, 'খাদ্যের ধরন নির্বাচন করুন', 'Feed Product')} <span class="pb-req">*</span></span>
            <button class="pb-link-btn" style="padding:0;font-size:12px;" data-nav="S10" type="button">${t(state, 'মজুদ দেখুন', 'Inventory')}</button>
          </label>
          <select id="feed-product-select" class="pb-select">
            ${state.feedInventory.map((f) => `
              <option value="${f.id}" ${f.id === selectedFeed.id ? 'selected' : ''}>${f.nameBn} (${t(state, 'স্টক:', 'Stock:')} ${fNum(state, f.remainingKg)} কেজি)</option>
            `).join('')}
          </select>
          <div class="pb-help">${selectedFeed.brandBn} · ${selectedFeed.feedTypeBn || 'ফ্লোটিং'}</div>
        </div>

        <div class="pb-field">
          <label class="pb-label" for="quick-feed-qty">
            <span>${t(state, 'খাদ্যের পরিমাণ', 'Quantity')} <span class="pb-req">*</span></span>
            <span style="font-size:12px;color:var(--pb-text-secondary);">${t(state, 'দৈনিক গড়: ১৮–২২ কেজি', 'Typical: 18–22 kg')}</span>
          </label>
          <div class="pb-input-wrap">
            <input
              id="quick-feed-qty"
              class="pb-input pb-input-numeric ${invalidQty ? 'is-error' : ''}"
              type="number"
              inputmode="decimal"
              value="${qty}"
            />
            <span class="pb-input-unit">${t(state, 'কেজি', 'kg')}</span>
          </div>
          ${invalidQty ? `<div class="pb-error-msg">${t(state, 'খাদ্যের পরিমাণ ০ কেজির বেশি হতে হবে।', 'Enter a valid quantity greater than 0 kg.')}</div>` : ''}
          ${!invalidQty && exceedsStock ? `<div class="pb-error-msg" style="color:var(--pb-warn);">${t(state, `সতর্কতা: স্টকে মাত্র ${fNum(state, selectedFeed.remainingKg)} কেজি আছে! সংরক্ষণ করলে স্টক শূন্যের নিচে যাবে না।`, 'Exceeds current stock balance.')}</div>` : ''}
        </div>

        <div class="chip-row" style="margin:0 0 14px;padding:2px 0;">
          ${[5, 10, 15, 20, 25, 40].map((v) => `
            <button
              class="pb-chip ${Number(qty) === v ? 'is-selected' : ''}"
              data-action="set-feed-qty"
              data-qty="${v}"
              type="button"
            >${fNum(state, v)} ${t(state, 'কেজি', 'kg')}</button>
          `).join('')}
        </div>

        ${persona.canSeeFinance ? `
          <div style="background:var(--pb-soft-surface);border-radius:12px;padding:10px 12px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;font-size:13px;">
            <span style="color:var(--pb-text-secondary);">${t(state, 'আনুমানিক খাদ্য মূল্য (স্ন্যাপশট)', 'Est. Feed Cost Snapshot')}</span>
            <span style="font-weight:700;color:var(--pb-forest-text);">${fMoney(state, (Number(qty) || 0) * selectedFeed.pricePerKg)}</span>
          </div>
        ` : ''}

        ${renderProgressiveDisclosure(state, 's09-extra', `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="pb-field">
              <label class="pb-label" for="feed-session-select"><span>${t(state, 'খাবারের বেলা', 'Feeding Session')}</span></label>
              <select id="feed-session-select" class="pb-select">
                <option selected>সকাল (Morning)</option>
                <option>দুপুর (Noon)</option>
                <option>বিকাল (Afternoon)</option>
              </select>
            </div>
            <div class="pb-field">
              <label class="pb-label" for="feed-worker-input"><span>${t(state, 'লিপিবদ্ধকারী', 'Recorded By')}</span></label>
              <input id="feed-worker-input" class="pb-input" value="${PERSONAS[state.persona].nameBn}" />
            </div>
          </div>
          <div class="pb-field">
            <label class="pb-label"><span>${t(state, 'তারিখ ও সময়', 'Date & Time')}</span></label>
            <input class="pb-input" value="১৭ ডিসে ২০২৬, সকাল ১০:৫৫" />
          </div>
          <div class="pb-field" style="margin-bottom:0;">
            <label class="pb-label" for="feed-note-input"><span>${t(state, 'মন্তব্য / পর্যবেক্ষণ', 'Notes')}</span></label>
            <input id="feed-note-input" class="pb-input" placeholder="${t(state, 'মাছ স্বাভাবিকভাবে খাবার খাচ্ছে', 'Fish feeding actively')}" />
          </div>
        `)}

        <button class="pb-btn pb-btn-primary" data-action="save-quick-feed" type="button">
          ${icon('check', 18)}
          <span>${t(state, 'সংরক্ষণ করুন (অফলাইন প্রস্তুত)', 'Save Feeding Entry')}</span>
        </button>
      </div>
    </div>
  `;
}

export function renderS10(state) {
  const totalPurchased = state.feedInventory.reduce((s, f) => s + (f.openingKg || 0) + f.purchasedKg, 0);
  const totalConsumed = state.feedInventory.reduce((s, f) => s + f.consumedKg, 0);
  const totalRemaining = state.feedInventory.reduce((s, f) => s + f.remainingKg, 0);

  return `
    ${renderTopBar(state, {
      titleBn: 'খাদ্য মজুদ (ইনভেন্টরি)',
      titleEn: 'Feed Inventory',
      backScreen: 'S04',
      rightAction: `<button class="pb-btn pb-btn-soft pb-btn-sm" data-action="open-feed-purchase" type="button">+ ${t(state, 'ক্রয়', 'Buy')}</button>`,
    })}
    <div class="screen-pad">
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;">
        <div class="metric-card" style="padding:11px;">
          <div class="metric-label">${t(state, 'মোট জোগান', 'Total In')}</div>
          <div class="metric-value" style="font-size:17px;">${fNum(state, totalPurchased)} <span style="font-size:11px;">কেজি</span></div>
        </div>
        <div class="metric-card" style="padding:11px;">
          <div class="metric-label">${t(state, 'মোট ব্যবহৃত', 'Consumed')}</div>
          <div class="metric-value" style="font-size:17px;">${fNum(state, totalConsumed)} <span style="font-size:11px;">কেজি</span></div>
        </div>
        <div class="metric-card" style="padding:11px;background:var(--pb-pale-green);border-color:var(--pb-pos-border);">
          <div class="metric-label">${t(state, 'বর্তমান স্টক', 'Balance')}</div>
          <div class="metric-value" style="font-size:17px;color:var(--pb-deep-teal);">${fNum(state, totalRemaining)} <span style="font-size:11px;">কেজি</span></div>
        </div>
      </div>

      ${state.feedInventory.map((f) => {
        const isLow = f.remainingKg < f.minAlertKg;
        const derivedBal = calcInventoryBalance({
          opening: f.openingKg || 0,
          purchased: f.purchasedKg,
          consumed: f.consumedKg,
          adjusted: f.adjustedKg || 0,
        });
        const pct = Math.min(100, Math.round((derivedBal / Math.max((f.openingKg || 0) + f.purchasedKg, 1)) * 100));
        return `
          <div class="pb-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div>
                <div style="font-size:15.5px;font-weight:700;color:var(--pb-forest-text);">${f.nameBn}</div>
                <div style="font-size:12px;color:var(--pb-text-secondary);margin-top:2px;">${f.brandBn} · ${f.feedTypeBn || 'ফ্লোটিং'} · ${f.supplierBn}</div>
              </div>
              <span class="pb-badge ${isLow ? 'warning' : 'positive'}">
                ${isLow ? t(state, 'কম স্টক', 'Low Stock') : t(state, 'পর্যাপ্ত', 'Healthy')}
              </span>
            </div>

            <div style="height:7px;background:var(--pb-surface-subtle);border-radius:999px;overflow:hidden;margin:12px 0 8px;">
              <div style="width:${pct}%;height:100%;background:${isLow ? 'var(--pb-warm-accent)' : 'var(--pb-deep-teal)'};border-radius:999px;"></div>
            </div>

            <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--pb-text-secondary);">
              <span>${t(state, 'প্রারম্ভিক:', 'Open:')} <strong>${fNum(state, f.openingKg || 0)}</strong> · ${t(state, 'ক্রয়:', 'Buy:')} <strong>${fNum(state, f.purchasedKg)}</strong> · ${t(state, 'খরচ:', 'Use:')} <strong>${fNum(state, f.consumedKg)}</strong></span>
              <span style="color:var(--pb-forest-text);font-weight:700;">${fNum(state, derivedBal)} কেজি</span>
            </div>
            <div style="display:flex;gap:8px;margin-top:10px;">
              <button class="pb-btn pb-btn-soft pb-btn-sm" style="flex:1;" data-action="open-feed-purchase" data-feed="${f.id}" type="button">+ ${t(state, 'ক্রয় যোগ', 'Add Purchase')}</button>
              <button class="pb-btn pb-btn-secondary pb-btn-sm" style="flex:1;" data-action="open-feed-adjust" data-feed="${f.id}" type="button">${t(state, 'সমন্বয় (কারণসহ)', 'Adjust (Audit)')}</button>
            </div>
          </div>
        `;
      }).join('')}

      <div class="pb-section-header">
        <div class="pb-section-title">${t(state, 'স্টক মুভমেন্ট খাতা (Inventory Ledger)', 'Stock Movements')}</div>
      </div>
      <div class="pb-card">
        ${state.inventoryMovements.slice(0, 5).map((mv) => `
          <div class="pb-list-item">
            <div>
              <div class="pb-list-title">${mv.type} · ${mv.reasonBn}</div>
              <div class="pb-list-sub">${mv.dateBn} · ${mv.actorBn}</div>
            </div>
            <div style="font-weight:700;color:${mv.qtyKg >= 0 ? 'var(--pb-deep-teal)' : 'var(--pb-forest-text)'};">
              ${mv.qtyKg > 0 ? '+' : ''}${fNum(state, mv.qtyKg)} কেজি
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

export function renderS11(state) {
  const pond = state.ponds.find((p) => p.id === state.selectedPondId) || state.ponds[0];
  const w = pond.latestWater;
  const isWarn = w.status === 'warning' || w.do < 4.5;

  return `
    ${renderTopBar(state, { titleBn: 'পানির গুণমান পরীক্ষা', titleEn: 'Water Quality Monitoring', backScreen: 'S06B' })}
    <div class="screen-pad">
      ${renderContextLockBar(state, { showCycle: false })}

      <div class="pb-alert ${isWarn ? 'warning' : 'info'}">
        <div>${icon(isWarn ? 'alert' : 'check', 19)}</div>
        <div>
          <div class="pb-alert-title">
            ${isWarn ? t(state, 'বিশেষজ্ঞ নির্দেশিত সতর্কতা: অক্সিজেন কম হতে পারে', 'Expert-Reviewed Notice: Low DO Reading') : t(state, 'সর্বশেষ রিডিং স্বাভাবিক সীমার মধ্যে আছে', 'Latest Readings Within Reference Range')}
          </div>
          <div class="pb-alert-body">
            ${t(state, 'তথ্যসূত্র: মৎস্য বিশেষজ্ঞ পর্যালোচিত রেফারেন্স প্রোফাইল (সংস্করণ ১.০ · ডিসে ২০২৬)। এটি কোনো চূড়ান্ত রোগ নির্ণয় নয়।', 'Source: Fisheries specialist reference v1.0. Not a definitive diagnosis.')}
          </div>
        </div>
      </div>

      <div class="pb-card">
        <div style="font-size:15px;font-weight:700;color:var(--pb-forest-text);margin-bottom:10px;">
          ${t(state, 'নতুন পরিমাপ লিখুন', 'Log Water Parameters')}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="pb-field">
            <label class="pb-label" for="water-ph-input"><span>pH</span><span style="font-size:11px;color:var(--pb-text-secondary);">৬.৫–৮.৫</span></label>
            <input id="water-ph-input" class="pb-input" type="number" step="0.1" value="${w.ph}" />
          </div>
          <div class="pb-field">
            <label class="pb-label" for="water-do-input"><span>${t(state, 'অক্সিজেন (DO)', 'DO (mg/L)')}</span><span style="font-size:11px;color:var(--pb-text-secondary);">≥৫.০</span></label>
            <input id="water-do-input" class="pb-input" type="number" step="0.1" value="${w.do}" />
          </div>
          <div class="pb-field">
            <label class="pb-label" for="water-temp-input"><span>${t(state, 'তাপমাত্রা (°C)', 'Temp (°C)')}</span><span style="font-size:11px;color:var(--pb-text-secondary);">২৬–৩১</span></label>
            <input id="water-temp-input" class="pb-input" type="number" step="0.1" value="${w.temp}" />
          </div>
          <div class="pb-field">
            <label class="pb-label" for="water-nh3-input"><span>${t(state, 'অ্যামোনিয়া (TAN)', 'Ammonia (mg/L)')}</span><span style="font-size:11px;color:var(--pb-text-secondary);">&lt;০.২৫</span></label>
            <input id="water-nh3-input" class="pb-input" type="number" step="0.01" value="${w.ammonia}" />
          </div>
        </div>

        ${renderProgressiveDisclosure(state, 's11-extra', `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="pb-field">
              <label class="pb-label"><span>${t(state, 'অ্যালকালিনিটি (mg/L)', 'Alkalinity')}</span></label>
              <input class="pb-input" value="${w.alkalinity}" />
            </div>
            <div class="pb-field">
              <label class="pb-label"><span>${t(state, 'পানির স্বচ্ছতা (সেমি)', 'Transparency (cm)')}</span></label>
              <input class="pb-input" value="${w.transparency}" />
            </div>
          </div>
          <div class="pb-field">
            <label class="pb-label" for="water-method-select"><span>${t(state, 'পরিমাপের পদ্ধতি ও যন্ত্র', 'Method & Device')}</span></label>
            <select id="water-method-select" class="pb-select">
              <option selected>ডিজিটাল DO মিটার (ক্যালিব্রেটেড)</option>
              <option>কেমিক্যাল রিএজেন্ট টেস্ট কিট</option>
              <option>সেচ্চি ডিস্ক ও অনুমান (ক্যালিব্রেশন অজানা)</option>
            </select>
          </div>
          <button class="pb-btn pb-btn-secondary" style="border-style:dashed;" data-action="toast" data-msg="${t(state, 'পরীক্ষার ছবি যুক্ত করা হয়েছে', 'Water test photo attached')}" type="button">
            ${icon('camera', 18)}
            <span>${t(state, 'টেস্ট কিট বা পুকুরের ছবি যুক্ত করুন', 'Attach Test Photo')}</span>
          </button>
        `)}

        <button class="pb-btn pb-btn-primary" data-action="save-water-test" type="button">
          ${icon('check', 18)}
          <span>${t(state, 'পরিমাপ সংরক্ষণ করুন', 'Save Water Test')}</span>
        </button>
      </div>

      ${renderChartCard(state, {
        titleBn: 'দ্রবীভূত অক্সিজেন (DO) প্রবণতা',
        titleEn: 'Dissolved Oxygen Trend',
        periodBn: 'সর্বশেষ ৪ সপ্তাহ (নমুনা)',
        unitBn: 'mg/L',
        legend: [{ label: 'DO (mg/L)', color: '#0B6657' }],
        bars: [
          { label: '২৫ নভে', v1: 5.9 },
          { label: '০২ ডিসে', v1: 5.7 },
          { label: '১০ ডিসে', v1: 5.8 },
          { label: '১৭ ডিসে', v1: w.do },
        ],
        tableRows: [
          { label: '২৫ নভে', c1: `${fNum(state, 5.9)} mg/L` },
          { label: '০২ ডিসে', c1: `${fNum(state, 5.7)} mg/L` },
          { label: '১০ ডিসে', c1: `${fNum(state, 5.8)} mg/L` },
          { label: '১৭ ডিসে', c1: `${fNum(state, w.do)} mg/L` },
        ],
        showTable: state.reportTableMode,
        insightBn: t(state, 'গত ৪ সপ্তাহে অক্সিজেন সাধারণত স্থিতিশীল রয়েছে। সূর্যোদয়ের আগে পুকুর পর্যবেক্ষণ করা ভালো।', 'DO has stayed steady over 4 weeks. Early morning monitoring remains recommended.'),
      })}
    </div>
  `;
}

export function renderS12(state) {
  return `
    ${renderTopBar(state, { titleBn: 'মাছের স্বাস্থ্য ও মৃত্যুহার', titleEn: 'Fish Health & Mortality', backScreen: 'S06B' })}
    <div class="screen-pad">
      ${renderContextLockBar(state)}

      <div class="pb-alert info">
        <div>${icon('shield', 19)}</div>
        <div class="pb-alert-body">
          ${t(state, 'সতর্কতা: অ্যাপটি স্বয়ংক্রিয়ভাবে কোনো অ্যান্টিবায়োটিক বা ওষুধের ডোজ নির্ধারণ করে না। লক্ষণ অনুযায়ী মৎস্য বিশেষজ্ঞের পরামর্শ নিন।', 'Responsible guidance: PukurBondhu never auto-prescribes antibiotics or chemicals. Consult a qualified fisheries officer.')}
        </div>
      </div>

      <div class="pb-card">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="pb-field">
            <label class="pb-label" for="mort-qty-input"><span>${t(state, 'মৃত মাছের সংখ্যা', 'Dead Fish Count')} <span class="pb-req">*</span></span></label>
            <input id="mort-qty-input" class="pb-input pb-input-numeric" style="font-size:20px;" type="number" value="4" />
          </div>
          <div class="pb-field">
            <label class="pb-label" for="mort-wt-input"><span>${t(state, 'আনুমানিক ওজন (কেজি)', 'Est. Weight (kg)')}</span></label>
            <input id="mort-wt-input" class="pb-input" type="number" step="0.1" value="1.6" />
          </div>
        </div>

        <div class="pb-field">
          <label class="pb-label"><span>${t(state, 'পর্যবেক্ষিত লক্ষণ ও আচরণ', 'Observed Symptoms & Behaviour')}</span></label>
          <input id="mort-symptoms-input" class="pb-input" value="পানির উপর ভেসে থাকা ও দুর্বল সাঁতার" />
        </div>

        ${renderProgressiveDisclosure(state, 's12-extra', `
          <div class="pb-field">
            <label class="pb-label"><span>${t(state, 'গৃহীত পদক্ষেপ / অপসারণ নোট', 'Actions Taken')}</span></label>
            <textarea id="mort-action-input" class="pb-textarea">মৃত মাছ নিরাপদে মাটি চাপা দেওয়া হয়েছে ও বিশেষজ্ঞের পরামর্শ চাওয়া হয়েছে।</textarea>
          </div>
          <div class="pb-field">
            <label class="pb-label"><span>${t(state, 'ব্যবহৃত উপকরণ রেকর্ড (ঐচ্ছিক — কেবল ঐতিহাসিক নথি)', 'Historic Treatment Record (User-Entered Only)')}</span></label>
            <input class="pb-input" placeholder="${t(state, 'কোনো উপকরণ দিলে নাম ও পরামর্শদাতার নাম লিখুন', 'Product & adviser reference')}" />
          </div>
          <button class="pb-btn pb-btn-secondary" style="border-style:dashed;margin-bottom:10px;" data-action="toast" data-msg="${t(state, 'ছবি লোকালি সংযুক্ত করা হয়েছে', 'Photo attached locally')}" type="button">
            ${icon('camera', 18)}
            <span>${t(state, 'মাছ বা পুকুরের ছবি যুক্ত করুন', 'Attach Observation Photo')}</span>
          </button>
          <label style="display:flex;align-items:center;gap:10px;font-size:13.5px;font-weight:600;color:var(--pb-forest-text);">
            <input type="checkbox" checked style="width:18px;height:18px;accent-color:var(--pb-deep-teal);" />
            <span>${t(state, 'মৎস্য কর্মকর্তা / বিশেষজ্ঞের পরামর্শ চাওয়া হয়েছে', 'Expert consultation requested / recorded')}</span>
          </label>
        `)}

        <button class="pb-btn pb-btn-primary" data-action="save-mortality" type="button">
          ${icon('check', 18)}
          <span>${t(state, 'মৃত্যুহার সংরক্ষণ করুন', 'Save Health Log')}</span>
        </button>
      </div>
    </div>
  `;
}

export function renderS13(state) {
  const pond = state.ponds.find((p) => p.id === state.selectedPondId) || state.ponds[0];
  const fcr = calcApparentFCR(450, 370);

  return `
    ${renderTopBar(state, { titleBn: 'মাছের বৃদ্ধি পরিমাপ', titleEn: 'Fish Growth Tracking', backScreen: 'S06B' })}
    <div class="screen-pad">
      ${renderContextLockBar(state)}

      <div class="pb-card is-soft">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:12px;color:var(--pb-text-secondary);">${t(state, 'আনুমানিক মোট বায়োমাস (হিসাবকৃত)', 'Estimated Total Biomass')}</div>
            <div style="font-size:24px;font-weight:700;color:var(--pb-forest-text);">~${fNum(state, pond.estimatedBiomassKg)} কেজি</div>
          </div>
          <span class="pb-badge positive">+১৮.৩% ${t(state, 'বৃদ্ধি', 'growth')}</span>
        </div>
        <div style="font-size:12px;color:var(--pb-text-secondary);margin-top:6px;">
          ${t(state, `সর্বশেষ গড় ওজন: ${fNum(state, pond.avgWeightG)} গ্রাম · সরল আনুমানিক FCR: ${fcr.labelBn}`, `Latest avg: ${pond.avgWeightG} g · FCR: ${fcr.labelEn}`)}
        </div>
      </div>

      <div class="pb-card">
        <div style="font-size:15px;font-weight:700;margin-bottom:10px;">${t(state, 'নতুন নমুনা ওজন যোগ করুন', 'Record Growth Sample')}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="pb-field">
            <label class="pb-label" for="growth-count-input"><span>${t(state, 'নমুনা মাছের সংখ্যা', 'Sample Count')} <span class="pb-req">*</span></span></label>
            <input id="growth-count-input" class="pb-input" type="number" value="30" />
          </div>
          <div class="pb-field">
            <label class="pb-label" for="growth-kg-input"><span>${t(state, 'মোট ওজন (কেজি)', 'Total Wt (kg)')} <span class="pb-req">*</span></span></label>
            <input id="growth-kg-input" class="pb-input" type="number" step="0.1" value="12.6" />
          </div>
        </div>

        ${renderProgressiveDisclosure(state, 's13-extra', `
          <div class="pb-field">
            <label class="pb-label"><span>${t(state, 'নমুনার তারিখ', 'Sample Date')}</span></label>
            <input class="pb-input" type="date" value="2026-12-17" />
          </div>
          <div class="pb-field" style="margin-bottom:0;">
            <label class="pb-label" for="growth-method-select"><span>${t(state, 'পরিমাপ পদ্ধতি', 'Sampling Method')}</span></label>
            <select id="growth-method-select" class="pb-select">
              <option selected>ঝাঁকি জাল নমুনা (Cast Net)</option>
              <option>বেড় জাল নমুনা (Seine Net)</option>
            </select>
          </div>
        `)}

        <button class="pb-btn pb-btn-primary" data-action="save-growth-sample" type="button">
          ${icon('check', 18)}
          <span>${t(state, 'নমুনা সংরক্ষণ করুন', 'Save Growth Sample')}</span>
        </button>
      </div>
    </div>
  `;
}

export function renderS14(state) {
  const persona = PERSONAS[state.persona];
  if (!persona.canSeeFinance) {
    return `${renderTopBar(state, { titleBn: 'খরচ ব্যবস্থাপনা', titleEn: 'Expense Management', backScreen: 'S04' })}<div class="screen-pad">${renderPermissionRestricted(state)}</div>`;
  }

  return `
    ${renderTopBar(state, { titleBn: 'খরচ ব্যবস্থাপনা', titleEn: 'Expense Management', backScreen: 'S04' })}
    <div class="screen-pad">
      ${renderContextLockBar(state)}

      <div class="pb-card">
        <div class="pb-field">
          <label class="pb-label" for="expense-cat-select"><span>${t(state, 'খরচের খাত', 'Expense Category')} <span class="pb-req">*</span></span></label>
          <select id="expense-cat-select" class="pb-select">
            <option selected>চুন ও পানি পরিচর্যা</option>
            <option>মাছের খাদ্য (ফিড)</option>
            <option>পোনা ক্রয়</option>
            <option>শ্রমিক মজুরি ও বিদ্যুৎ</option>
            <option>যন্ত্রপাতি মেরামত</option>
          </select>
        </div>

        <div class="pb-field">
          <label class="pb-label" for="expense-amount-input"><span>${t(state, 'টাকার পরিমাণ', 'Amount (BDT)')} <span class="pb-req">*</span></span></label>
          <div class="pb-input-wrap">
            <input id="expense-amount-input" class="pb-input pb-input-numeric" type="number" value="4500" />
            <span class="pb-input-unit">৳ BDT</span>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
          <div class="pb-field" style="margin-bottom:0;">
            <label class="pb-label" for="expense-status-select"><span>${t(state, 'পরিশোধের অবস্থা', 'Payment Status')}</span></label>
            <select id="expense-status-select" class="pb-select">
              <option value="paid" selected>নগদ পরিশোধিত</option>
              <option value="due">বাকি আছে (Due)</option>
            </select>
          </div>
          <div class="pb-field" style="margin-bottom:0;">
            <label class="pb-label"><span>${t(state, 'তারিখ', 'Date')}</span></label>
            <input class="pb-input" type="date" value="2026-12-17" />
          </div>
        </div>

        ${renderProgressiveDisclosure(state, 's14-extra', `
          <div class="pb-field">
            <label class="pb-label" for="expense-supplier-input"><span>${t(state, 'দোকান / সরবরাহকারী', 'Supplier')}</span></label>
            <input id="expense-supplier-input" class="pb-input" value="ত্রিশাল ফিশ কেয়ার" />
          </div>
          <div class="pb-field">
            <label class="pb-label"><span>${t(state, 'পরিশোধের তারিখ', 'Payment Date')}</span></label>
            <input class="pb-input" type="date" value="2026-12-17" />
          </div>
          <button class="pb-btn pb-btn-secondary" style="border-style:dashed;margin-bottom:10px;" data-action="toast" data-msg="${t(state, 'রশিদ সংযুক্ত করা হয়েছে', 'Receipt cached offline')}" type="button">
            ${icon('camera', 18)}
            <span>${t(state, 'ভাউচার / রশিদের ছবি দিন', 'Attach Receipt Photo')}</span>
          </button>
          <div class="pb-field" style="margin-bottom:0;">
            <label class="pb-label"><span>${t(state, 'নোট', 'Notes')}</span></label>
            <input class="pb-input" placeholder="${t(state, 'প্রয়োজনীয় বিবরণ লিখুন', 'Optional expense note')}" />
          </div>
        `)}

        <button class="pb-btn pb-btn-primary" data-action="save-expense" type="button">
          ${icon('check', 18)}
          <span>${t(state, 'খরচ সংরক্ষণ করুন', 'Save Expense')}</span>
        </button>
      </div>

      <div class="pb-section-header">
        <div class="pb-section-title">${t(state, 'খরচের খাতা (অডিট সুরক্ষিত)', 'Audit-Safe Expense Ledger')}</div>
        <span class="pb-badge neutral">${t(state, 'নীরবে মোছা যায় না', 'Immutable')}</span>
      </div>
      <div class="pb-card">
        ${state.expenses.map((ex) => `
          <div class="pb-list-item" style="${ex.voided ? 'opacity:0.55;' : ''}">
            <div>
              <div class="pb-list-title" style="${ex.voided ? 'text-decoration:line-through;' : ''}">${ex.categoryBn}</div>
              <div class="pb-list-sub">${ex.dateBn} · ${ex.pondBn} · ${ex.supplierBn}</div>
            </div>
            <div class="pb-list-right">
              <div style="font-weight:700;color:var(--pb-forest-text);">${fMoney(state, ex.amount)}</div>
              ${ex.voided ? `<span class="pb-badge danger">${t(state, 'বাতিলকৃত', 'Voided')}</span>` : `
                <button class="pb-link-btn" style="padding:2px 0;font-size:11.5px;" data-action="open-void-expense" data-id="${ex.id}" type="button">
                  ${t(state, 'সংশোধন / বাতিল', 'Correct / Void')}
                </button>
              `}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

export function renderS15(state) {
  const persona = PERSONAS[state.persona];
  if (!persona.canSeeFinance) {
    return `${renderTopBar(state, { titleBn: 'মাছ আহরণ ও বিক্রি', titleEn: 'Harvest & Sales', backScreen: 'S06B' })}<div class="screen-pad">${renderPermissionRestricted(state)}</div>`;
  }

  return `
    ${renderTopBar(state, { titleBn: 'মাছ আহরণ ও বিক্রি', titleEn: 'Harvest & Sales', backScreen: 'S06B' })}
    <div class="screen-pad">
      ${renderContextLockBar(state)}

      <div class="pb-segmented" style="grid-template-columns:1fr 1fr;">
        <button class="pb-seg-btn is-active" type="button">${t(state, 'আংশিক আহরণ', 'Partial Harvest')}</button>
        <button class="pb-seg-btn" type="button">${t(state, 'চূড়ান্ত আহরণ', 'Final Harvest')}</button>
      </div>

      <div class="pb-card">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="pb-field">
            <label class="pb-label" for="harvest-kg-input"><span>${t(state, 'ওজন (কেজি)', 'Weight (kg)')} <span class="pb-req">*</span></span></label>
            <input id="harvest-kg-input" class="pb-input" type="number" value="980" />
          </div>
          <div class="pb-field">
            <label class="pb-label" for="harvest-price-input"><span>${t(state, 'দর (প্রতি কেজি)', 'Price / kg')} <span class="pb-req">*</span></span></label>
            <input id="harvest-price-input" class="pb-input" type="number" value="195" />
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="pb-field">
            <label class="pb-label" for="harvest-qty-input"><span>${t(state, 'মাছের সংখ্যা', 'Fish Qty')}</span></label>
            <input id="harvest-qty-input" class="pb-input" type="number" value="820" />
          </div>
          <div class="pb-field">
            <label class="pb-label" for="harvest-ded-input"><span>${t(state, 'আড়ৎ ছাড় / কমিশন', 'Deductions')}</span></label>
            <input id="harvest-ded-input" class="pb-input" type="number" value="6100" />
          </div>
        </div>

        <div class="pb-field">
          <label class="pb-label" for="harvest-buyer-input"><span>${t(state, 'ক্রেতা / আড়ৎ', 'Buyer / Arat')} <span class="pb-req">*</span></span></label>
          <input id="harvest-buyer-input" class="pb-input" value="হাজী ফিশ আড়ৎ, ময়মনসিংহ" />
        </div>

        ${renderProgressiveDisclosure(state, 's15-extra', `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="pb-field">
              <label class="pb-label"><span>${t(state, 'আহরণের তারিখ', 'Harvest Date')}</span></label>
              <input class="pb-input" type="date" value="2026-12-17" />
            </div>
            <div class="pb-field">
              <label class="pb-label"><span>${t(state, 'ক্রেতার মোবাইল', 'Buyer Phone')}</span></label>
              <input class="pb-input" value="01711-889900" />
            </div>
          </div>
        `)}

        <div style="display:flex;gap:8px;">
          <button class="pb-btn pb-btn-primary" style="flex:2;" data-action="save-harvest-sale" type="button">
            ${t(state, 'বিক্রি সংরক্ষণ করুন', 'Save Harvest Sale')}
          </button>
          <button class="pb-btn pb-btn-soft" style="flex:1;" data-nav="S16" type="button">
            ${t(state, 'পেমেন্ট নিন', 'Payment')}
          </button>
        </div>
      </div>
    </div>
  `;
}

export function renderS16(state) {
  const persona = PERSONAS[state.persona];
  if (!persona.canSeeFinance) {
    return `${renderTopBar(state, { titleBn: 'পেমেন্ট ও বকেয়া', titleEn: 'Payments & Dues', backScreen: 'S04' })}<div class="screen-pad">${renderPermissionRestricted(state)}</div>`;
  }

  const sale = state.sales[0];
  return `
    ${renderTopBar(state, { titleBn: 'পেমেন্ট ও বকেয়া হিসাব', titleEn: 'Payment & Receivables', backScreen: 'S17' })}
    <div class="screen-pad">
      <div class="pb-card is-highlight" style="border-radius:20px;">
        <div style="font-size:12px;opacity:0.85;">${sale.buyerBn} · #SALE-001</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px;">
          <div>
            <div style="font-size:11px;opacity:0.8;">${t(state, 'মোট বিক্রি', 'Total Sale')}</div>
            <div style="font-size:16px;font-weight:700;">${fMoney(state, sale.netTotal)}</div>
          </div>
          <div>
            <div style="font-size:11px;opacity:0.8;">${t(state, 'নগদ আদায়', 'Received')}</div>
            <div style="font-size:16px;font-weight:700;">${fMoney(state, sale.received)}</div>
          </div>
          <div>
            <div style="font-size:11px;opacity:0.8;color:#FBF4E6;">${t(state, 'বকেয়া পাওনা', 'Remaining Due')}</div>
            <div style="font-size:17px;font-weight:700;color:#FBF4E6;">${fMoney(state, sale.due)}</div>
          </div>
        </div>
      </div>

      <div class="pb-card">
        <div style="font-size:15px;font-weight:700;margin-bottom:10px;">${t(state, 'আংশিক পেমেন্ট গ্রহণ করুন', 'Record Partial Payment')}</div>
        <div class="pb-field">
          <label class="pb-label" for="payment-receive-input"><span>${t(state, 'জমা টাকা', 'Payment Received')} <span class="pb-req">*</span></span></label>
          <div class="pb-input-wrap">
            <input id="payment-receive-input" class="pb-input pb-input-numeric" type="number" value="20000" />
            <span class="pb-input-unit">৳</span>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="pb-field">
            <label class="pb-label" for="payment-method-select"><span>${t(state, 'পেমেন্ট মাধ্যম', 'Method')}</span></label>
            <select id="payment-method-select" class="pb-select">
              <option selected>নগদ (Cash)</option>
              <option>ব্যাংক ট্রান্সফার</option>
              <option>বিকাশ / নগদ</option>
            </select>
          </div>
          <div class="pb-field">
            <label class="pb-label" for="payment-ref-input"><span>${t(state, 'রশিদ / রেফারেন্স', 'Reference')}</span></label>
            <input id="payment-ref-input" class="pb-input" value="রশিদ #৪১২" />
          </div>
        </div>
        <button class="pb-btn pb-btn-primary" data-action="receive-payment" type="button">
          ${icon('check', 18)}
          <span>${t(state, 'পেমেন্ট জমা লিখুন', 'Record Payment')}</span>
        </button>
      </div>

      <div class="pb-section-header">
        <div class="pb-section-title">${t(state, 'আদায়কৃত কিস্তির ইতিহাস', 'Payment History')}</div>
      </div>
      <div class="pb-card">
        ${sale.payments.map((p) => `
          <div class="pb-list-item">
            <div>
              <div class="pb-list-title">${p.dateBn}</div>
              <div class="pb-list-sub">${p.noteBn}</div>
            </div>
            <div style="font-weight:700;color:var(--pb-deep-teal);">+${fMoney(state, p.amount)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

export function renderS17(state) {
  const persona = PERSONAS[state.persona];
  if (!persona.canSeeFinance) {
    return `${renderTopBar(state, { titleBn: 'রিপোর্ট ও বিশ্লেষণ', titleEn: 'Reports & Analytics' })}<div class="screen-pad">${renderPermissionRestricted(state)}</div>`;
  }

  const fin = calcFinancialSummary({ sales: state.sales, expenses: state.expenses, feedLogs: state.feedLogs });
  const totalExpensesShown = state.expenses.filter((e) => !e.voided).reduce((s, x) => s + x.amount, 0);
  const estProfitShown = fin.totalRevenue - totalExpensesShown;

  return `
    ${renderTopBar(state, {
      titleBn: 'রিপোর্ট ও বিশ্লেষণ',
      titleEn: 'Reports & Analytics',
      rightAction: `<button class="pb-btn pb-btn-soft pb-btn-sm" data-action="toast" data-msg="${t(state, 'CSV/PDF রিপোর্ট তৈরি হয়েছে (আনুমানিক নমুনা ট্যাগসহ)', 'Exported CSV/PDF summary with estimate tag')}" type="button">${icon('exportDoc', 15)} <span>${t(state, 'এক্সপোর্ট', 'Export')}</span></button>`,
    })}
    <div class="screen-pad">
      <div class="chip-row">
        ${[
          { id: 'today', bn: 'আজ' },
          { id: '7d', bn: '৭ দিন' },
          { id: 'monthly', bn: 'মাসিক' },
          { id: 'cycle', bn: 'জুলাই–ডিসে চক্র' },
          { id: 'custom', bn: 'কাস্টম তারিখ' },
        ].map((p) => `
          <button class="pb-chip ${state.reportPeriod === p.id ? 'is-selected' : ''}" data-action="set-report-period" data-period="${p.id}" type="button">${p.bn}</button>
        `).join('')}
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <span style="font-size:12px;color:var(--pb-text-secondary);">${t(state, 'আওতা: রহমান ফিশ ফার্ম · সকল পুকুর', 'Scope: Rahman Fish Farm · All Ponds')}</span>
        ${renderDemoSampleBadge(state)}
      </div>

      <div class="metric-grid-2">
        <div class="metric-card">
          <div class="metric-label">${t(state, 'মোট বিক্রি (আয়)', 'Booked Revenue')}</div>
          <div class="metric-value">${fMoney(state, fin.totalRevenue)}</div>
          <div class="metric-sub">${t(state, `নগদ আদায়: ${fMoney(state, fin.cashReceived)}`, `Cash: ${fMoney(state, fin.cashReceived)}`)}</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">${t(state, 'মোট খরচ', 'Total Expenses')}</div>
          <div class="metric-value">${fMoney(state, totalExpensesShown)}</div>
          <div class="metric-sub">${t(state, 'ফিড, পোনা ও অন্যান্য', 'Feed, seed & ops')}</div>
        </div>
        <div class="metric-card" style="background:var(--pb-pale-green);border-color:var(--pb-pos-border);">
          <div class="metric-label">${t(state, 'আনুমানিক পরিচালন মুনাফা', 'Est. Operating Profit')}</div>
          <div class="metric-value" style="color:var(--pb-deep-teal);">${fMoney(state, estProfitShown)}</div>
          <div class="metric-sub">${t(state, 'পরিচালন হিসাব (সংবিধিবদ্ধ নয়)', 'Operational estimate')}</div>
        </div>
        <div class="metric-card" data-nav="S16" style="cursor:pointer;">
          <div class="metric-label">${t(state, 'ক্রেতাদের কাছে বকেয়া', 'Receivables Due')}</div>
          <div class="metric-value" style="color:var(--pb-warn);">${fMoney(state, fin.totalReceivable)}</div>
          <div class="metric-sub">${t(state, 'আদায় করতে ট্যাপ করুন', 'Tap to collect')}</div>
        </div>
      </div>

      ${renderChartCard(state, {
        titleBn: 'আয় বনাম খরচ (মাসিক তুলনা)',
        titleEn: 'Revenue vs Expenses',
        periodBn: 'সেপ্টেম্বর–ডিসেম্বর ২০২৬ (নমুনা)',
        unitBn: 'হাজার টাকা (৳K)',
        legend: [
          { label: t(state, 'বিক্রি (আয়)', 'Revenue'), color: '#0B6657' },
          { label: t(state, 'খরচ', 'Expenses'), color: '#D99C2B' },
        ],
        bars: [
          { label: 'সেপ্টে', v1: 0, v2: 38 },
          { label: 'অক্টো', v1: 25, v2: 32 },
          { label: 'নভে', v1: 55, v2: 41 },
          { label: 'ডিসে', v1: 185, v2: 135 },
        ],
        tableRows: [
          { label: 'সেপ্টে ২০২৬', c1: '৳০', c2: '৳৩৮,০০০' },
          { label: 'অক্টো ২০২৬', c1: '৳২৫,০০০', c2: '৳৩২,০০০' },
          { label: 'নভে ২০২৬', c1: '৳৫৫,০০০', c2: '৳৪১,০০০' },
          { label: 'ডিসে ২০২৬', c1: '৳১,৮৫,০০০', c2: '৳১,৩৫,০০০' },
        ],
        showTable: state.reportTableMode,
        insightBn: t(state, 'আংশিক মাছ আহরণের ফলে ডিসেম্বরে বিক্রি খরচকে ছাড়িয়ে গেছে (+৳৫০,০০০ আনুমানিক)।', 'Partial harvest in December pushed cumulative revenue ahead of expenses (+৳50,000 est.).'),
      })}

      <div class="pb-alert info">
        <div>${icon('shield', 18)}</div>
        <div class="pb-alert-body">
          ${t(state, 'হিসাবের নীতি (সংস্করণ ১.০): ফিড ক্রয় ও ব্যবহৃত ফিড দুইবার গণনা করা হয়নি; পরিচালন মুনাফা একটি আনুমানিক হিসাব, কোনো বিধিবদ্ধ অডিট স্টেটমেন্ট নয়।', 'Formula v1.0: Feed purchase & usage are never double-counted; figures are operational estimates.')}
        </div>
      </div>
    </div>
  `;
}
