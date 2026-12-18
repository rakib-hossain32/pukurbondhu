/**
 * Batch 1 Screens: S01 — S08
 * Foundation, Onboarding, Auth, Farm Dashboard, Farm CRUD, Pond List & Detail, Cycle Setup, Stocking
 */

import { icon, brandLogoSvg, stateArtworkSvg } from './icons.js';
import { PERSONAS, formatBDT } from './data.js';
import {
  t,
  fNum,
  fMoney,
  renderTopBar,
  renderContextLockBar,
  renderSyncPill,
  renderProgressiveDisclosure,
  renderDemoSampleBadge,
} from './components.js';
import {
  renderOwnerHome,
  renderManagerHome,
  renderWorkerHome,
  renderAccountantHome,
} from './dashboard-roles.js';
import {
  convertArea,
  calcApparentFCR,
  calcInitialBiomassKg,
  getFarmScopedPonds,
  getPondFilterCounts,
  getVisiblePonds,
} from './domain.js';

export function renderS01(state) {
  return `
    <div class="splash-screen">
      <div style="width:100%;">
        <div class="splash-mark-wrap">
          ${brandLogoSvg(48, 'white')}
        </div>
        <div style="font-size:30px;font-weight:700;letter-spacing:-0.01em;line-height:1.25;">পুকুরবন্ধু</div>
        <div class="num" style="font-size:14px;font-weight:600;opacity:0.86;letter-spacing:0.06em;margin-top:2px;">PUKURBONDHU</div>
        <p style="font-size:15px;line-height:1.55;opacity:0.92;max-width:260px;margin:18px auto 0;">
          ${t(state, 'আপনার পুকুর, আপনার হিসাব, আপনার লাভ।', 'Your ponds. Your operations. Your numbers. All in one place.')}
        </p>
      </div>

      <div style="width:100%;max-width:280px;">
        <div style="height:4px;background:rgba(255,255,255,0.18);border-radius:999px;overflow:hidden;margin-bottom:20px;">
          <div style="width:68%;height:100%;background:#D99C2B;border-radius:999px;"></div>
        </div>
        <button class="pb-btn" style="background:#FFFFFF;color:#0B6657;" data-nav="S02" type="button">
          ${t(state, 'শুরু করুন', 'Enter App')}
          ${icon('chevronRight', 18)}
        </button>
        <div style="font-size:11.5px;opacity:0.75;margin-top:12px;">
          ${t(state, 'অফলাইন-প্রস্তুত মৎস্য খামার ব্যবস্থাপনা', 'Offline-first Aquaculture Management · Bangladesh')}
        </div>
      </div>
    </div>
  `;
}

export function renderS02(state) {
  const slides = [
    {
      badge: '০১ / ০৪',
      art: 'pond',
      titleBn: 'একাধিক খামার ও পুকুর এক জায়গায়',
      titleEn: 'Manage Multiple Farms & Ponds',
      bodyBn: 'ময়মনসিংহ থেকে খুলনা—আপনার সব খামার, পুকুর, প্রজাতি ও চাষ চক্রের বর্তমান অবস্থা সহজে দেখুন।',
      bodyEn: 'Track all farms, pond areas, fish species, and active culture cycles from one calm workspace.',
    },
    {
      badge: '০২ / ০৪',
      art: 'pond',
      titleBn: 'দৈনিক খাদ্য, পানি ও বৃদ্ধির নজরদারি',
      titleEn: 'Daily Feed, Water & Growth Tracking',
      bodyBn: 'মাত্র কয়েক ট্যাপে পুকুরের খাবার, অক্সিজেন, pH ও মাছের নমুনা ওজন রেকর্ড করুন।',
      bodyEn: 'Record daily feed in seconds, monitor water quality history, and estimate fish biomass safely.',
    },
    {
      badge: '০৩ / ০৪',
      art: 'ledger',
      titleBn: 'সহজ খরচ, বিক্রি ও বকেয়া হিসাব',
      titleEn: 'Clear Expenses, Sales & Receivables',
      bodyBn: 'জটিল হিসাববিজ্ঞান ছাড়াই জানুন মোট খরচ, আড়ৎ বিক্রি, বকেয়া আদায় এবং আনুমানিক লাভ।',
      bodyEn: 'Understand expenses, harvest sales, buyer dues, and estimated profit without accounting jargon.',
    },
    {
      badge: '০৪ / ০৪',
      art: 'offline',
      titleBn: 'ইন্টারনেট ছাড়াই নির্ভয়ে কাজ করুন',
      titleEn: 'Built Offline-First for Rural Farms',
      bodyBn: 'পুকুর পাড়ে নেটওয়ার্ক না থাকলেও সব তথ্য ফোনে সংরক্ষিত থাকবে; নেট পেলেই সিঙ্ক হবে।',
      bodyEn: 'Works reliably at the pond bank without internet. Syncs safely once connectivity returns.',
    },
  ];
  const idx = Math.min(state.onboardingStep || 0, slides.length - 1);
  const s = slides[idx];

  return `
    <div class="screen-pad" style="min-height:100%;display:flex;flex-direction:column;justify-content:space-between;padding-top:16px;">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:24px;">
          <div style="display:inline-flex;background:var(--pb-surface-subtle);padding:3px;border-radius:10px;gap:3px;">
            <button class="pb-seg-btn ${state.lang === 'bn' ? 'is-active' : ''}" style="min-height:34px;padding:0 12px;font-size:12px;" data-action="set-lang" data-lang="bn" type="button">বাংলা</button>
            <button class="pb-seg-btn ${state.lang === 'en' ? 'is-active' : ''}" style="min-height:34px;padding:0 12px;font-size:12px;" data-action="set-lang" data-lang="en" type="button">English</button>
          </div>
          <button class="pb-link-btn" data-nav="S03" type="button">${t(state, 'এড়িয়ে যান', 'Skip')}</button>
        </div>

        <div class="pb-card is-soft" style="padding:28px 20px;text-align:center;border-radius:24px;margin-bottom:22px;">
          <div style="margin:0 auto 14px;display:flex;justify-content:center;">
            ${stateArtworkSvg(s.art, 88)}
          </div>
          <span class="pb-badge positive" style="margin-bottom:12px;">${s.badge}</span>
          <h2 style="font-size:22px;font-weight:700;color:var(--pb-forest-text);line-height:1.38;margin:6px 0 10px;">
            ${t(state, s.titleBn, s.titleEn)}
          </h2>
          <p style="font-size:15px;line-height:1.6;color:var(--pb-text-secondary);margin:0;">
            ${t(state, s.bodyBn, s.bodyEn)}
          </p>
        </div>

        <div style="display:flex;justify-content:center;gap:8px;margin-bottom:16px;">
          ${slides.map((_, i) => `
            <button
              data-action="set-onboarding-step"
              data-step="${i}"
              type="button"
              aria-label="Slide ${i + 1}"
              style="width:${i === idx ? 26 : 8}px;height:8px;border-radius:999px;border:none;cursor:pointer;background:${i === idx ? 'var(--pb-deep-teal)' : 'var(--pb-border-strong)'};transition:width 150ms ease;"
            ></button>
          `).join('')}
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:10px;">
        ${idx < slides.length - 1 ? `
          <button class="pb-btn pb-btn-primary" data-action="next-onboarding" type="button">
            ${t(state, 'পরবর্তী', 'Continue')}
            ${icon('chevronRight', 18)}
          </button>
        ` : `
          <button class="pb-btn pb-btn-primary" data-nav="S03" type="button">
            ${t(state, 'শুরু করুন', 'Get Started')}
            ${icon('chevronRight', 18)}
          </button>
        `}
        <button class="pb-btn pb-btn-secondary" data-action="enter-local-mode" type="button">
          ${t(state, 'অ্যাকাউন্ট ছাড়াই লোকাল মোডে ব্যবহার করুন', 'Continue in Local Mode')}
        </button>
      </div>
    </div>
  `;
}

