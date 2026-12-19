export type IntegrationConfigurationStatus = "CONFIGURED" | "NOT_CONFIGURED";

export interface AdminMonitoringOverviewDto {
  status: "HEALTHY" | "DEGRADED";
  generatedAt: string;
  degradedComponents: string[];
  windowHours: number;
  apiHealth: {
    status: "UP";
    uptimeSeconds: number;
    nodeEnv: string;
  };
  apiLatency: {
    status: "MEASURED" | "NO_SAMPLES_IN_WINDOW" | "UNAVAILABLE";
    sampleCount: number;
    avgMs: number | null;
    p95Ms: number | null;
  };
  apiErrorRate: {
    status: "MEASURED" | "NO_SAMPLES_IN_WINDOW" | "UNAVAILABLE";
    totalRequests: number;
    serverError5xx: number;
    clientError4xx: number;
    errorRatePct: number | null;
  };
  databaseHealth: {
    status: "HEALTHY" | "DEGRADED" | "DOWN";
    pingLatencyMs: number | null;
  };
  syncQueue: {
    appliedTotal: number;
    failedTotal: number;
    conflictTotal: number;
    appliedInWindow: number;
    failedInWindow: number;
    conflictInWindow: number;
  };
  failedSynchronization: Array<{
    id: string;
    farmId: string;
    entityType: string;
    operation: string;
    status: string;
    errorMessage: string | null;
    createdAt: Date;
  }>;
  backupStatus: {
    status: string;
    provider: string;
    lastBackupAt: string | null;
    verified: boolean;
    verificationReasons: string[];
  };
  storageUsage: {
    attachmentCount: number;
    attachmentBytes: number;
    objectStorageProvider: IntegrationConfigurationStatus;
  };
  notificationDelivery: {
    status: "MEASURED" | "NO_DATA_IN_WINDOW" | "UNAVAILABLE";
    inApp: {
      totalInWindow: number;
      readInWindow: number;
      unreadInWindow: number;
      readRatePct: number | null;
    };
    campaigns: {
      totalInWindow: number;
      byStatus: Record<string, number>;
      inAppDeliveredTotalInWindow: number;
      pushStatusCounts: Record<string, number>;
    };
    pushProvider: {
      status: IntegrationConfigurationStatus;
      verification: "CONFIGURATION_ONLY";
    };
  };
  backgroundJobs: {
    status: "NOT_CONFIGURED";
    workerImplemented: false;
    queueImplemented: false;
    detail: string;
  };
  integrationHealth: {
    verification: "CONFIGURATION_ONLY";
    probed: false;
    providers: {
      smsOtp: { status: IntegrationConfigurationStatus; requiredEnv: string };
      objectStorage: { status: IntegrationConfigurationStatus; requiredEnv: string };
      fcm: { status: IntegrationConfigurationStatus; requiredEnv: string };
      sentry: { status: IntegrationConfigurationStatus; requiredEnv: string };
      playVitals: { status: IntegrationConfigurationStatus; requiredEnv: string };
      cloudBackup: { status: IntegrationConfigurationStatus; requiredEnv: string };
    };
  };
  systemErrors: {
    status: "MEASURED" | "UNAVAILABLE";
    serverError5xxInWindow: number;
    failedSyncInWindow: number;
    conflictSyncInWindow: number;
    errorTracking: {
      status: IntegrationConfigurationStatus;
      provider: "Sentry";
      verification: "CONFIGURATION_ONLY";
    };
  };
  crashFreeSessions: {
    status: IntegrationConfigurationStatus;
    provider: string;
    value: null;
  };
  androidAnr: {
    status: IntegrationConfigurationStatus;
    provider: string;
    value: null;
  };
}
