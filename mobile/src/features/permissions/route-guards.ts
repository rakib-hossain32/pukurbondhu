import type { UserRole } from '@/types/domain';
import { getRolePermissionProfile } from './role-permissions';

export type ProtectedRouteKey =
  | 'farms/form'
  | 'farms/context-switcher'
  | 'ponds/form'
  | 'ponds/stocking'
  | 'ponds/[pondId]'
  | 'cycles/setup'
  | 'operations/feeding'
  | 'operations/inventory'
  | 'operations/water-quality'
  | 'operations/mortality'
  | 'operations/growth'
  | 'finance/expenses'
  | 'finance/harvest'
  | 'finance/payments'
  | 'team/members'
  | 'team/invite'
  | 'team/roles'
  | 'team/tasks'
  | 'team/approvals'
  | 'activity'
  | 'notifications'
  | 'sync'
  | 'settings/preferences'
  | 'settings/backup-subscription'
  | 'settings/support-privacy'
  | 'settings/components-preview';

export interface RouteAccessPolicy {
  allowedRoles: readonly UserRole[];
  scopePondRequired?: boolean;
  deniedTitleBn: string;
  deniedDescBn: string;
  deniedTitleEn: string;
  deniedDescEn: string;
}

export const ROUTE_ACCESS_POLICIES: Record<ProtectedRouteKey, RouteAccessPolicy> = {
  'farms/form': {
    allowedRoles: ['owner'],
    deniedTitleBn: 'খামার সম্পাদনার অনুমতি নেই',
    deniedDescBn: 'নতুন খামার তৈরি বা সম্পাদনার অনুমতি শুধুমাত্র খামার মালিকের জন্য নির্ধারিত।',
    deniedTitleEn: 'Farm Management Restricted',
    deniedDescEn: 'Only the Farm Owner can create or modify farms.',
  },
  'farms/context-switcher': {
    allowedRoles: ['owner', 'manager', 'worker', 'accountant'],
    deniedTitleBn: 'অনুমতি সীমিত',
    deniedDescBn: 'কনটেক্সট পরিবর্তন অনুমোদিত নয়।',
    deniedTitleEn: 'Access Restricted',
    deniedDescEn: 'Context switching unavailable.',
  },
  'ponds/form': {
    allowedRoles: ['owner', 'manager'],
    deniedTitleBn: 'পুকুর তৈরি / সম্পাদনা সংরক্ষিত',
    deniedDescBn: 'পুকুর যোগ বা পরিবর্তনের অনুমতি মালিক এবং ম্যানেজারের জন্য নির্ধারিত।',
    deniedTitleEn: 'Pond Configuration Restricted',
    deniedDescEn: 'Only Owners and Managers can create or edit ponds.',
  },
  'ponds/stocking': {
    allowedRoles: ['owner', 'manager'],
    deniedTitleBn: 'পোনা মজুদ ও স্থানান্তর সংরক্ষিত',
    deniedDescBn: 'পোনা মজুদ ও স্থানান্তরের অনুমতি মালিক এবং ম্যানেজারের জন্য নির্ধারিত।',
    deniedTitleEn: 'Stocking & Transfers Restricted',
    deniedDescEn: 'Only Owners and Managers can record fish stocking or pond transfers.',
  },
  'ponds/[pondId]': {
    allowedRoles: ['owner', 'manager', 'worker', 'accountant'],
    scopePondRequired: true,
    deniedTitleBn: 'এই পুকুরটি আপনার তালিকায় নেই',
    deniedDescBn: 'কর্মী অ্যাকাউন্ট থেকে শুধুমাত্র নির্ধারিত পুকুরের তথ্য দেখা যায়।',
    deniedTitleEn: 'Pond Outside Assigned Scope',
    deniedDescEn: 'Workers can only inspect ponds explicitly assigned to them.',
  },
  'cycles/setup': {
    allowedRoles: ['owner', 'manager'],
    deniedTitleBn: 'চাষ চক্র সেটআপ সংরক্ষিত',
    deniedDescBn: 'চাষ চক্র শুরু বা সমাপ্ত করার অনুমতি শুধুমাত্র মালিক ও ম্যানেজারের রয়েছে।',
    deniedTitleEn: 'Cycle Setup Restricted',
    deniedDescEn: 'Only Owners and Managers can configure culture cycles.',
  },
  'operations/feeding': {
    allowedRoles: ['owner', 'manager', 'worker'],
    deniedTitleBn: 'দৈনিক খাদ্য এন্ট্রি সীমিত',
    deniedDescBn: 'হিসাবরক্ষক অ্যাকাউন্ট থেকে মাঠ পর্যায়ের খাদ্য এন্ট্রি অনুমোদিত নয়।',
    deniedTitleEn: 'Field Feeding Restricted',
    deniedDescEn: 'Operational feed logging is restricted to Owner, Manager, and Worker roles.',
  },
  'operations/inventory': {
    allowedRoles: ['owner', 'manager', 'worker', 'accountant'],
    deniedTitleBn: 'ইনভেন্টরি অনুমতি সীমিত',
    deniedDescBn: 'ইনভেন্টরি দেখার অনুমতি অনুমোদিত নয়।',
    deniedTitleEn: 'Inventory Access Restricted',
    deniedDescEn: 'Inventory access is restricted for your role.',
  },
  'operations/water-quality': {
    allowedRoles: ['owner', 'manager', 'worker'],
    deniedTitleBn: 'পানি পরীক্ষা এন্ট্রি সীমিত',
    deniedDescBn: 'মাঠ পর্যায়ের পানি পরীক্ষা শুধুমাত্র মালিক, ম্যানেজার ও কর্মীর জন্য।',
    deniedTitleEn: 'Water Test Restricted',
    deniedDescEn: 'Water quality logging is restricted to field operational roles.',
  },
  'operations/mortality': {
    allowedRoles: ['owner', 'manager', 'worker'],
    deniedTitleBn: 'মৃত্যুহার লগ সীমিত',
    deniedDescBn: 'মাছের স্বাস্থ্য ও মৃত্যুহার এন্ট্রি মাঠ পর্যায়ের ভূমিকার জন্য সংরক্ষিত।',
    deniedTitleEn: 'Mortality Log Restricted',
    deniedDescEn: 'Mortality reporting is restricted to Owner, Manager, and Worker roles.',
  },
  'operations/growth': {
    allowedRoles: ['owner', 'manager', 'worker'],
    deniedTitleBn: 'বৃদ্ধি নমুনা সীমিত',
    deniedDescBn: 'মাছের বৃদ্ধি পরিমাপ মাঠ পর্যায়ের ভূমিকার জন্য সংরক্ষিত।',
    deniedTitleEn: 'Growth Sampling Restricted',
    deniedDescEn: 'Growth sampling is restricted to field roles.',
  },
  'finance/expenses': {
    allowedRoles: ['owner', 'accountant'],
    deniedTitleBn: 'আর্থিক তথ্য সংরক্ষিত',
    deniedDescBn: 'খামার মালিকের অনুমতি ছাড়া খরচ, আয় বা লাভের হিসাব প্রদর্শন করা হয় না।',
    deniedTitleEn: 'Financial Access Restricted',
    deniedDescEn: 'Expense and accounting ledgers are restricted to Owners and Accountants.',
  },
  'finance/harvest': {
    allowedRoles: ['owner', 'accountant'],
    deniedTitleBn: 'আহরণ ও বিক্রয় হিসাব সংরক্ষিত',
    deniedDescBn: 'আর্থিক বিক্রয় ও আহরণ হিসাব শুধুমাত্র মালিক এবং হিসাবরক্ষকের জন্য সংরক্ষিত।',
    deniedTitleEn: 'Harvest & Sales Restricted',
    deniedDescEn: 'Sales and financial harvest valuation are hidden for this role.',
  },
  'finance/payments': {
    allowedRoles: ['owner', 'accountant'],
    deniedTitleBn: 'পেমেন্ট ও বকেয়া হিসাব সংরক্ষিত',
    deniedDescBn: 'ক্রেতার বকেয়া ও পেমেন্ট আদায়ের তথ্য শুধুমাত্র মালিক ও হিসাবরক্ষকের জন্য সংরক্ষিত।',
    deniedTitleEn: 'Payments & Receivables Restricted',
    deniedDescEn: 'Customer payment and receivable records are restricted to Owner and Accountant.',
  },
  'team/members': {
    allowedRoles: ['owner', 'manager'],
    deniedTitleBn: 'টিম ব্যবস্থাপনা সংরক্ষিত',
    deniedDescBn: 'খামার সদস্য ও ভূমিকা দেখার অনুমতি মালিক ও ম্যানেজারের জন্য নির্ধারিত।',
    deniedTitleEn: 'Team Management Restricted',
    deniedDescEn: 'Team directory access requires Owner or Manager role.',
  },
  'team/invite': {
    allowedRoles: ['owner'],
    deniedTitleBn: 'কর্মী আমন্ত্রণ শুধুমাত্র মালিকের জন্য',
    deniedDescBn: 'নতুন সদস্য যোগ বা আমন্ত্রণ জানানোর অনুমতি শুধুমাত্র খামার মালিকের রয়েছে।',
    deniedTitleEn: 'Team Invitations Restricted',
    deniedDescEn: 'Only the Farm Owner can send team invitations.',
  },
  'team/roles': {
    allowedRoles: ['owner', 'manager'],
    deniedTitleBn: 'পদ ও অনুমতি তালিকা সংরক্ষিত',
    deniedDescBn: 'ভূমিকা ও অনুমতি ম্যাট্রিক্স শুধুমাত্র মালিক ও ম্যানেজারের জন্য নির্ধারিত।',
    deniedTitleEn: 'Roles & Permissions Restricted',
    deniedDescEn: 'Role matrix configuration is restricted to Owners and Managers.',
  },
  'team/tasks': {
    allowedRoles: ['owner', 'manager', 'worker'],
    deniedTitleBn: 'দৈনিক কাজ প্যানেল সীমিত',
    deniedDescBn: 'মাঠ পর্যায়ের কাজ ব্যবস্থাপনা শুধুমাত্র মালিক, ম্যানেজার ও কর্মীর জন্য।',
    deniedTitleEn: 'Tasks Restricted',
    deniedDescEn: 'Field task checklists apply to Owner, Manager, and Worker roles.',
  },
  'team/approvals': {
    allowedRoles: ['owner', 'manager', 'accountant'],
    deniedTitleBn: 'অনুমোদন অনুরোধ সংরক্ষিত',
    deniedDescBn: 'খরচ ও ক্রয়ের অনুমোদন তালিকা কর্মী অ্যাকাউন্টের জন্য প্রযোজ্য নয়।',
    deniedTitleEn: 'Approvals Restricted',
    deniedDescEn: 'Approval workflows are restricted to Owners, Managers, and Accountants.',
  },
  activity: {
    allowedRoles: ['owner', 'manager', 'worker', 'accountant'],
    deniedTitleBn: 'কার্যক্রমের ইতিহাস সীমিত',
    deniedDescBn: 'অনুমতি নেই।',
    deniedTitleEn: 'Restricted',
    deniedDescEn: 'Not allowed.',
  },
  notifications: {
    allowedRoles: ['owner', 'manager', 'worker', 'accountant'],
    deniedTitleBn: 'বিজ্ঞপ্তি কেন্দ্র সীমিত',
    deniedDescBn: 'অনুমতি নেই।',
    deniedTitleEn: 'Restricted',
    deniedDescEn: 'Not allowed.',
  },
  sync: {
    allowedRoles: ['owner', 'manager', 'worker', 'accountant'],
    deniedTitleBn: 'সিঙ্ক কেন্দ্র সীমিত',
    deniedDescBn: 'অনুমতি নেই।',
    deniedTitleEn: 'Restricted',
    deniedDescEn: 'Not allowed.',
  },
  'settings/preferences': {
    allowedRoles: ['owner', 'manager', 'worker', 'accountant'],
    deniedTitleBn: 'সেটিংস সীমিত',
    deniedDescBn: 'অনুমতি নেই।',
    deniedTitleEn: 'Restricted',
    deniedDescEn: 'Not allowed.',
  },
  'settings/backup-subscription': {
    allowedRoles: ['owner', 'accountant'],
    deniedTitleBn: 'ব্যাকআপ ও সাবস্ক্রিপশন সংরক্ষিত',
    deniedDescBn: 'সম্পূর্ণ খামার ডেটাবেস ব্যাকআপ ও সাবস্ক্রিপশন ব্যবস্থাপনা শুধুমাত্র মালিক ও হিসাবরক্ষকের জন্য।',
    deniedTitleEn: 'Backup & Subscription Restricted',
    deniedDescEn: 'Full farm database backups and billing settings require Owner or Accountant access.',
  },
  'settings/support-privacy': {
    allowedRoles: ['owner', 'manager', 'worker', 'accountant'],
    deniedTitleBn: 'সহায়তা ও গোপনীয়তা সীমিত',
    deniedDescBn: 'অনুমতি নেই।',
    deniedTitleEn: 'Restricted',
    deniedDescEn: 'Not allowed.',
  },
  'settings/components-preview': {
    allowedRoles: ['owner', 'manager', 'worker', 'accountant'],
    deniedTitleBn: 'অনুমতি সীমিত',
    deniedDescBn: 'অনুমতি নেই।',
    deniedTitleEn: 'Restricted',
    deniedDescEn: 'Not allowed.',
  },
};

export interface RouteAccessDecision {
  allowed: boolean;
  policy: RouteAccessPolicy;
}

export function evaluateRouteAccess(params: {
  routeKey: ProtectedRouteKey;
  role: UserRole;
  pondId?: string | null;
  assignedPondIds?: readonly string[] | null;
}): RouteAccessDecision {
  const policy = ROUTE_ACCESS_POLICIES[params.routeKey];
  if (!policy.allowedRoles.includes(params.role)) {
    return { allowed: false, policy };
  }

  if (policy.scopePondRequired && params.role === 'worker' && params.pondId) {
    const profile = getRolePermissionProfile(params.role);
    const allowedPonds = params.assignedPondIds ?? profile.assignedPondIds ?? [];
    if (!allowedPonds.includes(params.pondId)) {
      return { allowed: false, policy };
    }
  }

  return { allowed: true, policy };
}
