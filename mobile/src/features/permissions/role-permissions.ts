import type { UserRole } from '@/types/domain';
import type { AppIconName } from '@/components/common/AppIcon';

export interface RolePermissionProfile {
  id: UserRole;
  nameBn: string;
  nameEn: string;
  roleBn: string;
  roleEn: string;
  canSeeFinance: boolean;
  canApprove: boolean;
  canManageTeam: boolean;
  canEditOps: boolean;
  canCreateFarm: boolean;
  canCreatePond: boolean;
  assignedPondIds: string[] | null;
}

export const ROLE_PERMISSIONS: Record<UserRole, RolePermissionProfile> = {
  owner: {
    id: 'owner',
    nameBn: 'আতিকুর রহমান',
    nameEn: 'Atiqur Rahman',
    roleBn: 'খামার মালিক',
    roleEn: 'Farm Owner',
    canSeeFinance: true,
    canApprove: true,
    canManageTeam: true,
    canEditOps: true,
    canCreateFarm: true,
    canCreatePond: true,
    assignedPondIds: null,
  },
  manager: {
    id: 'manager',
    nameBn: 'করিম উদ্দিন',
    nameEn: 'Karim Uddin',
    roleBn: 'খামার ম্যানেজার',
    roleEn: 'Farm Manager',
    canSeeFinance: false,
    canApprove: true,
    canManageTeam: false,
    canEditOps: true,
    canCreateFarm: false,
    canCreatePond: true,
    assignedPondIds: null,
  },
  worker: {
    id: 'worker',
    nameBn: 'রাশেদুল ইসলাম',
    nameEn: 'Rashedul Islam',
    roleBn: 'পুকুর কর্মী',
    roleEn: 'Farm Worker',
    canSeeFinance: false,
    canApprove: false,
    canManageTeam: false,
    canEditOps: true,
    canCreateFarm: false,
    canCreatePond: false,
    assignedPondIds: ['pond-1', 'pond-3'],
  },
  accountant: {
    id: 'accountant',
    nameBn: 'সালমা আক্তার',
    nameEn: 'Salma Akter',
    roleBn: 'হিসাবরক্ষক',
    roleEn: 'Farm Accountant',
    canSeeFinance: true,
    canApprove: false,
    canManageTeam: false,
    canEditOps: false,
    canCreateFarm: false,
    canCreatePond: false,
    assignedPondIds: null,
  },
};

export interface QuickRecordActionItem {
  id: string;
  route:
    | '/farms/form'
    | '/ponds/form'
    | '/finance/expenses'
    | '/finance/harvest'
    | '/finance/payments'
    | '/operations/feeding'
    | '/operations/water-quality'
    | '/operations/mortality'
    | '/team/tasks';
  icon: AppIconName;
  titleBn: string;
  titleEn: string;
  subBn: string;
  subEn: string;
}

/**
 * Role-filtered Quick Record Actions matching prototype/js/domain.js & ROLE_PERMISSION_MATRIX.md
 */
