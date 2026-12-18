/**
 * Batch 3 Screens: S18 — S29
 * Team, Invitations, Permissions, Tasks, Approvals, Activity, Notifications,
 * Sync Center, Profile, Language/Units, Backup/Subscription, Help/Privacy/Delete
 */

import { icon } from './icons.js';
import { SYNC_STATES, PERSONAS, formatBDT } from './data.js';
import { t, renderTopBar, renderSyncPill } from './components.js';

export function renderS18(state) {
  return `
    ${renderTopBar(state, {
      titleBn: 'খামার সদস্য ব্যবস্থাপনা',
      titleEn: 'Farm Members',
      backScreen: 'S26',
      rightAction: `<button class="pb-btn pb-btn-soft pb-btn-sm" data-nav="S19" type="button">+ ${t(state, 'আমন্ত্রণ', 'Invite')}</button>`,
    })}
    <div class="screen-pad">
      <div class="pb-card">
        ${state.team.map((m) => `
          <div class="pb-list-item is-clickable" data-nav="S20">
            <div class="pb-list-left">
              <div class="pb-list-icon">${icon('users', 18)}</div>
              <div>
                <div class="pb-list-title">${m.nameBn}</div>
                <div class="pb-list-sub">${m.roleBn} · ${m.pondsBn}</div>
              </div>
            </div>
            <div class="pb-list-right">
              <span class="pb-badge ${m.roleKey === 'owner' ? 'positive' : 'neutral'}">${m.statusBn}</span>
              <div style="font-size:11px;color:var(--pb-text-secondary);margin-top:3px;" class="num">${m.phone}</div>
            </div>
          </div>
        `).join('')}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button class="pb-btn pb-btn-primary pb-btn-sm" style="min-height:48px;" data-nav="S19" type="button">${t(state, 'নতুন কর্মী আমন্ত্রণ', 'Invite Member')}</button>
        <button class="pb-btn pb-btn-secondary pb-btn-sm" style="min-height:48px;" data-nav="S20" type="button">${t(state, 'অনুমতি সেটিংস', 'Permissions')}</button>
      </div>
    </div>
  `;
}

export function renderS19(state) {
  return `
    ${renderTopBar(state, { titleBn: 'কর্মী ও ম্যানেজার আমন্ত্রণ', titleEn: 'Invite Team Member', backScreen: 'S18' })}
    <div class="screen-pad">
      <div class="pb-card">
        <div class="pb-field">
          <label class="pb-label"><span>${t(state, 'কর্মীর নাম', 'Member Name')} <span class="pb-req">*</span></span></label>
          <input class="pb-input" value="সোহেল রানা" />
        </div>
        <div class="pb-field">
          <label class="pb-label"><span>${t(state, 'মোবাইল নম্বর', 'Mobile Number')} <span class="pb-req">*</span></span></label>
          <input class="pb-input num" type="tel" value="01755-112233" />
        </div>
        <div class="pb-field">
          <label class="pb-label"><span>${t(state, 'পদবি নির্বাচন করুন', 'Assign Role')}</span></label>
          <div class="chip-row" style="margin-bottom:4px;">
            <button class="pb-chip" type="button">ম্যানেজার</button>
            <button class="pb-chip is-selected" type="button">পুকুর কর্মী</button>
            <button class="pb-chip" type="button">হিসাবরক্ষক</button>
          </div>
          <div class="pb-help">${t(state, 'পুকুর কর্মী কেবল নির্ধারিত পুকুরের খাদ্য ও মৃত্যুহার লিখতে পারবেন—আর্থিক হিসাব দেখবেন না।', 'Workers only see assigned ponds & tasks—financial totals stay hidden.')}</div>
        </div>

        <div class="pb-field">
          <label class="pb-label"><span>${t(state, 'দায়িত্বপ্রাপ্ত পুকুর', 'Assign Ponds')}</span></label>
          <div class="chip-row" style="flex-wrap:wrap;overflow:visible;">
            <button class="pb-chip is-selected" type="button">পুকুর ০১</button>
            <button class="pb-chip" type="button">পুকুর ০২</button>
            <button class="pb-chip is-selected" type="button">পুকুর ০৩</button>
            <button class="pb-chip" type="button">পুকুর ০৪</button>
          </div>
        </div>

        <button class="pb-btn pb-btn-primary" data-action="toast" data-msg="${t(state, 'এসএমএস ও অ্যাপ আমন্ত্রণ পাঠানো হয়েছে', 'Invitation queued and SMS ready')}" type="button">
          ${icon('check', 18)}
          <span>${t(state, 'আমন্ত্রণ পাঠান', 'Send Invitation')}</span>
        </button>
      </div>
    </div>
  `;
}