export function renderS03(state) {
  return `
    ${renderTopBar(state, { titleBn: 'অ্যাকাউন্ট ও লোকাল মোড', titleEn: 'Sign In or Local Mode', backScreen: 'S02', showSync: false })}
    <div class="screen-pad">
      <div style="margin-bottom:18px;">
        <div style="font-size:21px;font-weight:700;color:var(--pb-forest-text);line-height:1.35;">
          ${t(state, 'মোবাইল নম্বর দিয়ে যুক্ত হোন', 'Sign in with Mobile Number')}
        </div>
        <div style="font-size:14px;color:var(--pb-text-secondary);margin-top:4px;line-height:1.5;">
          ${t(state, 'ক্লাউড ব্যাকআপ ও কর্মী ব্যবস্থাপনার জন্য ওটিপি যাচাই করুন—অথবা সরাসরি লোকাল মোডে শুরু করুন।', 'Verify OTP for cloud sync & team access, or start immediately offline in Local Mode.')}
        </div>
      </div>

      <div class="pb-card">
        <div class="pb-field">
          <label class="pb-label" for="auth-phone-input">
            <span>${t(state, 'মোবাইল নম্বর', 'Mobile Number')} <span class="pb-req">*</span></span>
            <span class="num" style="font-size:12px;color:var(--pb-text-secondary);">+880</span>
          </label>
          <input
            id="auth-phone-input"
            class="pb-input num ${state.authError ? 'is-error' : ''}"
            type="tel"
            value="${state.authPhone}"
            placeholder="017XX-XXXXXX"
          />
          ${state.authError ? `
            <div class="pb-error-msg">
              ${t(state, 'সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 01712345678)।', 'Please enter a valid 11-digit BD mobile number.')}
            </div>
          ` : `
            <div class="pb-help">${t(state, 'একটি ৬ সংখ্যার যাচাইকরণ কোড (OTP) পাঠানো হবে।', 'We will send a 6-digit verification code.')}</div>
          `}
        </div>

        ${!state.authOtpSent ? `
          <button class="pb-btn pb-btn-primary" data-action="send-otp" type="button">
            ${t(state, 'ওটিপি কোড পাঠান', 'Send OTP')}
          </button>
        ` : `
          <div class="pb-field" style="margin-top:14px;">
            <label class="pb-label">
              <span>${t(state, '৬ সংখ্যার ওটিপি কোড', '6-Digit OTP Code')}</span>
              <button class="pb-link-btn" style="padding:0;" data-action="resend-otp" type="button">${t(state, 'পুনরায় পাঠান (০:৪৫)', 'Resend (0:45)')}</button>
            </label>
            <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px;">
              ${['4','8','2','9','1','5'].map((d) => `
                <input class="pb-input num" style="text-align:center;padding:8px 0;font-weight:700;" value="${d}" maxlength="1" aria-label="OTP digit"/>
              `).join('')}
            </div>
          </div>
          <button class="pb-btn pb-btn-primary" data-nav="S04" type="button">
            ${t(state, 'যাচাই করে প্রবেশ করুন', 'Verify & Continue')}
          </button>
        `}

        <div style="margin-top:10px;display:flex;justify-content:flex-end;">
          <button class="pb-link-btn" style="font-size:12px;" data-action="toggle-auth-error" type="button">
            ${state.authError ? t(state, 'ভুল অবস্থা লুকান', 'Clear Error State') : t(state, 'ত্রুটি অবস্থা দেখুন', 'Preview Validation Error')}
          </button>
        </div>
      </div>

      <div class="pb-card is-soft">
        <div style="display:flex;gap:10px;align-items:flex-start;margin-bottom:12px;">
          <div style="color:var(--pb-deep-teal);margin-top:2px;">${icon('shield', 20)}</div>
          <div>
            <div style="font-size:14px;font-weight:700;color:var(--pb-forest-text);">
              ${t(state, 'অ্যাকাউন্ট ছাড়াই ব্যবহারযোগ্য', 'No Account Required to Start')}
            </div>
            <div style="font-size:12.5px;color:var(--pb-text-secondary);line-height:1.45;margin-top:2px;">
              ${t(state, 'লোকাল মোডে আপনার সব হিসাব ও পুকুরের তথ্য ফোনেই সুরক্ষিত থাকবে। পরে যেকোনো সময় ক্লাউডে যুক্ত হতে পারবেন।', 'All pond & financial data stays safely on your phone. Link a phone number anytime later.')}
            </div>
          </div>
        </div>
        <button class="pb-btn pb-btn-secondary" data-action="enter-local-mode" type="button">
          ${t(state, 'লোকাল মোডে চালু করুন', 'Continue in Local Mode')}
        </button>
      </div>
    </div>
  `;
}

export function renderS04(state) {
  const farm = state.farms.find((f) => f.id === state.selectedFarmId) || state.farms[0];
  const farmPonds = state.ponds.filter((p) => p.farmId === farm.id);

  switch (state.persona) {
    case 'manager':
      return renderManagerHome(state, farm, farmPonds);
    case 'worker':
      return renderWorkerHome(state, farm);
    case 'accountant':
      return renderAccountantHome(state, farm);
    case 'owner':
    default:
      return renderOwnerHome(state, farm, farmPonds);
  }
}