export function getQuickRecordActions(role: UserRole): QuickRecordActionItem[] {
  switch (role) {
    case 'owner':
      return [
        {
          id: 'add-farm',
          route: '/farms/form',
          icon: 'home',
          titleBn: 'নতুন খামার যোগ',
          titleEn: 'Add Farm',
          subBn: 'জেলা, উপজেলা ও ধরনসহ খামার তৈরি',
          subEn: 'Create farm with district, upazila & type',
        },
        {
          id: 'add-pond',
          route: '/ponds/form',
          icon: 'pond',
          titleBn: 'নতুন পুকুর যোগ',
          titleEn: 'Add Pond',
          subBn: 'আয়তন (শতাংশ/বিঘা), গভীরতা ও ধরন',
          subEn: 'Area (decimal/bigha), depth & pond type',
        },
        {
          id: 'add-expense',
          route: '/finance/expenses',
          icon: 'wallet',
          titleBn: 'খরচ লিখুন',
          titleEn: 'Add Expense',
          subBn: 'পোনা, চুন, মজুরি বা অন্যান্য খরচ',
          subEn: 'Seed, lime, labor or operating expense',
        },
        {
          id: 'add-harvest',
          route: '/finance/harvest',
          icon: 'scale',
          titleBn: 'মাছ আহরণ ও বিক্রি',
          titleEn: 'Add Harvest',
          subBn: 'আংশিক বা চূড়ান্ত আহরণ ও বিক্রয়',
          subEn: 'Partial or final harvest & fish sale',
        },
      ];
    case 'manager':
      return [
        {
          id: 'record-feed',
          route: '/operations/feeding',
          icon: 'feed',
          titleBn: 'দ্রুত খাদ্য এন্ট্রি',
          titleEn: 'Record Feeding',
          subBn: 'পুকুর ও চাষ চক্র অনুযায়ী খাদ্য লগ',
          subEn: 'Log daily feed by pond and cycle',
        },
        {
          id: 'water-test',
          route: '/operations/water-quality',
          icon: 'droplet',
          titleBn: 'পানির গুণমান পরীক্ষা',
          titleEn: 'Water Test',
          subBn: 'pH, অক্সিজেন, তাপমাত্রা ও অ্যামোনিয়া',
          subEn: 'Record pH, DO, temperature & ammonia',
        },
        {
          id: 'report-mortality',
          route: '/operations/mortality',
          icon: 'alert',
          titleBn: 'মৃত্যুহার ও স্বাস্থ্য লগ',
          titleEn: 'Report Mortality',
          subBn: 'লক্ষণ, সংখ্যা ও বিশেষজ্ঞ নোট',
          subEn: 'Symptoms, count & field observation',
        },
        {
          id: 'assign-task',
          route: '/team/tasks',
          icon: 'check',
          titleBn: 'কর্মী কাজ নির্ধারণ',
          titleEn: 'Assign Task',
          subBn: 'পুকুরভিত্তিক দৈনিক কাজ বণ্টন',
          subEn: 'Assign daily tasks per pond',
        },
      ];
    case 'worker':
      return [
        {
          id: 'worker-feed',
          route: '/operations/feeding',
          icon: 'feed',
          titleBn: 'খাদ্য এন্ট্রি দিন',
          titleEn: 'Record Feeding',
          subBn: 'নির্ধারিত পুকুরে দৈনিক খাদ্য লিখুন',
          subEn: 'Log feed in assigned pond',
        },
        {
          id: 'complete-task',
          route: '/team/tasks',
          icon: 'check',
          titleBn: 'কাজ সম্পন্ন করুন',
          titleEn: 'Complete Task',
          subBn: 'আজকের নির্ধারিত কাজ শেষ চিহ্নিত করুন',
          subEn: 'Mark assigned daily work complete',
        },
        {
          id: 'report-issue',
          route: '/operations/mortality',
          icon: 'alert',
          titleBn: 'মাছের সমস্যা জানান',
          titleEn: 'Report Issue',
          subBn: 'অস্বাভাবিক সাঁতার বা মৃত্যুহার জানান',
          subEn: 'Report abnormal behavior or mortality',
        },
        {
          id: 'submit-observation',
          route: '/operations/water-quality',
          icon: 'droplet',
          titleBn: 'পানির পর্যবেক্ষণ লিখুন',
          titleEn: 'Submit Observation',
          subBn: 'পানির রঙ, তাপমাত্রা বা রিডিং',
          subEn: 'Log water color, temp or field check',
        },
      ];
    case 'accountant':
      return [
        {
          id: 'acct-expense',
          route: '/finance/expenses',
          icon: 'wallet',
          titleBn: 'খরচ লিখুন',
          titleEn: 'Add Expense',
          subBn: 'ভাউচার ও পরিশোধের অবস্থা অনুযায়ী',
          subEn: 'Voucher & payment status entry',
        },
        {
          id: 'record-sale',
          route: '/finance/harvest',
          icon: 'scale',
          titleBn: 'বিক্রি এন্ট্রি দিন',
          titleEn: 'Record Sale',
          subBn: 'আড়ৎ বা ক্রেতার বিক্রয় হিসাব',
          subEn: 'Wholesale or buyer fish sale',
        },
        {
          id: 'record-payment',
          route: '/finance/payments',
          icon: 'check',
          titleBn: 'পেমেন্ট গ্রহণ লিখুন',
          titleEn: 'Record Payment',
          subBn: 'নগদ/বিকাশ/ব্যাংক কিস্তি জমা',
          subEn: 'Cash, bKash or bank collection',
        },
        {
          id: 'view-receivables',
          route: '/finance/payments',
          icon: 'report',
          titleBn: 'বকেয়া তালিকা দেখুন',
          titleEn: 'View Receivables',
          subBn: 'ক্রেতাদের কাছে বাকি পাওনা হিসাব',
          subEn: 'Outstanding customer dues ledger',
        },
      ];
  }
}

export function getRolePermissionProfile(role: UserRole): RolePermissionProfile {
  return ROLE_PERMISSIONS[role];
}
