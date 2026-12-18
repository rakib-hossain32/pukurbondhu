/**
 * PukurBondhu — Flagship Home Dashboards (S04)
 * Creative Direction: Aquatic Intelligence Signature Experience
 * Four Distinct Role-Native Architectures sharing one unified design system.
 */

import { icon } from './icons.js';
import {
  t,
  fNum,
  fMoney,
  renderAquaticCanopyHeader,
  renderTieredAlert,
} from './components.js';
import { calcFinancialSummary } from './domain.js';

function getPondStatusMeta(state, pond) {
  const doVal = pond.latestWater?.do;
  const isWarn = pond.latestWater?.status === 'warning' || (typeof doVal === 'number' && doVal < 4.5);
  const isIdle = !pond.cycleId;
  return {
    isWarn,
    isIdle,
    tone: isWarn ? 'warning' : isIdle ? 'neutral' : 'positive',
    label: isWarn
      ? t(state, 'অক্সিজেন সতর্ক', 'DO Alert')
      : isIdle
        ? t(state, 'প্রস্তুতি', 'Idle')
        : t(state, 'স্বাভাবিক', 'Healthy'),
  };
}

function aquaticDoRingSvg(state, pond) {
  const meta = getPondStatusMeta(state, pond);
  const doVal = pond.latestWater?.do;
  const stroke = meta.isIdle ? '#8A9691' : meta.isWarn ? '#D99C2B' : '#0B6657';
  const track = meta.isIdle ? '#E3EAE5' : meta.isWarn ? '#F4E5C2' : '#D5E9E0';
  const pct = meta.isIdle ? 0.25 : Math.min(1, Math.max(0.2, Number(doVal || 5) / 8));
  const circ = 113;
  const offset = Math.round(circ * (1 - pct));
  const display = typeof doVal === 'number' ? fNum(state, doVal) : '—';

  return `
    <div class="aq-do-gauge" aria-hidden="true">
      <svg width="44" height="44" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r="18" fill="none" stroke="${track}" stroke-width="3.5" ${meta.isIdle ? 'stroke-dasharray="3 3"' : ''}/>
        <circle cx="22" cy="22" r="18" fill="none" stroke="${stroke}" stroke-width="3.5" stroke-linecap="round"
          stroke-dasharray="${circ}" stroke-dashoffset="${offset}" transform="rotate(-90 22 22)"/>
      </svg>
      <span class="aq-do-num" style="color:${meta.isWarn ? 'var(--pb-warn)' : meta.isIdle ? 'var(--pb-text-muted)' : 'var(--pb-forest-text)'};">
        ${display}
      </span>
    </div>
  `;
}

function renderAquaticPondHabitatRail(state, ponds) {
  if (!ponds.length) {
    return `
      <div class="pb-alert info" data-action="open-create-pond" style="cursor:pointer;">
        <div>${icon('pond', 19)}</div>
        <div class="pb-alert-body">${t(state, 'এই খামারে এখনো কোনো পুকুর নেই। প্রথম পুকুর যোগ করতে ট্যাপ করুন।', 'No ponds in this farm yet. Tap to add first pond.')}</div>
      </div>
    `;
  }

  const twoUpClass = ponds.length <= 2 ? ' is-two-up' : '';
  return `
    <div class="aq-habitat-rail${twoUpClass}" role="region" aria-label="${t(state, 'পুকুর ইকোসিস্টেম অবস্থা', 'Pond Habitat Status')}">
      ${ponds.map((p) => {
        const meta = getPondStatusMeta(state, p);
        return `
          <button
            class="aq-habitat-tile ${meta.isWarn ? 'is-warning' : meta.isIdle ? 'is-idle' : ''}"
            data-action="select-pond"
            data-pond="${p.id}"
            type="button"
          >
            <div class="aq-habitat-top">
              ${aquaticDoRingSvg(state, p)}
              <div style="text-align:right;min-width:0;">
                <span class="pb-badge ${meta.tone}" style="font-size:10.5px;padding:3px 7px;white-space:nowrap;">${meta.label}</span>
                <div class="aq-habitat-do-unit">DO mg/L</div>
              </div>
            </div>
            <div class="aq-habitat-name">${t(state, p.nameBn, p.nameEn)}</div>
            <div class="aq-habitat-species">${t(state, p.speciesBn, p.speciesEn)} · ${fNum(state, p.areaDecimal)} ${t(state, 'শতাংশ', 'dec')}</div>
            <div class="aq-habitat-footer">
              <span>${p.todayFeedKg > 0 ? `${t(state, 'আজ:', 'Feed:')} ${fNum(state, p.todayFeedKg)} ${t(state, 'কেজি', 'kg')}` : t(state, 'চক্র শুরু করুন', 'Start cycle')}</span>
              ${p.estimatedBiomassKg > 0 ? `<span class="aq-habitat-bio">~${fNum(state, p.estimatedBiomassKg)} ${t(state, 'কেজি', 'kg')}</span>` : ''}
            </div>
          </button>
        `;
      }).join('')}
    </div>
  `;
}