export function renderS05(state) {
  const isEdit = Boolean(state.farmEditId);
  const existing = isEdit ? state.farms.find((f) => f.id === state.farmEditId) : null;
  const farm = existing || {
    nameBn: '',
    districtBn: 'ময়মনসিংহ',
    upazilaBn: '',
    farmTypeBn: 'বাণিজ্যিক মিশ্র ও পাঙ্গাস খামার',
    status: 'ACTIVE',
    addressBn: '',
    coordinates: '',
    createdAtBn: '১৭ ডিসেম্বর ২০২৬',
  };

  return `
    ${renderTopBar(state, { titleBn: isEdit ? 'খামার সম্পাদনা' : 'নতুন খামার তৈরি', titleEn: isEdit ? 'Edit Farm' : 'Create Farm', backScreen: 'S04' })}
    <div class="screen-pad">
      <div class="pb-card">
        <div class="pb-field">
          <label class="pb-label" for="farm-name-input"><span>${t(state, 'খামারের নাম', 'Farm Name')} <span class="pb-req">*</span></span></label>
          <input id="farm-name-input" class="pb-input" value="${farm.nameBn}" placeholder="${t(state, 'যেমন: পদ্মা মৎস্য প্রকল্প', 'e.g., Padma Fisheries')}" />
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="pb-field">
            <label class="pb-label" for="farm-district-input"><span>${t(state, 'জেলা', 'District')} <span class="pb-req">*</span></span></label>
            <select id="farm-district-input" class="pb-select">
              ${['ময়মনসিংহ', 'কুমিল্লা', 'যশোর', 'বগুড়া', 'খুলনা', 'রাজশাহী', 'চাঁদপুর'].map((d) => `<option ${farm.districtBn === d ? 'selected' : ''}>${d}</option>`).join('')}
            </select>
          </div>
          <div class="pb-field">
            <label class="pb-label" for="farm-upazila-input"><span>${t(state, 'উপজেলা', 'Upazila')} <span class="pb-req">*</span></span></label>
            <input id="farm-upazila-input" class="pb-input" value="${farm.upazilaBn}" placeholder="${t(state, 'যেমন: ত্রিশাল', 'e.g., Trishal')}" />
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="pb-field">
            <label class="pb-label" for="farm-type-input"><span>${t(state, 'খামারের ধরন', 'Farm Type')}</span></label>
            <select id="farm-type-input" class="pb-select">
              ${['বাণিজ্যিক মিশ্র ও পাঙ্গাস খামার', 'হ্যাচারি ও নার্সারি প্রজেক্ট', 'তেলাপিয়া একক চাষ'].map((tp) => `<option ${farm.farmTypeBn === tp ? 'selected' : ''}>${tp}</option>`).join('')}
            </select>
          </div>
          <div class="pb-field">
            <label class="pb-label" for="farm-status-input"><span>${t(state, 'অবস্থা', 'Status')}</span></label>
            <select id="farm-status-input" class="pb-select">
              <option value="ACTIVE" ${farm.status === 'ACTIVE' ? 'selected' : ''}>${t(state, 'সক্রিয় (Active)', 'Active')}</option>
              <option value="ARCHIVED" ${farm.status === 'ARCHIVED' ? 'selected' : ''}>${t(state, 'সংরক্ষিত (Archived)', 'Archived')}</option>
            </select>
          </div>
        </div>

        <div class="pb-field">
          <label class="pb-label"><span>${t(state, 'খামারের ছবি (ঐচ্ছিক)', 'Farm Photo (Optional)')}</span></label>
          <button class="pb-btn pb-btn-secondary" style="justify-content:flex-start;border-style:dashed;" data-action="toast" data-msg="${t(state, 'ক্যামেরা বা গ্যালারি থেকে ছবি নির্বাচন প্রস্তুত', 'Photo picker ready (offline cache supported)')}" type="button">
            ${icon('camera', 18)}
            <span>${t(state, 'খামার বা গেটের ছবি যোগ করুন', 'Attach Farm Photo')}</span>
          </button>
        </div>

        ${renderProgressiveDisclosure(state, 's05-extra', `
          <div class="pb-field">
            <label class="pb-label" for="farm-address-input"><span>${t(state, 'ঠিকানা', 'Address')}</span></label>
            <input id="farm-address-input" class="pb-input" placeholder="${t(state, 'গ্রাম / রোড / বাজারের নাম', 'Village / Landmark')}" value="${farm.addressBn || ''}" />
          </div>
          <div class="pb-field">
            <label class="pb-label" for="farm-coords-input"><span>${t(state, 'জিপিএস অবস্থান (ঐচ্ছিক)', 'GPS Coordinates (Optional)')}</span></label>
            <input id="farm-coords-input" class="pb-input" placeholder="24.5812, 90.3941" value="${farm.coordinates || ''}" />
          </div>
          <div style="font-size:12px;color:var(--pb-text-secondary);">
            ${t(state, 'তৈরির তারিখ:', 'Created:')} ${farm.createdAtBn} · ${t(state, 'মালিক:', 'Owner:')} ${farm.ownerNameBn || 'আতিকুর রহমান'}
          </div>
        `)}

        <button class="pb-btn pb-btn-primary" data-action="save-farm" type="button">
          ${icon('check', 18)}
          <span>${t(state, 'খামার সংরক্ষণ করুন', 'Save Farm')}</span>
        </button>
      </div>
    </div>
  `;
}