export function renderS20(state) {
  const perms = [
    { labelBn: 'দৈনিক খাদ্য ও মৃত্যুহার এন্ট্রি', owner: true, mgr: true, worker: true, acc: false },
    { labelBn: 'পানির গুণমান ও বৃদ্ধি পরিমাপ', owner: true, mgr: true, worker: false, acc: false },
    { labelBn: 'খরচ, বিক্রি ও বকেয়া হিসাব দেখা', owner: true, mgr: false, worker: false, acc: true },
    { labelBn: 'কর্মী কাজ ও খরচ অনুমোদন', owner: true, mgr: true, worker: false, acc: false },
    { labelBn: 'খামার ও সদস্য ব্যবস্থাপনা', owner: true, mgr: false, worker: false, acc: false },
  ];

  return `
    ${renderTopBar(state, { titleBn: 'পদ ও অনুমতি ব্যবস্থাপনা', titleEn: 'Roles & Permissions', backScreen: 'S18' })}
    <div class="screen-pad">
      <div class="pb-alert info">
        <div>${icon('shield', 18)}</div>
        <div class="pb-alert-body">${t(state, 'কর্মী ও ম্যানেজারের জন্য আর্থিক তথ্য গোপন রাখার ডিফল্ট নিরাপত্তা সক্রিয় রয়েছে।', 'Financial privacy is enforced by default for Workers and Managers.')}</div>
      </div>

      <div class="pb-card">
        <div style="font-size:14.5px;font-weight:700;margin-bottom:10px;">${t(state, 'ভূমিকা অনুযায়ী অনুমতি ম্যাট্রিক্স', 'Permission Matrix')}</div>
        <table class="chart-table">
          <thead>
            <tr>
              <th>${t(state, 'কার্যক্রম', 'Capability')}</th>
              <th style="text-align:center;">মালিক</th>
              <th style="text-align:center;">ম্যানেজার</th>
              <th style="text-align:center;">কর্মী</th>
              <th style="text-align:center;">হিসাব</th>
            </tr>
          </thead>
          <tbody>
            ${perms.map((p) => `
              <tr>
                <td>${p.labelBn}</td>
                <td style="text-align:center;color:${p.owner ? 'var(--pb-deep-teal)' : 'var(--pb-text-muted)'};font-weight:700;">${p.owner ? '✓' : '—'}</td>
                <td style="text-align:center;color:${p.mgr ? 'var(--pb-deep-teal)' : 'var(--pb-text-muted)'};font-weight:700;">${p.mgr ? '✓' : '—'}</td>
                <td style="text-align:center;color:${p.worker ? 'var(--pb-deep-teal)' : 'var(--pb-text-muted)'};font-weight:700;">${p.worker ? '✓' : '—'}</td>
                <td style="text-align:center;color:${p.acc ? 'var(--pb-deep-teal)' : 'var(--pb-text-muted)'};font-weight:700;">${p.acc ? '✓' : '—'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderS21(state) {
  return `
    ${renderTopBar(state, {
      titleBn: 'দৈনিক কাজ ও সম্পন্নকরণ',
      titleEn: 'Tasks & Completion',
      backScreen: 'S04',
      rightAction: state.persona !== 'worker' ? `<button class="pb-btn pb-btn-soft pb-btn-sm" data-action="toast" data-msg="${t(state, 'নতুন কাজ নির্ধারণ ডায়ালগ', 'Assign new pond task')}" type="button">+ ${t(state, 'নতুন কাজ', 'Assign')}</button>` : '',
    })}
    <div class="screen-pad">
      <div class="pb-card">
        ${state.tasks.map((tk) => `
          <div class="pb-list-item">
            <div class="pb-list-left">
              <button class="pb-icon-btn" style="width:38px;height:38px;min-width:38px;background:${tk.completed ? 'var(--pb-pale-green)' : '#FFF'};color:${tk.completed ? 'var(--pb-deep-teal)' : 'var(--pb-text-muted)'};" data-action="toggle-task" data-id="${tk.id}" type="button" aria-label="Toggle task">
                ${icon('check', 18)}
              </button>
              <div>
                <div class="pb-list-title" style="${tk.completed ? 'text-decoration:line-through;opacity:0.65;' : ''}">${tk.titleBn}</div>
                <div class="pb-list-sub">${tk.pondBn} · ${tk.assigneeBn} · ${tk.dueBn}</div>
              </div>
            </div>
            <button class="pb-btn pb-btn-soft pb-btn-sm" data-nav="S09" type="button">${t(state, 'এন্ট্রি', 'Log')}</button>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

export function renderS22(state) {
  const persona = PERSONAS[state.persona];
  return `
    ${renderTopBar(state, { titleBn: 'অনুমোদন অনুরোধ', titleEn: 'Approval Requests', backScreen: 'S26' })}
    <div class="screen-pad">
      ${state.approvals.map((ap) => `
        <div class="pb-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <div>
              <div style="font-size:15px;font-weight:700;color:var(--pb-forest-text);">${ap.titleBn}</div>
              <div style="font-size:12.5px;color:var(--pb-text-secondary);margin-top:2px;">${ap.requesterBn} · ${ap.dateBn}</div>
            </div>
            <span class="pb-badge ${ap.status === 'approved' ? 'positive' : ap.status === 'rejected' ? 'danger' : 'warning'}">
              ${ap.status === 'approved' ? t(state, 'অনুমোদিত', 'Approved') : ap.status === 'rejected' ? t(state, 'বাতিল', 'Rejected') : t(state, 'অপেক্ষমাণ', 'Pending')}
            </span>
          </div>
          ${persona.canSeeFinance ? `<div class="num" style="font-size:18px;font-weight:700;margin-top:8px;">${formatBDT(ap.amount)}</div>` : ''}
          ${ap.status === 'pending' && persona.canApprove ? `
            <div style="display:flex;gap:8px;margin-top:12px;">
              <button class="pb-btn pb-btn-primary pb-btn-sm" style="flex:1;min-height:44px;" data-action="resolve-approval" data-id="${ap.id}" data-status="approved" type="button">${t(state, 'অনুমোদন দিন', 'Approve')}</button>
              <button class="pb-btn pb-btn-danger pb-btn-sm" style="flex:1;min-height:44px;" data-action="resolve-approval" data-id="${ap.id}" data-status="rejected" type="button">${t(state, 'প্রত্যাখ্যান', 'Decline')}</button>
            </div>
          ` : ''}
        </div>
      `).join('')}
    </div>
  `;
}

export function renderS23(state) {
  const logs = [
    { icon: 'feed', title: 'পুকুর ০১: ২০ কেজি মেগা ফ্লোটিং ফিড', meta: 'রাশেদুল ইসলাম · আজ সকাল ৭:৩০', badge: 'লোকাল → সিঙ্কড', tone: 'positive' },
    { icon: 'droplet', title: 'পুকুর ০২: পানির অক্সিজেন ৩.৯ mg/L রেকর্ড', meta: 'করিম উদ্দিন · গতকাল বিকাল ৩:৩০', badge: 'সতর্কতা', tone: 'warning' },
    { icon: 'wallet', title: 'খরচ ৳১২,৫০০ (চুন ও পরিচর্যা)', meta: 'সালমা আক্তার · ১২ ডিসে ২০২৬', badge: 'অডিট লগড', tone: 'neutral' },
    { icon: 'scale', title: 'আংশিক আহরণ ৯৮০ কেজি পাঙ্গাস', meta: 'আতিকুর রহমান · ১৪ ডিসে ২০২৬', badge: 'সিঙ্ক সম্পন্ন', tone: 'positive' },
  ];
  return `
    ${renderTopBar(state, { titleBn: 'কার্যক্রমের ইতিহাস', titleEn: 'Activity History', backScreen: 'S04' })}
    <div class="screen-pad">
      <div class="pb-card">
        ${logs.map((l) => `
          <div class="pb-list-item">
            <div class="pb-list-left">
              <div class="pb-list-icon">${icon(l.icon, 18)}</div>
              <div>
                <div class="pb-list-title">${l.title}</div>
                <div class="pb-list-sub">${l.meta}</div>
              </div>
            </div>
            <span class="pb-badge ${l.tone}">${l.badge}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

export function renderS24(state) {
  return `
    ${renderTopBar(state, { titleBn: 'বিজ্ঞপ্তি কেন্দ্র', titleEn: 'Notification Center', backScreen: 'S04' })}
    <div class="screen-pad">
      <div class="dash-alert-list">
        ${state.notifications.map((n) => `
          <div class="dash-alert-row ${n.tone === 'warning' ? 'tier-warning' : 'tier-routine'}">
            <div style="flex:1;">
              <div class="dash-alert-what">${n.titleBn}</div>
              <div class="dash-alert-why">${n.bodyBn}</div>
              <div style="font-size:11px;color:var(--pb-text-secondary);margin-top:4px;">${n.timeBn}</div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

export function renderS25(state) {
  const cur = SYNC_STATES[state.syncState] || SYNC_STATES.synced;
  return `
    ${renderTopBar(state, { titleBn: 'সিঙ্ক ও অফলাইন কেন্দ্র', titleEn: 'Sync & Offline Center', backScreen: 'S26', showSync: false })}
    <div class="screen-pad">
      <div class="pb-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <div style="font-size:15px;font-weight:700;color:var(--pb-forest-text);">${t(state, 'বর্তমান সিঙ্ক অবস্থা', 'Current Sync State')}</div>
          ${renderSyncPill(state)}
        </div>
        <div style="font-size:13.5px;color:var(--pb-text-secondary);line-height:1.5;margin-bottom:12px;">
          ${t(state, cur.descBn, cur.descEn)}
        </div>
        <div style="display:flex;gap:8px;">
          <button class="pb-btn pb-btn-primary pb-btn-sm" style="flex:1;min-height:46px;" data-action="set-sync" data-sync="synced" type="button">
            ${icon('sync', 16)}
            <span>${t(state, 'এখনই সিঙ্ক করুন', 'Sync Now')}</span>
          </button>
          <button class="pb-btn pb-btn-secondary pb-btn-sm" style="flex:1;min-height:46px;" data-action="set-sync" data-sync="offline" type="button">
            ${icon('cloudOff', 16)}
            <span>${t(state, 'অফলাইন পরীক্ষা', 'Test Offline')}</span>
          </button>
        </div>
      </div>

      ${state.syncState === 'conflict' ? `
        <div class="pb-alert danger">
          <div>${icon('alert', 19)}</div>
          <div>
            <div class="pb-alert-title">${t(state, 'কনফ্লিক্ট সমাধান প্রয়োজন: পুকুর ০১ খাদ্য', 'Conflict: Pond 01 Feed Entry')}</div>
            <div class="pb-alert-body">${t(state, 'আপনার ফোন: ২০ কেজি (১০:৩০) · ম্যানেজার: ২২ কেজি (১০:৩২)। কোনটি সঠিক?', 'This device: 20 kg · Manager device: 22 kg. Choose record to keep:')}</div>
            <div style="display:flex;gap:8px;margin-top:8px;">
              <button class="pb-btn pb-btn-primary pb-btn-sm" data-action="set-sync" data-sync="synced" type="button">${t(state, '২০ কেজি রাখুন', 'Keep 20 kg')}</button>
              <button class="pb-btn pb-btn-secondary pb-btn-sm" data-action="set-sync" data-sync="synced" type="button">${t(state, '২২ কেজি রাখুন', 'Keep 22 kg')}</button>
            </div>
          </div>
        </div>
      ` : ''}

      <div class="pb-section-header">
        <div class="pb-section-title">${t(state, 'সব ৭টি সিঙ্ক অবস্থার প্রিভিউ', 'Inspect All 7 Sync States')}</div>
      </div>
      <div class="pb-card">
        <div class="chip-row" style="flex-wrap:wrap;overflow:visible;margin:0;padding:0;">
          ${Object.values(SYNC_STATES).map((s) => `
            <button class="pb-chip ${state.syncState === s.key ? 'is-selected' : ''}" data-action="set-sync" data-sync="${s.key}" type="button">
              ${t(state, s.bn, s.en)}
            </button>
          `).join('')}
        </div>
      </div>

      <button class="pb-btn pb-btn-secondary" data-action="reset-demo" type="button">
        ${t(state, 'নমুনা তথ্য পূর্বাবস্থায় ফেরান (Reset Demo)', 'Reset Demo State')}
      </button>
    </div>
  `;
}

export function renderS26(state) {
  const persona = PERSONAS[state.persona];
  const rows = [
    { icon: 'users', titleBn: 'খামার সদস্য ও অনুমতি', subBn: '৪ জন সক্রিয় সদস্য', nav: 'S18' },
    { icon: 'check', titleBn: 'অনুমোদন অনুরোধ', subBn: '২টি অনুরোধ অপেক্ষমাণ', nav: 'S22' },
    { icon: 'sync', titleBn: 'সিঙ্ক ও অফলাইন কেন্দ্র', subBn: SYNC_STATES[state.syncState].bn, nav: 'S25' },
    { icon: 'settings', titleBn: 'ভাষা ও পরিমাপ একক', subBn: 'বাংলা · শতাংশ · কেজি · ৳', nav: 'S27' },
    { icon: 'shield', titleBn: 'ক্লাউড ব্যাকআপ ও প্ল্যান', subBn: 'খামার প্রো · সর্বশেষ ব্যাকআপ আজ', nav: 'S28' },
    { icon: 'phone', titleBn: 'সহায়তা, গোপনীয়তা ও অ্যাকাউন্ট', subBn: 'হেল্পলাইন · প্রাইভেসি নীতি', nav: 'S29' },
  ];

  return `
    ${renderTopBar(state, { titleBn: 'প্রোফাইল ও সেটিংস', titleEn: 'Profile & Settings' })}
    <div class="screen-pad">
      <div class="pb-card" style="display:flex;align-items:center;gap:14px;">
        <div style="width:52px;height:52px;border-radius:16px;background:var(--pb-pale-green);color:var(--pb-deep-teal);display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:700;">
          ${persona.nameBn.slice(0, 1)}
        </div>
        <div style="flex:1;">
          <div style="font-size:17px;font-weight:700;color:var(--pb-forest-text);">${persona.nameBn}</div>
          <div style="font-size:13px;color:var(--pb-text-secondary);">${persona.roleBn} · রহমান ফিশ ফার্ম</div>
        </div>
        <span class="pb-badge positive">${persona.roleEn}</span>
      </div>

      <div class="pb-card">
        ${rows.map((r) => `
          <div class="pb-list-item is-clickable" data-nav="${r.nav}">
            <div class="pb-list-left">
              <div class="pb-list-icon">${icon(r.icon, 18)}</div>
              <div>
                <div class="pb-list-title">${r.titleBn}</div>
                <div class="pb-list-sub">${r.subBn}</div>
              </div>
            </div>
            <div style="color:var(--pb-text-muted);">${icon('chevronRight', 18)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

export function renderS27(state) {
  return `
    ${renderTopBar(state, { titleBn: 'ভাষা ও পরিমাপ একক', titleEn: 'Language & Unit Preferences', backScreen: 'S26' })}
    <div class="screen-pad">
      <div class="pb-card">
        <div class="pb-field">
          <label class="pb-label"><span>${t(state, 'অ্যাপের ভাষা', 'App Language')}</span></label>
          <div class="pb-segmented" style="grid-template-columns:1fr 1fr;margin-bottom:0;">
            <button class="pb-seg-btn ${state.lang === 'bn' ? 'is-active' : ''}" data-action="set-lang" data-lang="bn" type="button">বাংলা (প্রাথমিক)</button>
            <button class="pb-seg-btn ${state.lang === 'en' ? 'is-active' : ''}" data-action="set-lang" data-lang="en" type="button">English</button>
          </div>
        </div>
        <div class="pb-field">
          <label class="pb-label"><span>${t(state, 'পুকুরের আয়তন একক', 'Pond Area Unit')}</span></label>
          <div class="chip-row" style="margin:0;padding:0;">
            <button class="pb-chip is-selected" type="button">শতাংশ (Decimal)</button>
            <button class="pb-chip" type="button">বিঘা</button>
            <button class="pb-chip" type="button">একর</button>
          </div>
        </div>
        <div class="pb-field" style="margin-bottom:14px;">
          <label class="pb-label"><span>${t(state, 'মাছ ও খাদ্যের ওজন একক', 'Weight Unit')}</span></label>
          <div class="chip-row" style="margin:0;padding:0;">
            <button class="pb-chip is-selected" type="button">কেজি (kg)</button>
            <button class="pb-chip" type="button">মণ (৪০ কেজি)</button>
          </div>
        </div>
        <div class="pb-list-item" style="padding-bottom:0;">
          <div>
            <div class="pb-list-title">${t(state, 'দৈনিক খাদ্যের অনুস্মারক', 'Daily Feeding Reminders')}</div>
            <div class="pb-list-sub">${t(state, 'সকাল ৭:০০ ও বিকাল ৪:০০ টায় স্থানীয় নোটিফিকেশন', 'Local notifications at 7 AM & 4 PM')}</div>
          </div>
          <button class="pb-toggle is-on" data-action="toast" data-msg="${t(state, 'অনুস্মারক সেটিংস আপডেট হয়েছে', 'Reminder preference saved')}" type="button" aria-label="Toggle reminders"></button>
        </div>
      </div>
    </div>
  `;
}

export function renderS28(state) {
  return `
    ${renderTopBar(state, { titleBn: 'ক্লাউড ব্যাকআপ ও সাবস্ক্রিপশন', titleEn: 'Backup & Subscription', backScreen: 'S26' })}
    <div class="screen-pad">
      <div class="pb-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <div style="font-size:15px;font-weight:700;">${t(state, 'ক্লাউড ব্যাকআপ', 'Cloud Backup')}</div>
          <span class="pb-badge positive">${t(state, 'সুরক্ষিত', 'Protected')}</span>
        </div>
        <div style="font-size:13px;color:var(--pb-text-secondary);margin-bottom:12px;">
          ${t(state, 'সর্বশেষ সফল ব্যাকআপ: আজ সকাল ১০:৫০ · এনক্রিপ্টেড স্টোরেজ', 'Last successful backup: Today 10:50 AM')}
        </div>
        <button class="pb-btn pb-btn-soft" data-action="toast" data-msg="${t(state, 'লোকাল JSON/PDF ব্যাকআপ ফাইল তৈরি হয়েছে', 'Backup archive exported')}" type="button">
          ${icon('download', 18)}
          <span>${t(state, 'এখনই ব্যাকআপ ডাউনলোড করুন', 'Export Backup Now')}</span>
        </button>
      </div>

      <div class="pb-card is-soft">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:12px;color:var(--pb-text-secondary);">${t(state, 'সক্রিয় প্ল্যান', 'Current Plan')}</div>
            <div style="font-size:18px;font-weight:700;color:var(--pb-forest-text);">খামার প্রো (বাৎসরিক)</div>
          </div>
          <span class="pb-badge" style="background:var(--pb-warm-accent-soft);color:var(--pb-warn);">সক্রিয়</span>
        </div>
        <div style="font-size:12.5px;color:var(--pb-text-secondary);margin-top:8px;">
          ${t(state, 'সকল খামার, ১০টি পর্যন্ত কর্মী অ্যাকাউন্ট ও অফলাইন সিঙ্ক অন্তর্ভুক্ত। নবায়ন: ৩০ জুন ২০২৭।', 'Includes unlimited ponds, 10 team seats, and cloud sync. Renews 30 Jun 2027.')}
        </div>
      </div>
    </div>
  `;
}

export function renderS29(state) {
  return `
    ${renderTopBar(state, { titleBn: 'সহায়তা, গোপনীয়তা ও অ্যাকাউন্ট', titleEn: 'Help, Privacy & Account', backScreen: 'S26' })}
    <div class="screen-pad">
      <div class="pb-card">
        <div style="font-size:15px;font-weight:700;margin-bottom:6px;">${t(state, 'সহায়তা ও যোগাযোগ', 'Help & Support')}</div>
        <div style="font-size:13px;color:var(--pb-text-secondary);line-height:1.5;margin-bottom:12px;">
          ${t(state, 'ব্যবহারে কোনো সমস্যা হলে সকাল ৯টা থেকে রাত ৮টার মধ্যে কথা বলুন।', 'Need assistance? Support available 9 AM – 8 PM BST.')}
        </div>
        <button class="pb-btn pb-btn-soft" data-action="toast" data-msg="${t(state, 'সহায়তা হেল্পলাইন +880 9612-000000', 'Support line ready')}" type="button">
          ${icon('phone', 18)}
          <span class="num">+880 9612-000000</span>
        </button>
      </div>

      <div class="pb-card">
        <div style="font-size:15px;font-weight:700;margin-bottom:6px;">${t(state, 'গোপনীয়তা নীতি (সংক্ষেপ)', 'Privacy Policy Summary')}</div>
        <div style="font-size:13px;color:var(--pb-text-secondary);line-height:1.55;">
          ${t(state, 'আপনার খামারের হিসাব, মাছের তথ্য ও ক্রেতা তালিকা সম্পূর্ণ ব্যক্তিগত। কোনো তৃতীয় পক্ষের সাথে আপনার অনুমতি ছাড়া তথ্য ভাগ করা হয় না।', 'Your farm records and financials belong strictly to you and are never shared without explicit consent.')}
        </div>
      </div>

      <div class="pb-card" style="border-color:var(--pb-err-border);background:var(--pb-err-bg);">
        <div style="font-size:15px;font-weight:700;color:var(--pb-error);margin-bottom:4px;">${t(state, 'অ্যাকাউন্ট মুছে ফেলুন', 'Delete Account')}</div>
        <div style="font-size:12.5px;color:#7C2B25;line-height:1.45;margin-bottom:12px;">
          ${t(state, 'অ্যাকাউন্ট মুছলে ক্লাউডে থাকা সব তথ্য স্থায়ীভাবে মুছে যাবে। আগে রিপোর্ট ব্যাকআপ করে নিন।', 'Deleting your account permanently removes cloud backups. Export reports first.')}
        </div>
        <button class="pb-btn pb-btn-danger" data-action="open-delete-account" type="button">
          ${icon('trash', 18)}
          <span>${t(state, 'অ্যাকাউন্ট মুছে ফেলার অনুরোধ', 'Request Account Deletion')}</span>
        </button>
      </div>
    </div>
  `;
}