export function renderOwnerHome(state, farm, farmPonds) {
  const totalTodayFeed = farmPonds.reduce((acc, p) => acc + Number(p.todayFeedKg || 0), 0);
  const totalAreaDec = farmPonds.reduce((acc, p) => acc + Number(p.areaDecimal || 0), 0);
  const totalBiomassKg = farmPonds.reduce((acc, p) => acc + Number(p.estimatedBiomassKg || 0), 0);
  const totalFeedStock = state.feedInventory.reduce((s, f) => s + Number(f.remainingKg || 0), 0);
  const activeCycles = farmPonds.filter((p) => Boolean(p.cycleId)).length;
  const alertPond = farmPonds.find((p) => getPondStatusMeta(state, p).isWarn);

  const fin = calcFinancialSummary({ sales: state.sales, expenses: state.expenses, feedLogs: state.feedLogs });
  const totalExpenseShown = state.expenses.filter((e) => !e.voided).reduce((s, x) => s + Number(x.amount || 0), 0);
  const estProfit = fin.totalRevenue - totalExpenseShown;
  const collectedPct = fin.totalRevenue > 0 ? Math.round((fin.cashReceived / fin.totalRevenue) * 100) : 0;
  const receivablePct = Math.max(0, 100 - collectedPct);
  const lowFeed = state.feedInventory.find((f) => f.remainingKg < f.minAlertKg);

  const ownerCanopyStats = `
    <div class="aq-hero-stage is-owner">
      <div class="aq-owner-hero-left">
        <div class="aq-owner-kicker">${t(state, 'খামার সারসংক্ষেপ', 'Estate Snapshot')}</div>
        <div class="aq-owner-stat-line">
          <strong>${fNum(state, farmPonds.length)}</strong>
          <span>${t(state, `পুকুর (${fNum(state, activeCycles)} সক্রিয় চক্র)`, `ponds (${activeCycles} active)`)}</span>
        </div>
        <div class="aq-owner-stat-sub">
          ${t(state, `${fNum(state, totalAreaDec)} শতাংশ · ~${fNum(state, totalBiomassKg)} কেজি জীবভর`, `${totalAreaDec} dec · ~${totalBiomassKg} kg biomass`)}
        </div>
      </div>
    </div>
  `;

  return `
    ${renderAquaticCanopyHeader(state, {
      tone: 'owner',
      farmNameBn: farm.nameBn,
      farmNameEn: farm.nameEn,
      subtitleBn: `${farm.upazilaBn}, ${farm.districtBn} · খামার মালিক`,
      subtitleEn: `${farm.upazilaBn}, ${farm.districtBn} · Farm Owner`,
      artSrc: 'assets/illustrations/dashboard/owner-aquaculture.webp',
      extraHeroHtml: ownerCanopyStats,
    })}

    <div class="aq-canvas">
      <!-- 1. Open Editorial Operating Profit & Cash-vs-Revenue Split -->
      <section class="aq-editorial-fin" aria-label="${t(state, 'আর্থিক ও নগদ প্রবাহ', 'Financial & Cashflow Intelligence')}">
        <div class="aq-kicker-row">
          <span class="aq-kicker-tag">
            <span class="aq-kicker-dot" aria-hidden="true"></span>
            <span>${t(state, 'আনুমানিক পরিচালন মুনাফা (নমুনা)', 'Est. Operating Profit (Demo)')}</span>
          </span>
          <button class="pb-link-btn" style="padding:2px 6px;min-height:30px;font-size:12px;" data-nav="S17" type="button">
            ${t(state, 'পূর্ণ রিপোর্ট', 'Reports')} ${icon('chevronRight', 14)}
          </button>
        </div>

        <div class="aq-profit-hero-row">
          <div class="aq-display-figure">${fMoney(state, estProfit)}</div>
          <span class="aq-collection-pill" data-nav="S16" role="button" tabindex="0">
            ${t(state, `নগদ আদায় ${fNum(state, collectedPct)}%`, `${collectedPct}% Cash Collected`)}
          </span>
        </div>

        <!-- Proportional Cash vs Receivable Allocation Track -->
        <div class="aq-split-bar-wrap" aria-label="${t(state, 'বিক্রি ও নগদ আদায়ের অনুপাত', 'Sales vs Cash Collection Ratio')}">
          <div class="aq-split-track">
            <div class="aq-split-seg is-cash" style="width:${collectedPct}%;"></div>
            <div class="aq-split-seg is-due" style="width:${receivablePct}%;"></div>
          </div>
          <div class="aq-split-legend">
            <span><i class="aq-dot is-cash"></i>${t(state, `হাতে নগদ ${fMoney(state, fin.cashReceived)}`, `Cash ${fMoney(state, fin.cashReceived)}`)}</span>
            <span><i class="aq-dot is-due"></i>${t(state, `বকেয়া ${fMoney(state, fin.totalReceivable)}`, `Due ${fMoney(state, fin.totalReceivable)}`)}</span>
          </div>
        </div>

        <div class="aq-ledger-trio" style="margin-top:12px;">
          <div class="aq-ledger-col" data-nav="S17" style="cursor:pointer;">
            <div class="aq-ledger-lbl">${t(state, 'মোট বিক্রি (আয়)', 'Total Revenue')}</div>
            <div class="aq-ledger-val">${fMoney(state, fin.totalRevenue)}</div>
          </div>
          <div class="aq-ledger-col" data-nav="S14" style="cursor:pointer;">
            <div class="aq-ledger-lbl">${t(state, 'মোট খরচ', 'Expenses')}</div>
            <div class="aq-ledger-val">${fMoney(state, totalExpenseShown)}</div>
          </div>
          <div class="aq-ledger-col" data-nav="S16" style="cursor:pointer;">
            <div class="aq-ledger-lbl">${t(state, 'ক্রেতা বকেয়া', 'Receivables')}</div>
            <div class="aq-ledger-val" style="color:var(--pb-warn);">${fMoney(state, fin.totalReceivable)}</div>
          </div>
        </div>
      </section>

      <!-- 2. Aquatic Pond Habitat Matrix -->
      <div class="dash-sec-hdr" style="margin-top:4px;border-bottom:none;padding-bottom:2px;">
        <span class="dash-sec-title">${t(state, 'পুকুর ইকোসিস্টেম ও অক্সিজেন', 'Pond Habitat & Oxygen')}</span>
        <button class="pb-link-btn" style="padding:2px 6px;min-height:30px;" data-nav="S06A" type="button">
          ${t(state, `সব পুকুর (${fNum(state, farmPonds.length)})`, `All (${farmPonds.length})`)} ${icon('chevronRight', 14)}
        </button>
      </div>
      ${renderAquaticPondHabitatRail(state, farmPonds)}

      <!-- 3. Real Live Feed Inventory Runway & Today's Consumption -->
      <section class="aq-runway-band" data-nav="S10" role="button" tabindex="0" aria-label="${t(state, 'খাদ্য মজুদ ও দৈনিক ব্যবহার', 'Feed Stock & Daily Consumption')}">
        <div class="aq-runway-head">
          <div>
            <div class="aq-runway-title">${t(state, 'খাদ্য মজুদ ও দৈনিক ব্যবহার', 'Feed Reserve & Today Intake')}</div>
            <div class="aq-runway-sub">
              ${t(state, `আজ দেওয়া হয়েছে ${fNum(state, totalTodayFeed)} কেজি · মোট মজুদ ${fNum(state, totalFeedStock)} কেজি`, `Fed today: ${totalTodayFeed} kg · Stock: ${totalFeedStock} kg`)}
            </div>
          </div>
          <span class="aq-runway-link">${t(state, 'ইনভেন্টরি', 'Inventory')} ${icon('chevronRight', 14)}</span>
        </div>
        <div class="aq-runway-bars">
          ${state.feedInventory.map((f) => {
            const isLow = f.remainingKg < f.minAlertKg;
            const scaleMax = Math.max(f.minAlertKg * 2.4, f.remainingKg, 100);
            const pct = Math.min(100, Math.max(6, Math.round((f.remainingKg / scaleMax) * 100)));
            return `
              <div class="aq-runway-row">
                <div class="aq-runway-lbl-row">
                  <span class="aq-runway-name">${f.nameBn}</span>
                  <span class="aq-runway-kg ${isLow ? 'is-low' : ''}">${fNum(state, f.remainingKg)} ${t(state, 'কেজি', 'kg')}</span>
                </div>
                <div class="aq-runway-track">
                  <div class="aq-runway-fill ${isLow ? 'is-low' : ''}" style="width:${pct}%;"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- 4. Executive Shortcuts -->
      <div class="aq-exec-bar">
        <button class="aq-exec-link" data-nav="S05" type="button">${icon('home', 16)}<span>${t(state, '+ খামার', '+ Farm')}</span></button>
        <button class="aq-exec-link" data-action="open-create-pond" type="button">${icon('pond', 16)}<span>${t(state, '+ পুকুর', '+ Pond')}</span></button>
        <button class="aq-exec-link" data-nav="S18" type="button">${icon('users', 16)}<span>${t(state, 'টিম', 'Team')}</span></button>
        <button class="aq-exec-link" data-nav="S22" type="button">${icon('check', 16)}<span>${t(state, 'অনুমোদন', 'Approvals')}</span></button>
      </div>

      <!-- 5. Tiered Priority Signals -->
      <div class="dash-sec-hdr">
        <span class="dash-sec-title">${t(state, 'জরুরি সংকেত ও সতর্কতা', 'Priority Signals')}</span>
        <button class="pb-link-btn" style="padding:2px 6px;min-height:30px;" data-nav="S24" type="button">${t(state, 'সব দেখুন', 'All')}</button>
      </div>
      <div class="dash-alert-list">
        ${lowFeed ? renderTieredAlert(state, {
          tier: 'warning',
          whatBn: `কম খাদ্য মজুদ: ${lowFeed.nameBn} (${fNum(state, lowFeed.remainingKg)} কেজি)`,
          whatEn: `Low Feed Stock: ${lowFeed.nameBn} (${lowFeed.remainingKg} kg left)`,
          whyBn: `নির্ধারিত সতর্কতা সীমা ${fNum(state, lowFeed.minAlertKg)} কেজির নিচে নেমেছে।`,
          whyEn: `Below reorder threshold (${lowFeed.minAlertKg} kg).`,
          ctaBn: 'ফিড স্টক ও ক্রয় দেখুন',
          ctaEn: 'Review Inventory',
          nav: 'S10',
        }) : ''}
        ${alertPond ? renderTieredAlert(state, {
          tier: 'routine',
          whatBn: `${alertPond.nameBn}: অক্সিজেন ${fNum(state, alertPond.latestWater.do)} mg/L`,
          whatEn: `${alertPond.nameEn}: Dissolved Oxygen ${alertPond.latestWater.do} mg/L`,
          whyBn: 'বিশেষজ্ঞ নির্দেশিত স্বাভাবিক সীমার নিচে (রোগ নির্ণয় নয়); পুনঃপরীক্ষা করুন।',
          whyEn: 'Below reference threshold (not a diagnosis); re-check aeration.',
          ctaBn: 'পানি পরীক্ষা খুলুন',
          ctaEn: 'Open Water Log',
          nav: 'S11',
        }) : ''}
      </div>

      <!-- 6. Hairline Activity Thread -->
      <div class="dash-sec-hdr">
        <span class="dash-sec-title">${t(state, 'সাম্প্রতিক খামার প্রবাহ', 'Activity Stream')}</span>
        <button class="pb-link-btn" style="padding:2px 6px;min-height:30px;" data-nav="S23" type="button">${t(state, 'ইতিহাস', 'History')}</button>
      </div>
      <div class="dash-timeline">
        ${state.feedLogs.slice(0, 3).map((fl) => {
          const pond = state.ponds.find((p) => p.id === fl.pondId);
          return `
            <div class="dash-timeline-item" data-nav="S06B">
              <span class="dash-timeline-dot" aria-hidden="true"></span>
              <div style="display:flex;justify-content:space-between;gap:8px;">
                <div style="font-size:13.5px;font-weight:600;color:var(--pb-forest-text);">
                  ${pond ? pond.nameBn : 'পুকুর ০১'} · ${fNum(state, fl.qtyKg)} ${t(state, 'কেজি খাদ্য', 'kg feed')}
                </div>
                <span style="font-size:11.5px;color:var(--pb-text-secondary);">${fl.timeBn}</span>
              </div>
              <div style="font-size:12px;color:var(--pb-text-secondary);margin-top:2px;">
                ${fl.feedNameBn} · ${fl.workerBn}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

export function renderManagerHome(state, farm, farmPonds) {
  const completedTasks = state.tasks.filter((tk) => tk.completed).length;
  const totalTasks = state.tasks.length;
  const pendingCount = Math.max(0, totalTasks - completedTasks);
  const pct = Math.round((completedTasks / Math.max(totalTasks, 1)) * 100);
  const dashOffset = Math.round(138 - (138 * pct) / 100);
  const totalTodayFeed = farmPonds.reduce((acc, p) => acc + Number(p.todayFeedKg || 0), 0);
  const alertPond = farmPonds.find((p) => getPondStatusMeta(state, p).isWarn);
  const lowFeed = state.feedInventory.find((f) => f.remainingKg < f.minAlertKg);
  const pendingApprovals = state.approvals.filter((a) => a.status === 'pending').length;

  const commandHeroStats = `
    <div class="aq-hero-stage is-manager">
      <div class="aq-mgr-command-left">
        <svg width="46" height="46" viewBox="0 0 56 56" style="flex-shrink:0;" aria-hidden="true">
          <circle cx="28" cy="28" r="22" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="5"/>
          <circle cx="28" cy="28" r="22" fill="none" stroke="#D99C2B" stroke-width="5" stroke-linecap="round"
            stroke-dasharray="138" stroke-dashoffset="${dashOffset}" transform="rotate(-90 28 28)"/>
          <text x="28" y="32" text-anchor="middle" fill="#FFFFFF" font-size="13" font-weight="700" font-family="Noto Sans Bengali, Inter, sans-serif">${fNum(state, completedTasks)}/${fNum(state, totalTasks)}</text>
        </svg>
        <div style="min-width:0;">
          <div style="font-size:11px;color:rgba(255,255,255,0.82);font-weight:600;">${t(state, 'অপারেশন কমান্ড', 'Operations Ready')}</div>
          <div style="font-size:14.5px;font-weight:700;color:#FFFFFF;line-height:1.28;margin-top:1px;">
            ${pendingCount > 0
              ? t(state, `${fNum(state, pendingCount)}টি কাজ বাকি`, `${pendingCount} Tasks Pending`)
              : t(state, 'সব কাজ সম্পন্ন', 'All Done')}
          </div>
          <div style="font-size:11px;color:rgba(255,255,255,0.82);margin-top:2px;">
            ${t(state, `খাদ্য ${fNum(state, totalTodayFeed)} কেজি · ${fNum(state, farmPonds.length)} পুকুর`, `Feed ${totalTodayFeed} kg · ${farmPonds.length} ponds`)}
          </div>
        </div>
      </div>
    </div>
  `;

  return `
    ${renderAquaticCanopyHeader(state, {
      tone: 'manager',
      farmNameBn: farm.nameBn,
      farmNameEn: farm.nameEn,
      subtitleBn: 'অপারেশনস কমান্ড · করিম উদ্দিন',
      subtitleEn: 'Operations Command · Karim Uddin',
      artSrc: 'assets/illustrations/dashboard/manager-operations.webp',
      extraHeroHtml: commandHeroStats,
    })}

    <div class="aq-canvas">
      <!-- 1. Urgent Field Triage First (Zero Owner Finance Data) -->
      ${(alertPond || lowFeed) ? `
        <div class="dash-sec-hdr" style="margin-top:0;">
          <span class="dash-sec-title">${t(state, 'তাৎক্ষণিক পদক্ষেপ প্রয়োজন', 'Immediate Field Triage')}</span>
        </div>
        <div class="dash-alert-list" style="margin-bottom:16px;">
          ${alertPond ? renderTieredAlert(state, {
            tier: 'warning',
            whatBn: `${alertPond.nameBn}: অক্সিজেন ${fNum(state, alertPond.latestWater.do)} mg/L ও অ্যামোনিয়া ${fNum(state, alertPond.latestWater.ammonia)}`,
            whatEn: `${alertPond.nameEn}: DO ${alertPond.latestWater.do} mg/L & Ammonia ${alertPond.latestWater.ammonia}`,
            whyBn: 'স্বাভাবিক সীমার বাইরে — এরেটর পরীক্ষা করে পুনরায় পানির রিডিং নিন (বিশেষজ্ঞ নির্দেশিত সীমা)।',
            whyEn: 'Outside threshold — inspect aeration and re-test DO.',
            ctaBn: 'পানির পরীক্ষা খুলুন',
            ctaEn: 'Open Water Test',
            nav: 'S11',
          }) : ''}
          ${lowFeed ? renderTieredAlert(state, {
            tier: 'routine',
            whatBn: `খাদ্য মজুদ সতর্কতা: ${lowFeed.nameBn} (${fNum(state, lowFeed.remainingKg)} কেজি)`,
            whatEn: `Feed Low: ${lowFeed.nameBn} (${lowFeed.remainingKg} kg left)`,
            whyBn: 'ইনভেন্টরি ন্যূনতম সীমার নিচে — মালিক/হিসাবরক্ষককে ক্রয়ের অনুরোধ দিন।',
            whyEn: 'Below reorder alert — submit replenishment request.',
            ctaBn: 'স্টক দেখুন',
            ctaEn: 'Check Stock',
            nav: 'S10',
          }) : ''}
        </div>
      ` : ''}

      <!-- 2. Tactical 2x2 Manager Command Grid -->
      <div class="aq-mgr-grid">
        <button class="aq-mgr-tile" data-nav="S09" type="button">
          <span class="aq-mgr-tile-ico">${icon('feed', 18)}</span>
          <div>
            <div class="aq-mgr-tile-t">${t(state, 'খাদ্য এন্ট্রি', 'Log Feed')}</div>
            <div class="aq-mgr-tile-s">${t(state, `আজ ${fNum(state, totalTodayFeed)} কেজি`, `${totalTodayFeed} kg today`)}</div>
          </div>
        </button>
        <button class="aq-mgr-tile" data-nav="S11" type="button">
          <span class="aq-mgr-tile-ico">${icon('droplet', 18)}</span>
          <div>
            <div class="aq-mgr-tile-t">${t(state, 'পানি পরীক্ষা', 'Water Test')}</div>
            <div class="aq-mgr-tile-s">${t(state, 'DO / pH / তাপ', 'DO / pH / Temp')}</div>
          </div>
        </button>
        <button class="aq-mgr-tile" data-nav="S12" type="button">
          <span class="aq-mgr-tile-ico is-warn">${icon('alert', 18)}</span>
          <div>
            <div class="aq-mgr-tile-t">${t(state, 'স্বাস্থ্য ও মৃত্যুহার', 'Mortality Log')}</div>
            <div class="aq-mgr-tile-s">${t(state, 'সতর্ক লক্ষণ', 'Symptoms & Note')}</div>
          </div>
        </button>
        <button class="aq-mgr-tile" data-nav="S21" type="button">
          <span class="aq-mgr-tile-ico">${icon('check', 18)}</span>
          <div>
            <div class="aq-mgr-tile-t">${t(state, 'কর্মী কাজ বণ্টন', 'Assign Tasks')}</div>
            <div class="aq-mgr-tile-s">${t(state, `${fNum(state, pendingApprovals)} অনুমোদন`, `${pendingApprovals} approvals`)}</div>
          </div>
        </button>
      </div>

      <!-- 3. Pond Telemetry Inspection Strip -->
      <div class="dash-sec-hdr">
        <span class="dash-sec-title">${t(state, 'পুকুরভিত্তিক পানির ও খাদ্য অবস্থা', 'Pond Telemetry Matrix')}</span>
        <button class="pb-link-btn" style="padding:2px 6px;min-height:30px;" data-nav="S06A" type="button">${t(state, 'তালিকা', 'List')}</button>
      </div>
      ${renderAquaticPondHabitatRail(state, farmPonds)}

      <!-- 4. Interactive Pending Field Queue -->
      <div class="dash-sec-hdr">
        <span class="dash-sec-title">${t(state, 'দৈনিক কাজের তালিকা ও কর্মী অগ্রগতি', 'Team Field Queue')}</span>
        <button class="pb-link-btn" style="padding:2px 6px;min-height:30px;" data-nav="S22" type="button">${t(state, `অনুমোদন (${fNum(state, pendingApprovals)})`, `Approvals (${pendingApprovals})`)}</button>
      </div>
      <div>
        ${state.tasks.map((tk) => `
          <div class="pb-list-item">
            <div class="pb-list-left">
              <button class="pb-icon-btn" style="width:42px;height:42px;min-width:42px;background:${tk.completed ? 'var(--pb-pale-green)' : '#FFF'};color:${tk.completed ? 'var(--pb-deep-teal)' : 'var(--pb-text-muted)'};" data-action="toggle-task" data-id="${tk.id}" type="button" aria-label="Toggle task">
                ${icon('check', 18)}
              </button>
              <div>
                <div class="pb-list-title" style="${tk.completed ? 'text-decoration:line-through;opacity:0.6;' : ''}">${tk.titleBn}</div>
                <div class="pb-list-sub">${tk.pondBn} · ${tk.assigneeBn} · ${tk.dueBn}</div>
              </div>
            </div>
            <span class="pb-badge ${tk.completed ? 'positive' : 'warning'}">${tk.completed ? t(state, 'সম্পন্ন', 'Done') : t(state, 'বাকি', 'Pending')}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

export function renderWorkerHome(state, farm) {
  const myTasks = state.tasks.filter((tk) => tk.assigneeBn === 'রাশেদুল ইসলাম');
  const nextTask = myTasks.find((tk) => !tk.completed) || myTasks[0];
  const assignedIds = state.workerAssignedPondIds || ['pond-1', 'pond-3'];
  const assignedPonds = state.ponds.filter((p) => assignedIds.includes(p.id));
  const doneCount = myTasks.filter((tk) => tk.completed).length;

  const workerStatusStrip = `
    <div class="aq-hero-stage is-worker">
      <div class="aq-worker-hero-left">
        <div class="aq-worker-hero-pill">${t(state, `${fNum(state, assignedPonds.length)}টি নির্ধারিত পুকুর`, `${assignedPonds.length} Assigned Ponds`)}</div>
        <div class="aq-worker-hero-done">${t(state, `আজ সম্পন্ন: ${fNum(state, doneCount)}/${fNum(state, myTasks.length)} কাজ`, `Done today: ${doneCount}/${myTasks.length}`)}</div>
        <div class="aq-worker-hero-due">${t(state, `পরবর্তী: ${nextTask.pondBn} · ${nextTask.dueBn}`, `Next: ${nextTask.pondBn}`)}</div>
      </div>
    </div>
  `;

  return `
    ${renderAquaticCanopyHeader(state, {
      tone: 'worker',
      farmNameBn: 'সুপ্রভাত, রাশেদুল',
      farmNameEn: 'Good Morning, Rashedul',
      subtitleBn: `${farm.nameBn} · মাঠ কর্মী`,
      subtitleEn: `${farm.nameEn} · Field Worker`,
      showFarmSwitcher: false,
      artSrc: 'assets/illustrations/dashboard/worker-feeding.webp',
      extraHeroHtml: workerStatusStrip,
    })}

    <div class="aq-canvas">
      <!-- 1. Primary Action Focus Card (Zero Financials, Zero Complex Charts) -->
      <section class="aq-worker-ripple" aria-label="${t(state, 'পরবর্তী নির্ধারিত কাজ', 'Next Assigned Task')}">
        <svg width="126" height="126" viewBox="0 0 126 126" fill="none" style="position:absolute;right:-20px;top:-22px;opacity:0.16;pointer-events:none;" aria-hidden="true">
          <circle cx="75" cy="48" r="24" stroke="#FFFFFF" stroke-width="1.5"/>
          <circle cx="75" cy="48" r="40" stroke="#FFFFFF" stroke-width="1.2" stroke-dasharray="4 4"/>
          <circle cx="75" cy="48" r="56" stroke="#D99C2B" stroke-width="1.2"/>
        </svg>
        <div class="aq-worker-task-kicker">
          ${t(state, `এখনকার কাজ · ${nextTask.pondBn} · ${nextTask.dueBn}`, `Current Task · ${nextTask.pondBn} · ${nextTask.dueBn}`)}
        </div>
        <div class="aq-worker-task-title">${nextTask.titleBn}</div>
        <div class="aq-worker-task-btns">
          <button class="pb-btn aq-worker-cta-primary" data-nav="S09" type="button">
            ${icon('feed', 18)}
            <span>${t(state, 'খাদ্য এন্ট্রি দিন', 'Log Feed Now')}</span>
          </button>
          <button class="pb-btn aq-worker-cta-sec" data-action="toggle-task" data-id="${nextTask.id}" type="button">
            ${icon('check', 18)}
            <span>${nextTask.completed ? t(state, 'সম্পন্ন', 'Done') : t(state, 'শেষ', 'Done')}</span>
          </button>
        </div>
      </section>

      <!-- 2. Assigned Pond Habitat Tiles -->
      <div class="dash-sec-hdr" style="margin-top:0;border-bottom:none;padding-bottom:2px;">
        <span class="dash-sec-title">${t(state, 'আপনার নির্ধারিত পুকুর', 'Your Assigned Ponds')}</span>
      </div>
      ${renderAquaticPondHabitatRail(state, assignedPonds)}

      <!-- 3. Large Unmistakable Field Actions -->
      <div class="aq-worker-actions">
        <button class="aq-worker-big-btn" data-nav="S12" type="button">
          <span class="aq-worker-big-ico is-err">${icon('alert', 20)}</span>
          <div style="text-align:left;">
            <div class="aq-worker-big-t">${t(state, 'মাছের সমস্যা জানান', 'Report Fish Issue')}</div>
            <div class="aq-worker-big-s">${t(state, 'অস্বাভাবিক সাঁতার বা মরা মাছ দেখলে জানান', 'Log unusual swimming or dead fish')}</div>
          </div>
          ${icon('chevronRight', 18)}
        </button>
        <button class="aq-worker-big-btn" data-nav="S11" type="button">
          <span class="aq-worker-big-ico">${icon('droplet', 20)}</span>
          <div style="text-align:left;">
            <div class="aq-worker-big-t">${t(state, 'পানি পর্যবেক্ষণ লিখুন', 'Submit Water Observation')}</div>
            <div class="aq-worker-big-s">${t(state, 'পানির রঙ, তাপমাত্রা বা অক্সিজেন রিডিং', 'Water colour, temperature or DO reading')}</div>
          </div>
          ${icon('chevronRight', 18)}
        </button>
      </div>

      <!-- 4. Clear Supervisor Instruction -->
      <div class="dash-alert-list">
        ${renderTieredAlert(state, {
          tier: 'routine',
          whatBn: 'ম্যানেজারের নির্দেশনা',
          whatEn: 'Supervisor Instruction',
          whyBn: 'বিকালের খাবার দেওয়ার আগে পুকুর ০১-এ মাছের সাঁতার দেখে নিন এবং কোনো মরা মাছ দেখলে ছবি তুলে রাখুন।',
          whyEn: 'Observe surface swimming before afternoon feeding.',
          ctaBn: 'সব কাজ দেখুন',
          ctaEn: 'View All Tasks',
          nav: 'S21',
        })}
      </div>

      <!-- 5. Recent Submitted Records -->
      <div class="dash-sec-hdr">
        <span class="dash-sec-title">${t(state, 'আপনার পাঠানো সর্বশেষ তথ্য', 'Recent Submissions')}</span>
      </div>
      <div class="dash-timeline">
        ${state.feedLogs.slice(0, 2).map((fl) => {
          const pond = state.ponds.find((p) => p.id === fl.pondId);
          return `
            <div class="dash-timeline-item" data-nav="S25">
              <span class="dash-timeline-dot" aria-hidden="true"></span>
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong style="font-size:13.5px;color:var(--pb-forest-text);">${fNum(state, fl.qtyKg)} ${t(state, 'কেজি খাদ্য', 'kg feed')} · ${pond ? pond.nameBn : 'পুকুর ০১'}</strong>
                <span class="pb-badge positive">${t(state, 'সংরক্ষিত', 'Saved')}</span>
              </div>
              <div style="font-size:12px;color:var(--pb-text-secondary);margin-top:2px;">${fl.timeBn} · ${fl.feedNameBn}</div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

export function renderAccountantHome(state, farm) {
  const fin = calcFinancialSummary({ sales: state.sales, expenses: state.expenses, feedLogs: state.feedLogs });
  const activeExpenses = state.expenses.filter((e) => !e.voided);
  const totalExpenseShown = activeExpenses.reduce((s, x) => s + Number(x.amount || 0), 0);
  const paidExpenseTotal = activeExpenses
    .filter((e) => e.statusTone === 'positive' || e.paymentStatus === 'paid')
    .reduce((s, x) => s + Number(x.amount || 0), 0);
  const unpaidExpenseTotal = Math.max(0, totalExpenseShown - paidExpenseTotal);
  const paidExpPct = totalExpenseShown > 0 ? Math.round((paidExpenseTotal / totalExpenseShown) * 100) : 100;

  const estProfit = fin.totalRevenue - totalExpenseShown;
  const collectedPct = fin.totalRevenue > 0 ? Math.round((fin.cashReceived / fin.totalRevenue) * 100) : 0;
  const receivablePct = Math.max(0, 100 - collectedPct);
  const pendingApprovals = state.approvals.filter((a) => a.status === 'pending').length;
  const openSale = state.sales.find((s) => Number(s.due || 0) > 0);

  const acctHeroStats = `
    <div class="aq-hero-stage is-accountant">
      <div class="aq-acct-hero-left">
        <div class="aq-kicker-tag">
          <span class="aq-kicker-dot" aria-hidden="true"></span>
          <span>${t(state, 'হাতে নগদ আদায় (নমুনা)', 'Cash Received')}</span>
        </div>
        <div class="aq-acct-hero-amount">${fMoney(state, fin.cashReceived)}</div>
        <div class="aq-acct-hero-sub">
          ${t(state, `বিক্রি ${fMoney(state, fin.totalRevenue)} · ${fNum(state, collectedPct)}% আদায়`, `Revenue ${fMoney(state, fin.totalRevenue)} · ${collectedPct}%`)}
        </div>
      </div>
    </div>
  `;

  return `
    ${renderAquaticCanopyHeader(state, {
      tone: 'accountant',
      farmNameBn: farm.nameBn,
      farmNameEn: farm.nameEn,
      subtitleBn: 'আর্থিক হিসাব ও খাতা · সালমা আক্তার',
      subtitleEn: 'Financial Treasury · Salma Akter',
      artSrc: 'assets/illustrations/dashboard/accountant-harvest.webp',
      extraHeroHtml: acctHeroStats,
    })}

    <div class="aq-canvas">
      <!-- 1. Reconciliation Breakdown Bars (Cash vs Revenue & Paid vs Due) -->
      <section class="aq-acct-hero" aria-label="${t(state, 'নগদ আদায় ও বিক্রির হিসাব', 'Cash vs Revenue Reconciliation')}">

        <!-- Stacked Cashflow & Settlement Reconciliation Bars -->
        <div class="aq-recon-panel">
          <div class="aq-recon-row">
            <div class="aq-recon-lbl">
              <span>${t(state, 'বিক্রি আদায় অবস্থা', 'Sales Collection')}</span>
              <strong>${fNum(state, collectedPct)}% ${t(state, 'আদায়', 'paid')}</strong>
            </div>
            <div class="aq-split-track">
              <div class="aq-split-seg is-cash" style="width:${collectedPct}%;"></div>
              <div class="aq-split-seg is-due" style="width:${receivablePct}%;"></div>
            </div>
          </div>
          <div class="aq-recon-row">
            <div class="aq-recon-lbl">
              <span>${t(state, 'খরচ পরিশোধ অবস্থা', 'Expense Settlement')}</span>
              <strong>${fMoney(state, paidExpenseTotal)} / ${fMoney(state, totalExpenseShown)}</strong>
            </div>
            <div class="aq-split-track">
              <div class="aq-split-seg is-cash" style="width:${paidExpPct}%;"></div>
              <div class="aq-split-seg is-payable" style="width:${Math.max(0, 100 - paidExpPct)}%;"></div>
            </div>
          </div>
        </div>

        <div class="aq-ledger-trio" style="margin-top:12px;">
          <div class="aq-ledger-col" data-nav="S16" style="cursor:pointer;">
            <div class="aq-ledger-lbl">${t(state, 'ক্রেতা বকেয়া', 'Receivables')}</div>
            <div class="aq-ledger-val" style="color:var(--pb-warn);">${fMoney(state, fin.totalReceivable)}</div>
          </div>
          <div class="aq-ledger-col" data-nav="S14" style="cursor:pointer;">
            <div class="aq-ledger-lbl">${t(state, 'পরিশোধ বাকি', 'Payables')}</div>
            <div class="aq-ledger-val" style="color:var(--pb-error);">${fMoney(state, unpaidExpenseTotal)}</div>
          </div>
          <div class="aq-ledger-col" data-nav="S17" style="cursor:pointer;">
            <div class="aq-ledger-lbl">${t(state, 'আনুমানিক লাভ', 'Est. Profit')}</div>
            <div class="aq-ledger-val" style="color:var(--pb-deep-teal);">${fMoney(state, estProfit)}</div>
          </div>
        </div>
      </section>

      <!-- 2. Accountant 2x2 Precision Ledger Actions -->
      <div class="aq-mgr-grid">
        <button class="aq-mgr-tile" data-nav="S14" type="button">
          <span class="aq-mgr-tile-ico">${icon('wallet', 18)}</span>
          <div>
            <div class="aq-mgr-tile-t">${t(state, 'খরচ লিখুন', 'Add Expense')}</div>
            <div class="aq-mgr-tile-s">${t(state, `মোট ${fMoney(state, totalExpenseShown)}`, `Total ${fMoney(state, totalExpenseShown)}`)}</div>
          </div>
        </button>
        <button class="aq-mgr-tile" data-nav="S15" type="button">
          <span class="aq-mgr-tile-ico">${icon('scale', 18)}</span>
          <div>
            <div class="aq-mgr-tile-t">${t(state, 'বিক্রি এন্ট্রি', 'Record Sale')}</div>
            <div class="aq-mgr-tile-s">${t(state, 'আহরণ ও দর', 'Harvest & Rate')}</div>
          </div>
        </button>
        <button class="aq-mgr-tile" data-nav="S16" type="button">
          <span class="aq-mgr-tile-ico">${icon('check', 18)}</span>
          <div>
            <div class="aq-mgr-tile-t">${t(state, 'পেমেন্ট গ্রহণ', 'Collection')}</div>
            <div class="aq-mgr-tile-s">${t(state, `বাকি ${fMoney(state, fin.totalReceivable)}`, `Due ${fMoney(state, fin.totalReceivable)}`)}</div>
          </div>
        </button>
        <button class="aq-mgr-tile" data-nav="S22" type="button">
          <span class="aq-mgr-tile-ico is-warn">${icon('report', 18)}</span>
          <div>
            <div class="aq-mgr-tile-t">${t(state, 'অনুমোদন ও বিল', 'Pending Bills')}</div>
            <div class="aq-mgr-tile-s">${t(state, `${fNum(state, pendingApprovals)}টি অপেক্ষমাণ`, `${pendingApprovals} waiting`)}</div>
          </div>
        </button>
      </div>

      <!-- 3. Open Buyer Receivable Alert -->
      ${openSale ? `
        <div class="dash-alert-list">
          ${renderTieredAlert(state, {
            tier: 'warning',
            whatBn: `বকেয়া আদায় বাকি: ${openSale.buyerBn} (${fMoney(state, openSale.due)})`,
            whatEn: `Receivable Due: ${openSale.buyerBn} (${fMoney(state, openSale.due)})`,
            whyBn: `মোট ${fMoney(state, openSale.netTotal)} বিক্রয়ের মধ্যে ${fMoney(state, openSale.received)} নগদ আদায় হয়েছে (${openSale.dateBn})।`,
            whyEn: `${fMoney(state, openSale.received)} collected out of ${fMoney(state, openSale.netTotal)}.`,
            ctaBn: 'পেমেন্ট জমা লিখুন',
            ctaEn: 'Record Payment',
            nav: 'S16',
          })}
        </div>
      ` : ''}

      <!-- 4. Audit-Safe Expense Ledger Stream -->
      <div class="dash-sec-hdr" style="margin-top:4px;">
        <span class="dash-sec-title">${t(state, 'সাম্প্রতিক লেনদেন খাতা', 'Recent Expense Ledger')}</span>
        <button class="pb-link-btn" style="padding:2px 6px;min-height:30px;" data-nav="S14" type="button">${t(state, 'সব খাতা', 'Full Ledger')}</button>
      </div>
      <div>
        ${state.expenses.slice(0, 3).map((ex) => `
          <div class="pb-list-item is-clickable" data-nav="S14">
            <div>
              <div class="pb-list-title">${ex.categoryBn}</div>
              <div class="pb-list-sub">${ex.dateBn} · ${ex.supplierBn}</div>
            </div>
            <div class="pb-list-right">
              <div style="font-weight:700;color:var(--pb-forest-text);">${fMoney(state, ex.amount)}</div>
              <span class="pb-badge ${ex.statusTone}">${ex.statusBn}</span>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