export function renderS06A(state) {
  const farm = state.farms.find((f) => f.id === state.selectedFarmId) || state.farms[0];
  const allFarmPonds = getFarmScopedPonds(state);
  const counts = getPondFilterCounts(state);
  const visiblePonds = getVisiblePonds(state);
  const activeFilter = state.pondFilter || 'all';
  const query = state.pondSearchQuery || '';
  const canCreatePond = state.persona === 'owner' || state.persona === 'manager';

  const filters = [
    { id: 'all', bn: `সকল (${fNum(state, counts.all)})`, en: `All (${counts.all})` },
    { id: 'active', bn: `সক্রিয় চাষ (${fNum(state, counts.active)})`, en: `Active (${counts.active})` },
    { id: 'alert', bn: `সতর্কতা (${fNum(state, counts.alert)})`, en: `Alert (${counts.alert})` },
    { id: 'idle', bn: `প্রস্তুতি (${fNum(state, counts.idle)})`, en: `Idle (${counts.idle})` },
  ];

  return `
    ${renderTopBar(state, {
      titleBn: 'পুকুর তালিকা',
      titleEn: 'Pond List',
      subBn: `${farm.nameBn} · ${fNum(state, allFarmPonds.length)}টি পুকুর`,
      subEn: `${farm.nameEn} · ${allFarmPonds.length} ponds`,
      rightAction: canCreatePond
        ? `<button class="pb-btn pb-btn-soft pb-btn-sm" data-action="open-create-pond" type="button">+ ${t(state, 'নতুন পুকুর', 'Add Pond')}</button>`
        : '',
    })}
    <div class="screen-pad">
      <div class="pb-input-wrap" style="margin-bottom:12px;">
        <input
          id="pond-search-input"
          class="pb-input"
          style="padding-left:40px;padding-right:42px;min-height:46px;"
          value="${query}"
          placeholder="${t(state, 'পুকুর বা মাছের প্রজাতি খুঁজুন...', 'Search pond or fish species...')}"
          aria-label="${t(state, 'পুকুর খুঁজুন', 'Search ponds')}"
        />
        <span style="position:absolute;left:13px;top:50%;transform:translateY(-50%);color:var(--pb-text-secondary);pointer-events:none;">${icon('search', 18)}</span>
        ${query ? `
          <button class="pb-link-btn" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);padding:4px 8px;font-size:12px;" data-action="clear-pond-search" type="button">${t(state, 'মুছুন', 'Clear')}</button>
        ` : ''}
      </div>

      <div class="chip-row" role="tablist" aria-label="${t(state, 'পুকুর ফিল্টার', 'Pond Filters')}">
        ${filters.map((f) => `
          <button
            class="pb-chip ${activeFilter === f.id ? 'is-selected' : ''}"
            data-action="set-pond-filter"
            data-filter="${f.id}"
            role="tab"
            aria-selected="${activeFilter === f.id}"
            type="button"
          >${t(state, f.bn, f.en)}</button>
        `).join('')}
      </div>

      ${visiblePonds.length === 0 ? `
        <div class="state-box">
          <div style="margin:0 auto 10px;display:flex;justify-content:center;">${stateArtworkSvg('pond', 78)}</div>
          <div style="font-size:17px;font-weight:700;color:var(--pb-forest-text);margin-bottom:6px;">
            ${allFarmPonds.length === 0
              ? t(state, 'এই খামারে এখনো কোনো পুকুর নেই', 'No ponds added to this farm yet')
              : t(state, 'ফিল্টার অনুযায়ী কোনো পুকুর পাওয়া যায়নি', 'No ponds match this filter or search')}
          </div>
          <div style="font-size:13.5px;color:var(--pb-text-secondary);line-height:1.5;margin-bottom:16px;">
            ${allFarmPonds.length === 0
              ? t(state, `${farm.nameBn}-এ পুকুরের আয়তন ও গভীরতাসহ প্রথম পুকুর যোগ করুন।`, 'Add your first pond with area and depth to begin.')
              : t(state, 'সার্চ লেখা মুছুন অথবা "সকল" ফিল্টার বেছে নিন।', 'Clear search text or switch back to All ponds.')}
          </div>
          ${allFarmPonds.length === 0 && canCreatePond ? `
            <button class="pb-btn pb-btn-primary" data-action="open-create-pond" type="button">+ ${t(state, 'প্রথম পুকুর যোগ করুন', 'Add First Pond')}</button>
          ` : `
            <button class="pb-btn pb-btn-soft" data-action="reset-pond-filters" type="button">${t(state, 'সব পুকুর দেখুন', 'Show All Ponds')}</button>
          `}
        </div>
      ` : visiblePonds.map((p) => {
        const bighaVal = convertArea(p.areaDecimal, 'decimal', 'bigha', state.bighaDecimal || 33);
        const isWarn = p.latestWater?.status === 'warning' || p.latestWater?.do < 4.5;
        return `
          <div class="pb-card is-clickable" data-action="select-pond" data-pond="${p.id}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
              <div>
                <div style="font-size:16px;font-weight:700;color:var(--pb-forest-text);">${t(state, p.nameBn, p.nameEn)}</div>
                <div style="font-size:13px;color:var(--pb-text-secondary);margin-top:2px;">
                  ${fNum(state, p.areaDecimal)} ${t(state, 'শতাংশ', 'dec')} (${fNum(state, bighaVal)} ${t(state, 'বিঘা', 'bigha')}) · ${t(state, p.speciesBn, p.speciesEn)}
                </div>
              </div>
              <span class="pb-badge ${isWarn ? 'warning' : p.statusTone}">
                ${isWarn ? t(state, 'পানি পর্যালোচনা', 'Water Review') : t(state, p.statusBn, p.statusEn)}
              </span>
            </div>

            <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--pb-border);display:flex;justify-content:space-between;align-items:center;font-size:12.5px;color:var(--pb-text-secondary);">
              <span>${p.cycleNameBn}</span>
              <span style="color:var(--pb-deep-teal);font-weight:600;">
                ${p.todayFeedKg > 0 ? `${t(state, 'আজ:', 'Today:')} ${fNum(state, p.todayFeedKg)} ${t(state, 'কেজি', 'kg')}` : t(state, 'বিস্তারিত', 'Details')}
              </span>
            </div>
            <div style="font-size:12px;color:var(--pb-text-secondary);margin-top:5px;">
              ${p.latestActivityBn}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

