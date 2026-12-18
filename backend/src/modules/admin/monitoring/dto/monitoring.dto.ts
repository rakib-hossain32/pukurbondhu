export interface AdminMonitoringOverviewDto {
  windowHours: number;
  apiLatency: {
    status: "MEASURED" | "NO_SAMPLES_IN_WINDOW";
    sampleCount: number;
    avgMs: number | null;
    p95Ms: number | null;
  };
  apiErrorRate: {
    status: "MEASURED" | "NO_SAMPLES_IN_WINDOW";
    totalRequests: number;
    serverError5xx: number;
    clientError4xx: number;
    errorRatePct: number | null;
  };
  databaseHealth: {
    status: "HEALTHY";
    pingLatencyMs: number;
  };
  syncQueue: {
    appliedTotal: number;
    failedTotal: number;
    conflictTotal: number;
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
  };
  storageUsage: {
    attachmentCount: number;
    attachmentBytes: number;
    objectStorageProvider: "CONFIGURED" | "NOT_CONFIGURED";
  };
  crashFreeSessions: {
    status: "CONFIGURED" | "NOT_CONFIGURED";
    provider: string;
    value: null;
  };
  androidAnr: {
    status: "CONFIGURED" | "NOT_CONFIGURED";
    provider: string;
    value: null;
  };
}
