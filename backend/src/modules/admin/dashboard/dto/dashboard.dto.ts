import type { AdminAuditLogDto } from "../../audit-logs/dto/audit-logs.dto.js";

export interface DashboardWindowDto {
  from: string;
  to: string;
  days: number;
  timezone: string;
}

export interface AdminDashboardOverviewDto {
  window: DashboardWindowDto;
  isEmpty: boolean;
  metrics: {
    registeredUsers: number;
    activeFarms: number;
    registeredPonds: number;
    activeCultureCycles: number;
    activeSubscriptions: number;
    trialSubscriptions: number;
    dailyActiveUsers: number;
    monthlyActiveUsers: number;
    newRegistrations: number;
    failedSyncCount: number;
    apiErrorRatePct: number | null;
    apiSampleCount: number;
  };
}

export interface AdminUserAnalyticsDto {
  window: DashboardWindowDto;
  totalActiveUsers: number;
  isEmpty: boolean;
  series: Array<{ date: string; registrations: number; activeSessions: number }>;
}

export interface AdminFarmAnalyticsDto {
  window: DashboardWindowDto;
  totalActiveFarms: number;
  totalActivePonds: number;
  totalActiveCycles: number;
  isEmpty: boolean;
  byDistrict: Array<{ district: string; count: number }>;
  registrationsSeries: Array<{ date: string; count: number }>;
}

export interface AdminSubscriptionAnalyticsDto {
  totalSubscriptions: number;
  activeMrrBdt: number;
  currency: "BDT";
  isEmpty: boolean;
  byPlan: Record<string, number>;
  byStatus: Record<string, number>;
}

export interface AdminSystemHealthDto {
  database: { status: "HEALTHY"; latencyMs: number };
  api: {
    sampleCount: number;
    errorRatePct: number | null;
    avgLatencyMs: number | null;
  };
  sync: { failedCount: number; conflictCount: number };
  backups: { status: string; lastBackupAt: string | null };
  externalProviders: {
    crashFreeSessions: { status: "CONFIGURED" | "NOT_CONFIGURED" };
    androidAnr: { status: "CONFIGURED" | "NOT_CONFIGURED" };
    cloudBackup: { status: "CONFIGURED" | "NOT_CONFIGURED" };
  };
}

export interface AdminRecentActivitiesDto {
  activities: AdminAuditLogDto[];
  isEmpty: boolean;
}