export function renderS06B(state) {
  const persona = PERSONAS[state.persona];
  const pond = state.ponds.find((p) => p.id === state.selectedPondId) || state.ponds[0];
  const pondFeeds = state.feedLogs.filter((f) => f.pondId === pond.id);
  const pondWater = state.waterLogs.filter((w) => w.pondId === pond.id);
  const pondMortality = state.mortalityLogs.filter((m) => m.pondId === pond.id);
  const pondGrowth = state.growthSamples.filter((g) => g.pondId === pond.id);
  const pondHistory = state.cycleHistory.filter((c) => c.pondId === pond.id);
  const tab = state.pondDetailTab || 'overview';

  const totalFeedUsed = pondFeeds.reduce((s, f) => s + Number(f.qtyKg || 0), 0);
  const initBio = calcInitialBiomassKg(pond.stockedCount, 18);
  const fcrInfo = calcApparentFCR(pond.cycleFeedTotalKg || 0, Math.max(0, pond.estimatedBiomassKg - initBio));
  const fcrTextBn = fcrInfo.value ? `~${fNum(state, fcrInfo.value)} (আনুমানিক)` : fcrInfo.labelBn;
  const acreVal = convertArea(pond.areaDecimal, 'decimal', 'acre');
  const bighaVal = convertArea(pond.areaDecimal, 'decimal', 'bigha', state.bighaDecimal || 33);

  const tabs = [
    { id: 'overview', bn: 'সংক্ষিপ্ত', en: 'Overview' },
    { id: 'records', bn: 'খাদ্য লগ', en: 'Feed' },
    { id: 'water', bn: 'পানি', en: 'Water' },
    { id: 'stock', bn: 'বৃদ্ধি ও মৃত্যু', en: 'Growth' },
    ...(persona.canSeeFinance ? [{ id: 'finance', bn: 'আর্থিক', en: 'Finance' }] : []),
    { id: 'history', bn: 'চক্র ইতিহাস', en: 'History' },
  ];

  return `
    ${renderTopBar(state, {
      titleBn: pond.nameBn,
      titleEn: pond.nameEn,
      subBn: `${fNum(state, pond.areaDecimal)} শতাংশ (${fNum(state, bighaVal)} বিঘা / ${fNum(state, acreVal)} একর)`,
      subEn: `${pond.areaDecimal} dec (${acreVal} ac)`,
      backScreen: 'S06A',
      rightAction: state.persona === 'owner' || state.persona === 'manager'
        ? `<button class="pb-icon-btn" data-action="open-edit-pond" data-pond="${pond.id}" type="button" aria-label="${t(state, 'পুকুর সম্পাদনা', 'Edit Pond')}">${icon('edit', 18)}</button>`
        : '',
    })}
    <div class="screen-pad">
      ${renderContextLockBar(state)}

      <!-- Horizontally Scrollable 6-Tab Sub-Navigation (PRD §8.2) -->
      <div class="chip-row" role="tablist">
        ${tabs.map((tb) => `
          <button class="pb-chip ${tab === tb.id ? 'is-selected' : ''}" data-action="set-pond-tab" data-tab="${tb.id}" role="tab" type="button">
            ${t(state, tb.bn, tb.en)}
          </button>
        `).join('')}
      </div>

      ${tab === 'overview' ? `
        <div class="pb-card is-highlight" style="border-radius:20px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:12px;opacity:0.86;">${t(state, 'বর্তমান চাষ চক্র', 'Current Culture Cycle')}</span>
            <span class="pb-badge" style="background:rgba(255,255,255,0.18);color:#fff;">
              ${pond.cycleId ? t(state, 'সক্রিয় চক্র', 'Active Cycle') : t(state, 'চক্র নেই', 'No Cycle')}
            </span>
          </div>
          <div style="font-size:19px;font-weight:700;margin-top:4px;">${pond.cycleNameBn}</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.16);">
            <div>
              <div style="font-size:11px;opacity:0.8;">${t(state, 'মজুদ পোনা', 'Stocked')}</div>
              <div style="font-size:15px;font-weight:700;">${fNum(state, pond.stockedCount)}</div>
            </div>
            <div>
              <div style="font-size:11px;opacity:0.8;">${t(state, 'গড় ওজন (নমুনা)', 'Est. Avg Wt')}</div>
              <div style="font-size:15px;font-weight:700;">${fNum(state, pond.avgWeightG)} গ্রাম</div>
            </div>
            <div>
              <div style="font-size:11px;opacity:0.8;">${t(state, 'আনুমানিক বায়োমাস', 'Est. Biomass')}</div>
              <div style="font-size:15px;font-weight:700;">~${fNum(state, pond.estimatedBiomassKg)} কেজি</div>
            </div>
          </div>
        </div>

        <div class="pb-card is-soft">
          <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px;">
            <span style="color:var(--pb-text-secondary);">${t(state, 'পুকুরের ধরন ও গভীরতা:', 'Type & Depth:')}</span>
            <strong>${pond.pondTypeBn || 'মাটির পুকুর'} · ${fNum(state, pond.waterDepthFt || 6)} ফুট</strong>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:13px;">
            <span style="color:var(--pb-text-secondary);">${t(state, 'সরল আনুমানিক FCR:', 'Simple Apparent FCR:')}</span>
            <strong style="color:var(--pb-deep-teal);">${t(state, fcrTextBn, fcrInfo.labelEn)}</strong>
          </div>
        </div>

        <div class="dash-action-rail">
          <button class="dash-action-btn" data-nav="S09" type="button"><span class="dash-action-icon">${icon('feed', 18)}</span><span class="dash-action-label">${t(state, 'খাদ্য দিন', 'Feed')}</span></button>
          <button class="dash-action-btn" data-nav="S11" type="button"><span class="dash-action-icon">${icon('droplet', 18)}</span><span class="dash-action-label">${t(state, 'পানি পরীক্ষা', 'Water Test')}</span></button>
          <button class="dash-action-btn" data-nav="S13" type="button"><span class="dash-action-icon">${icon('fish', 18)}</span><span class="dash-action-label">${t(state, 'বৃদ্ধি নমুনা', 'Growth')}</span></button>
          <button class="dash-action-btn" data-nav="S12" type="button"><span class="dash-action-icon">${icon('alert', 18)}</span><span class="dash-action-label">${t(state, 'মৃত্যুহার', 'Mortality')}</span></button>
        </div>

        <div style="display:flex;gap:8px;margin-top:4px;">
          <button class="pb-btn pb-btn-soft pb-btn-sm" style="flex:1;" data-nav="S07" type="button">${t(state, 'নতুন চক্র / সেটআপ', 'Setup Cycle')}</button>
          <button class="pb-btn pb-btn-secondary pb-btn-sm" style="flex:1;" data-nav="S08" type="button">${t(state, 'পোনা ও স্থানান্তর', 'Stock / Transfer')}</button>
        </div>
      ` : tab === 'records' ? `
        <div class="pb-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <div style="font-size:15px;font-weight:700;">${t(state, 'খাদ্য দেওয়ার তালিকা', 'Feeding Records')}</div>
            <button class="pb-link-btn" data-nav="S09" type="button">+ ${t(state, 'খাদ্য যোগ', 'Add')}</button>
          </div>
          ${pondFeeds.length ? pondFeeds.map((fl) => `
            <div class="pb-list-item">
              <div>
                <div class="pb-list-title">${fNum(state, fl.qtyKg)} কেজি · ${fl.feedNameBn}</div>
                <div class="pb-list-sub">${fl.timeBn} · ${fl.sessionBn} · ${fl.workerBn}</div>
              </div>
              <div class="pb-list-right" style="font-weight:700;">
                ${persona.canSeeFinance ? fMoney(state, fl.cost) : `${fNum(state, fl.qtyKg)} কেজি`}
              </div>
            </div>
          `).join('') : `<div style="font-size:13px;color:var(--pb-text-secondary);padding:12px 0;">${t(state, 'এই পুকুরে এখনো খাদ্য রেকর্ড নেই।', 'No feeding records yet.')}</div>`}
        </div>
      ` : tab === 'water' ? `
        <div class="pb-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <div style="font-size:15px;font-weight:700;">${t(state, 'পানির গুণমান ইতিহাস', 'Water Test History')}</div>
            <button class="pb-link-btn" data-nav="S11" type="button">+ ${t(state, 'নতুন পরীক্ষা', 'Log Test')}</button>
          </div>
          ${pondWater.length ? pondWater.map((wl) => `
            <div class="pb-list-item">
              <div>
                <div class="pb-list-title">pH ${fNum(state, wl.ph)} · DO ${fNum(state, wl.do)} mg/L · ${fNum(state, wl.temp)}°C</div>
                <div class="pb-list-sub">${wl.dateBn} · ${wl.methodBn}</div>
              </div>
              <span class="pb-badge ${wl.flag === 'warning' ? 'warning' : 'positive'}">${wl.flag === 'warning' ? t(state, 'পর্যালোচনা', 'Review') : t(state, 'স্বাভাবিক', 'Normal')}</span>
            </div>
          `).join('') : `<div style="font-size:13px;color:var(--pb-text-secondary);padding:12px 0;">${t(state, 'পানির পরীক্ষার ইতিহাস নেই।', 'No water tests logged yet.')}</div>`}
        </div>
      ` : tab === 'stock' ? `
        <div class="pb-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <div style="font-size:15px;font-weight:700;">${t(state, 'বৃদ্ধির নমুনা ও মৃত্যুহার', 'Growth & Mortality')}</div>
            <button class="pb-link-btn" data-nav="S13" type="button">+ ${t(state, 'নমুনা যোগ', 'Add Sample')}</button>
          </div>
          ${pondGrowth.map((gs) => `
            <div class="pb-list-item">
              <div>
                <div class="pb-list-title">${t(state, 'গড় ওজন:', 'Avg Wt:')} ${fNum(state, gs.avgG)} গ্রাম (${fNum(state, gs.count)}টি মাছ)</div>
                <div class="pb-list-sub">${gs.dateBn} · ${gs.methodBn} · আনুমানিক বায়োমাস ~${fNum(state, gs.estBiomassKg)} কেজি</div>
              </div>
            </div>
          `).join('')}
          ${pondMortality.map((ml) => `
            <div class="pb-list-item">
              <div>
                <div class="pb-list-title" style="color:var(--pb-error);">${t(state, 'মৃত্যু:', 'Mortality:')} ${fNum(state, ml.qty)}টি (${ml.speciesBn})</div>
                <div class="pb-list-sub">${ml.dateBn} · ${ml.symptomsBn}</div>
              </div>
            </div>
          `).join('')}
        </div>
      ` : tab === 'finance' ? `
        <div class="pb-card">
          <div style="font-size:13px;color:var(--pb-text-secondary);">${t(state, 'পুকুরের এই মাসের আনুমানিক খরচ', 'Monthly Pond Expense (Est.)')}</div>
          <div style="font-size:24px;font-weight:700;color:var(--pb-forest-text);margin:4px 0 12px;">${fMoney(state, pond.monthlyExpense)}</div>
          <div style="display:flex;gap:8px;">
            <button class="pb-btn pb-btn-soft pb-btn-sm" style="flex:1;" data-nav="S14" type="button">${t(state, 'খরচ যোগ', 'Add Expense')}</button>
            <button class="pb-btn pb-btn-primary pb-btn-sm" style="flex:1;" data-nav="S15" type="button">${t(state, 'আহরণ ও বিক্রি', 'Harvest & Sale')}</button>
          </div>
        </div>
      ` : `
        <div class="pb-card">
          <div style="font-size:15px;font-weight:700;margin-bottom:8px;">${t(state, 'পূর্ববর্তী চাষ চক্রের ইতিহাস', 'Historical Culture Cycles')}</div>
          ${pondHistory.length ? pondHistory.map((ch) => `
            <div class="pb-list-item">
              <div>
                <div class="pb-list-title">${ch.nameBn}</div>
                <div class="pb-list-sub">${ch.speciesBn} · ${ch.startDate} → ${ch.endDate} · ম্যানেজার: ${ch.managerBn}</div>
              </div>
              <div class="pb-list-right">
                <span class="pb-badge neutral">${t(state, 'সমাপ্ত', 'Closed')}</span>
                <div style="font-size:12px;font-weight:700;margin-top:3px;">${fNum(state, ch.harvestedKg)} কেজি</div>
              </div>
            </div>
          `).join('') : `<div style="font-size:13px;color:var(--pb-text-secondary);padding:8px 0;">${t(state, 'পূর্ববর্তী সমাপ্ত চক্র নেই।', 'No closed historical cycles yet.')}</div>`}
          ${state.persona === 'owner' ? `
            <button class="pb-btn pb-btn-danger pb-btn-sm" style="margin-top:12px;width:100%;" data-action="archive-pond" data-pond="${pond.id}" type="button">
              ${icon('archive', 16)}
              <span>${t(state, 'পুকুর আর্কাইভ করুন (ইতিহাস অক্ষত থাকবে)', 'Archive Pond (Preserves History)')}</span>
            </button>
          ` : ''}
        </div>
      `}
    </div>
  `;
}

export function renderS06C(state) {
  const isEdit = Boolean(state.pondEditId);
  const existing = isEdit ? state.ponds.find((p) => p.id === state.pondEditId) : null;
  const p = existing || {
    nameBn: '',
    areaValue: 40,
    areaUnit: 'decimal',
    waterDepthFt: 6,
    pondTypeBn: 'মাটির পুকুর (স্থায়ী)',
    cultureSystemBn: 'আধা-নিবিড় (Semi-Intensive)',
    locationBn: '',
    speciesBn: 'প্রস্তুতি পর্যায়',
  };
  const previewDec = convertArea(p.areaValue || p.areaDecimal || 40, p.areaUnit || 'decimal', 'decimal', state.bighaDecimal || 33);

  return `
    ${renderTopBar(state, { titleBn: isEdit ? 'পুকুর সম্পাদনা' : 'নতুন পুকুর যোগ করুন', titleEn: isEdit ? 'Edit Pond' : 'Add New Pond', backScreen: 'S06A' })}
    <div class="screen-pad">
      <div class="pb-card">
        <div class="pb-field">
          <label class="pb-label" for="pond-name-input"><span>${t(state, 'পুকুরের নাম / নম্বর', 'Pond Name / ID')} <span class="pb-req">*</span></span></label>
          <input id="pond-name-input" class="pb-input" value="${p.nameBn}" placeholder="${t(state, 'যেমন: পুকুর ০৫ (পূর্ব পাড়)', 'e.g., Pond 05')}" />
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="pb-field">
            <label class="pb-label" for="pond-area-input"><span>${t(state, 'আয়তন', 'Area')} <span class="pb-req">*</span></span></label>
            <input id="pond-area-input" class="pb-input" type="number" step="0.1" value="${p.areaValue || p.areaDecimal || 40}" />
          </div>
          <div class="pb-field">
            <label class="pb-label" for="pond-unit-select"><span>${t(state, 'একক', 'Unit')}</span></label>
            <select id="pond-unit-select" class="pb-select">
              <option value="decimal" ${(p.areaUnit || 'decimal') === 'decimal' ? 'selected' : ''}>${t(state, 'শতাংশ (Decimal)', 'Decimal')}</option>
              <option value="bigha" ${p.areaUnit === 'bigha' ? 'selected' : ''}>${t(state, `বিঘা (১=${fNum(state, state.bighaDecimal || 33)} শ.)`, 'Bigha')}</option>
              <option value="acre" ${p.areaUnit === 'acre' ? 'selected' : ''}>${t(state, 'একর (১=১০০ শ.)', 'Acre')}</option>
              <option value="hectare" ${p.areaUnit === 'hectare' ? 'selected' : ''}>${t(state, 'হেক্টর', 'Hectare')}</option>
            </select>
          </div>
        </div>
        <div class="pb-help" style="margin-top:-6px;margin-bottom:12px;">
          ${t(state, `রূপান্তর: ≈ ${fNum(state, previewDec)} শতাংশ (বিঘা মান সেটিংস থেকে পরিবর্তনযোগ্য)`, `Converted: ≈ ${previewDec} decimal`)}
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="pb-field">
            <label class="pb-label" for="pond-depth-input"><span>${t(state, 'পানির গভীরতা (ফুট)', 'Water Depth (ft)')}</span></label>
            <input id="pond-depth-input" class="pb-input" type="number" step="0.5" value="${p.waterDepthFt || 6}" />
          </div>
          <div class="pb-field">
            <label class="pb-label" for="pond-type-select"><span>${t(state, 'পুকুরের ধরন', 'Pond Type')}</span></label>
            <select id="pond-type-select" class="pb-select">
              <option ${p.pondTypeBn === 'মাটির পুকুর (স্থায়ী)' ? 'selected' : ''}>মাটির পুকুর (স্থায়ী)</option>
              <option ${p.pondTypeBn === 'নার্সারি পুকুর' ? 'selected' : ''}>নার্সারি পুকুর</option>
              <option ${p.pondTypeBn === 'মৌসুমি জলাশয়' ? 'selected' : ''}>মৌসুমি জলাশয়</option>
            </select>
          </div>
        </div>

        ${renderProgressiveDisclosure(state, 's06c-extra', `
          <div class="pb-field">
            <label class="pb-label" for="pond-system-select"><span>${t(state, 'চাষ পদ্ধতি', 'Culture System')}</span></label>
            <select id="pond-system-select" class="pb-select">
              <option>আধা-নিবিড় (Semi-Intensive)</option>
              <option>মিশ্র চাষ (Polyculture)</option>
              <option>একক চাষ (Monoculture)</option>
            </select>
          </div>
          <div class="pb-field" style="margin-bottom:0;">
            <label class="pb-label" for="pond-loc-input"><span>${t(state, 'ব্লক / অবস্থান', 'Block / Location')}</span></label>
            <input id="pond-loc-input" class="pb-input" value="${p.locationBn || ''}" placeholder="${t(state, 'যেমন: উত্তর পাড়', 'e.g., North Bank')}" />
          </div>
        `)}

        <button class="pb-btn pb-btn-primary" data-action="save-pond" type="button">
          ${icon('check', 18)}
          <span>${t(state, 'পুকুর সংরক্ষণ করুন', 'Save Pond')}</span>
        </button>
      </div>
    </div>
  `;
}

export function renderS07(state) {
  const step = state.cycleSetupStep || 1;
  return `
    ${renderTopBar(state, { titleBn: 'চাষ চক্র সেটআপ', titleEn: 'Culture Cycle Setup', backScreen: 'S06B' })}
    <div class="screen-pad">
      ${renderContextLockBar(state, { showCycle: false })}

      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:16px;">
        ${[
          { n: 1, label: t(state, '১. সময়কাল', '1. Period') },
          { n: 2, label: t(state, '২. প্রজাতি', '2. Species') },
          { n: 3, label: t(state, '৩. দায়িত্ব', '3. Plan') },
        ].map((st) => `
          <button
            class="pb-chip ${step === st.n ? 'is-selected' : ''}"
            style="justify-content:center;width:100%;"
            data-action="set-cycle-step"
            data-step="${st.n}"
            type="button"
          >${st.label}</button>
        `).join('')}
      </div>

      <div class="pb-card">
        ${step === 1 ? `
          <div class="pb-field">
            <label class="pb-label" for="cycle-name-input"><span>${t(state, 'চাষ চক্রের নাম', 'Culture Cycle Name')} <span class="pb-req">*</span></span></label>
            <input id="cycle-name-input" class="pb-input" value="ডিসেম্বর ২০২৬–মে ২০২৭" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="pb-field">
              <label class="pb-label" for="cycle-start-input"><span>${t(state, 'শুরুর তারিখ', 'Start Date')} <span class="pb-req">*</span></span></label>
              <input id="cycle-start-input" class="pb-input" type="date" value="2026-12-17" />
            </div>
            <div class="pb-field">
              <label class="pb-label" for="cycle-end-input"><span>${t(state, 'সম্ভাব্য শেষ তারিখ', 'Expected End Date')}</span></label>
              <input id="cycle-end-input" class="pb-input" type="date" value="2027-05-30" />
            </div>
          </div>
          <button class="pb-btn pb-btn-primary" style="margin-top:8px;" data-action="set-cycle-step" data-step="2" type="button">
            ${t(state, 'পরবর্তী ধাপ', 'Next Step')} ${icon('chevronRight', 18)}
          </button>
        ` : step === 2 ? `
          <div class="pb-field">
            <label class="pb-label" for="cycle-species-select"><span>${t(state, 'মাছের প্রজাতি', 'Fish Species')} <span class="pb-req">*</span></span></label>
            <select id="cycle-species-select" class="pb-select">
              <option selected>পাঙ্গাস</option>
              <option>রুই ও কাতলা</option>
              <option>মনোসেক্স তেলাপিয়া</option>
              <option>পাবদা ও গুলশা</option>
            </select>
          </div>
          <div class="pb-field">
            <label class="pb-label"><span>${t(state, 'চাষ পদ্ধতি', 'Culture Method')}</span></label>
            <select class="pb-select">
              <option selected>আধা-নিবিড় (Semi-Intensive)</option>
              <option>মিশ্র চাষ (Polyculture)</option>
              <option>একক চাষ (Monoculture)</option>
            </select>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="pb-btn pb-btn-secondary" style="flex:1;" data-action="set-cycle-step" data-step="1" type="button">${t(state, 'পিছনে', 'Back')}</button>
            <button class="pb-btn pb-btn-primary" style="flex:2;" data-action="set-cycle-step" data-step="3" type="button">${t(state, 'পরবর্তী ধাপ', 'Next')}</button>
          </div>
        ` : `
          <div class="pb-field">
            <label class="pb-label"><span>${t(state, 'দায়িত্বপ্রাপ্ত ম্যানেজার', 'Responsible Manager')}</span></label>
            <select class="pb-select">
              <option selected>করিম উদ্দিন (ম্যানেজার)</option>
              <option>আতিকুর রহমান (মালিক)</option>
            </select>
          </div>
          <div class="pb-field">
            <label class="pb-label"><span>${t(state, 'পরিকল্পিত পোনা সংখ্যা', 'Planned Stocking Count')}</span></label>
            <div class="pb-input-wrap">
              <input class="pb-input pb-input-numeric" value="4500" />
              <span class="pb-input-unit">${t(state, 'টি পোনা', 'pcs')}</span>
            </div>
          </div>
          <div class="pb-field">
            <label class="pb-label"><span>${t(state, 'চক্রের নোট', 'Cycle Notes')}</span></label>
            <input class="pb-input" placeholder="${t(state, 'চুন ও পুকুর প্রস্তুতি সম্পন্ন', 'Pond liming completed')}" />
          </div>
          <div style="display:flex;gap:8px;">
            <button class="pb-btn pb-btn-secondary" style="flex:1;" data-action="set-cycle-step" data-step="2" type="button">${t(state, 'পিছনে', 'Back')}</button>
            <button class="pb-btn pb-btn-primary" style="flex:2;" data-action="save-cycle" type="button">${t(state, 'চক্র চালু ও সংরক্ষণ করুন', 'Save & Activate Cycle')}</button>
          </div>
        `}
      </div>
    </div>
  `;
}

export function renderS08(state) {
  const pond = state.ponds.find((p) => p.id === state.selectedPondId) || state.ponds[0];
  const events = state.stockingEvents.filter((se) => se.pondId === pond.id);

  return `
    ${renderTopBar(state, { titleBn: 'পোনা মজুদ ও স্থানান্তর', titleEn: 'Stocking & Transfers', backScreen: 'S06B' })}
    <div class="screen-pad">
      ${renderContextLockBar(state)}

      <div class="pb-card">
        <div class="pb-field">
          <label class="pb-label" for="stock-species-select"><span>${t(state, 'মাছের প্রজাতি', 'Fish Species')} <span class="pb-req">*</span></span></label>
          <select id="stock-species-select" class="pb-select">
            <option selected>পাঙ্গাস</option>
            <option>রুই</option>
            <option>কাতলা</option>
            <option>মনোসেক্স তেলাপিয়া</option>
          </select>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="pb-field">
            <label class="pb-label" for="stock-qty-input"><span>${t(state, 'পোনা সংখ্যা', 'Fingerling Qty')} <span class="pb-req">*</span></span></label>
            <div class="pb-input-wrap">
              <input id="stock-qty-input" class="pb-input pb-input-numeric" style="font-size:18px;" type="number" value="2500" />
              <span class="pb-input-unit">টি</span>
            </div>
          </div>
          <div class="pb-field">
            <label class="pb-label" for="stock-weight-input"><span>${t(state, 'গড় প্রাথমিক ওজন', 'Avg Weight')}</span></label>
            <div class="pb-input-wrap">
              <input id="stock-weight-input" class="pb-input pb-input-numeric" style="font-size:18px;" type="number" value="18" />
              <span class="pb-input-unit">গ্রাম</span>
            </div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="pb-field">
            <label class="pb-label" for="stock-price-input"><span>${t(state, 'প্রতি পিস দর (৳)', 'Unit Price')}</span></label>
            <input id="stock-price-input" class="pb-input" type="number" step="0.1" value="7.5" />
          </div>
          <div class="pb-field">
            <label class="pb-label"><span>${t(state, 'হ্যাচারি / উৎস', 'Hatchery / Source')}</span></label>
            <input id="stock-hatchery-input" class="pb-input" value="ব্রহ্মপুত্র হ্যাচারি" />
          </div>
        </div>

        ${renderProgressiveDisclosure(state, 's08-extra', `
          <div class="pb-field">
            <label class="pb-label"><span>${t(state, 'মজুদের তারিখ', 'Stocking Date')}</span></label>
            <input class="pb-input" type="date" value="2026-12-17" />
          </div>
          <div class="pb-field">
            <label class="pb-label"><span>${t(state, 'নোট', 'Notes')}</span></label>
            <input class="pb-input" placeholder="${t(state, 'অক্সিজেন ব্যাগ ও তাপমাত্রা সমন্বয়', 'Acclimation notes')}" />
          </div>
          <button class="pb-btn pb-btn-secondary" style="border-style:dashed;" data-action="toast" data-msg="${t(state, 'রশিদ সংযুক্ত করা হয়েছে', 'Receipt attached locally')}" type="button">
            ${icon('camera', 18)}
            <span>${t(state, 'মজুদের রশিদ সংযুক্ত করুন', 'Attach Hatchery Receipt')}</span>
          </button>
        `)}

        <button class="pb-btn pb-btn-primary" data-action="save-stocking" type="button">
          ${icon('check', 18)}
          <span>${t(state, 'পোনা মজুদ সংরক্ষণ করুন', 'Save Stocking Event')}</span>
        </button>
      </div>

      <div class="pb-section-header">
        <div class="pb-section-title">${t(state, 'এই চক্রের পোনা মজুদ ইতিহাস', 'Stocking Events')}</div>
      </div>
      <div class="pb-card">
        ${events.length ? events.map((ev) => `
          <div class="pb-list-item">
            <div>
              <div class="pb-list-title">${fNum(state, ev.qty)} পিস ${ev.speciesBn} · ${ev.hatcheryBn}</div>
              <div class="pb-list-sub">${ev.dateBn} · গড় ${fNum(state, ev.avgWeightG)} গ্রাম</div>
            </div>
            <div style="font-weight:700;">${fMoney(state, ev.totalCost)}</div>
          </div>
        `).join('') : `<div style="font-size:13px;color:var(--pb-text-secondary);padding:8px 0;">${t(state, 'এই পুকুরে এখনো পোনা মজুদ লগ নেই।', 'No stocking events yet.')}</div>`}
      </div>

      <div class="pb-section-header">
        <div class="pb-section-title">${t(state, 'জীবিত মাছ স্থানান্তর (Transfer)', 'Live Stock Transfers')}</div>
      </div>
      <div class="pb-card">
        ${state.stockTransfers.map((tr) => `
          <div class="pb-list-item">
            <div>
              <div class="pb-list-title">${tr.fromPondBn} → ${tr.toPondBn}</div>
              <div class="pb-list-sub">${fNum(state, tr.qty)}টি ${tr.speciesBn} (~${fNum(state, tr.estWeightKg)} কেজি) · ${tr.dateBn}</div>
            </div>
            <span class="pb-badge neutral">${t(state, 'স্থানান্তর', 'Transfer')}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
