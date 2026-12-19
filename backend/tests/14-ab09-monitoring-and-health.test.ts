import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import type { AdminRoleCode } from "../generated/prisma/client.js";
import {
  evaluateBackupEvidence,
  type BackupEvidenceRecord,
} from "../src/common/domain/backup-evidence.js";
import { AdminBackupService } from "../src/modules/admin/backup/services/backup.service.js";
import { adminBackupRepository } from "../src/modules/admin/backup/repositories/backup.repository.js";
import {
  AdminMonitoringService,
  type MonitoringIntegrationConfig,
} from "../src/modules/admin/monitoring/services/monitoring.service.js";
import type { AdminMonitoringRepository } from "../src/modules/admin/monitoring/repositories/monitoring.repository.js";
import { HealthService } from "../src/modules/health/services/health.service.js";
import type { HealthRepository } from "../src/modules/health/repositories/health.repository.js";
import type { AuthenticatedAdminUser } from "../src/types/express.js";
import {
  createBackendTestHarness,
  type TestHarness,
} from "./helpers/test-harness.js";

const PASSWORD = "Ab09MonitorPass123!";
const HOUR_MS = 60 * 60 * 1000;

const NO_INTEGRATIONS: MonitoringIntegrationConfig = {
  smsOtpConfigured: false,
  objectStorageConfigured: false,
  fcmConfigured: false,
  sentryConfigured: false,
  playVitalsConfigured: false,
  cloudBackupConfigured: false,
};

const ALL_INTEGRATIONS: MonitoringIntegrationConfig = {
  smsOtpConfigured: true,
  objectStorageConfigured: true,
  fcmConfigured: true,
  sentryConfigured: true,
  playVitalsConfigured: true,
  cloudBackupConfigured: true,
};

type AdminActor = Awaited<
  ReturnType<TestHarness["createAndAuthenticateAdmin"]>
>;

async function withHarness(fn: (h: TestHarness) => Promise<void>): Promise<void> {
  const h = await createBackendTestHarness();
  try {
    await fn(h);
  } finally {
    await h.cleanup();
  }
}

async function loginAs(
  h: TestHarness,
  roleCode: AdminRoleCode,
  suffix: string
): Promise<AdminActor> {
  return h.createAndAuthenticateAdmin({
    email: `ab09-${suffix}-${roleCode.toLowerCase()}-${randomUUID().slice(0, 6)}@pukurbondhu.test`,
    displayName: `AB-09 ${roleCode} ${suffix}`,
    password: PASSWORD,
    roleCode,
  });
}

let phoneSequence = 0;

async function seedUser(h: TestHarness) {
  phoneSequence += 1;
  return h.prisma.user.create({
    data: {
      phone: `+8801777${String(phoneSequence).padStart(6, "0")}`,
      displayNameBn: "AB-09 ব্যবহারকারী",
      displayNameEn: "AB-09 Monitoring User",
    },
  });
}

async function seedFarm(h: TestHarness, ownerUserId: string) {
  return h.prisma.farm.create({
    data: {
      ownerUserId,
      nameBn: "AB-09 মনিটরিং খামার",
      nameEn: "AB-09 Monitoring Farm",
      districtBn: "ঢাকা",
      upazilaBn: "সাভার",
    },
  });
}

async function seedSyncOperation(
  h: TestHarness,
  params: {
    farmId: string;
    userId: string;
    status: "APPLIED" | "FAILED" | "CONFLICT";
    createdAt: Date;
  }
) {
  return h.prisma.syncOperation.create({
    data: {
      farmId: params.farmId,
      userId: params.userId,
      deviceId: "ab09-device",
      clientMutationId: randomUUID(),
      entityType: "POND",
      entityId: randomUUID(),
      operation: "CREATE",
      status: params.status,
      payloadJson: {},
      createdAt: params.createdAt,
    },
  });
}

async function seedMetric(
  h: TestHarness,
  params: { statusCode: number; durationMs: number; createdAt: Date }
) {
  return h.prisma.apiRequestMetricLog.create({
    data: {
      routeGroup: "mobile",
      method: "GET",
      pathPattern: "/api/v1/farms",
      statusCode: params.statusCode,
      durationMs: params.durationMs,
      source: "MOBILE",
      createdAt: params.createdAt,
    },
  });
}

describe("AB-09 Health, Monitoring and Backup Honesty", () => {
  it("separates legacy health, liveness and readiness semantics and reports database unavailability", async () => {
    await withHarness(async (h) => {
      const legacy = await request(h.app).get("/api/v1/health").expect(200);
      expect(legacy.body).toMatchObject({
        status: "ok",
        service: "pukurbondhu-backend",
        timezone: "Asia/Dhaka",
      });
      expect(legacy.body.requestId).toBeTruthy();
      expect(legacy.body.checks).toBeUndefined();

      const live = await request(h.app)
        .get("/api/v1/health/live")
        .expect(200);
      expect(live.body).toMatchObject({
        status: "alive",
        service: "pukurbondhu-backend",
      });
      expect(typeof live.body.uptimeSeconds).toBe("number");

      const ready = await request(h.app)
        .get("/api/v1/health/ready")
        .expect(200);
      expect(ready.body.status).toBe("ready");
      expect(ready.body.checks.database.status).toBe("up");
      expect(ready.body.checks.database.latencyMs).toBeGreaterThanOrEqual(1);
    });

    const failingRepo = {
      probeDatabase: async () => {
        throw new Error("connection refused");
      },
    } as unknown as HealthRepository;
    const readiness = await new HealthService(failingRepo).getReadiness();
    expect(readiness.statusCode).toBe(503);
    expect(readiness.body.status).toBe("not_ready");
    expect(readiness.body.checks.database).toEqual({
      status: "down",
      latencyMs: null,
    });

    const downRepo = {
      probeDatabase: async () => ({
        ok: false,
        latencyMs: null,
        error: "timeout",
      }),
    } as unknown as HealthRepository;
    const downReadiness = await new HealthService(downRepo).getReadiness();
    expect(downReadiness.statusCode).toBe(503);
    expect(downReadiness.body.status).toBe("not_ready");
  });

  it("aggregates notification delivery, sync failures and integration configuration within a bounded window", async () => {
    await withHarness(async (h) => {
      const admin = await loginAs(h, "SUPER_ADMIN", "monitoring");
      const owner = await seedUser(h);
      const farm = await seedFarm(h, owner.id);
      const now = Date.now();

      await seedSyncOperation(h, {
        farmId: farm.id,
        userId: owner.id,
        status: "APPLIED",
        createdAt: new Date(now - 10 * 60 * 1000),
      });
      await seedSyncOperation(h, {
        farmId: farm.id,
        userId: owner.id,
        status: "FAILED",
        createdAt: new Date(now - 5 * 60 * 1000),
      });
      await seedSyncOperation(h, {
        farmId: farm.id,
        userId: owner.id,
        status: "CONFLICT",
        createdAt: new Date(now - 2 * 60 * 1000),
      });
      await seedSyncOperation(h, {
        farmId: farm.id,
        userId: owner.id,
        status: "FAILED",
        createdAt: new Date(now - 30 * HOUR_MS),
      });

      await h.prisma.notification.createMany({
        data: [
          {
            userId: owner.id,
            titleBn: "নোটিফিকেশন ১",
            bodyBn: "প্রথম নোটিফিকেশন",
            readAt: new Date(now - 20 * 60 * 1000),
            createdAt: new Date(now - 30 * 60 * 1000),
          },
          {
            userId: owner.id,
            titleBn: "নোটিফিকেশন ২",
            bodyBn: "দ্বিতীয় নোটিফিকেশন",
            createdAt: new Date(now - 25 * 60 * 1000),
          },
          {
            userId: owner.id,
            titleBn: "নোটিফিকেশন ৩",
            bodyBn: "তৃতীয় নোটিফিকেশন",
            createdAt: new Date(now - 15 * 60 * 1000),
          },
          {
            userId: owner.id,
            titleBn: "পুরনো নোটিফিকেশন",
            bodyBn: "নব্বই মিনিট আগের নোটিফিকেশন",
            createdAt: new Date(now - 90 * 60 * 1000),
          },
        ],
      });

      await h.prisma.notificationCampaign.createMany({
        data: [
          {
            titleBn: "ক্যাম্পেইন ১",
            titleEn: "Campaign 1",
            bodyBn: "প্রথম ক্যাম্পেইন",
            bodyEn: "First campaign",
            status: "SENT",
            sentAt: new Date(now - 40 * 60 * 1000),
            inAppDeliveredCount: 3,
            pushStatus: "SENT",
            createdAt: new Date(now - 45 * 60 * 1000),
          },
          {
            titleBn: "ক্যাম্পেইন ২",
            titleEn: "Campaign 2",
            bodyBn: "দ্বিতীয় ক্যাম্পেইন",
            bodyEn: "Second campaign",
            status: "DRAFT",
            inAppDeliveredCount: 0,
            pushStatus: "NOT_CONFIGURED",
            createdAt: new Date(now - 30 * 60 * 1000),
          },
          {
            titleBn: "পুরনো ক্যাম্পেইন",
            titleEn: "Old campaign",
            bodyBn: "পুরনো ক্যাম্পেইন",
            bodyEn: "Old campaign",
            status: "SENT",
            sentAt: new Date(now - 90 * 60 * 1000),
            inAppDeliveredCount: 5,
            pushStatus: "SENT",
            createdAt: new Date(now - 90 * 60 * 1000),
          },
        ],
      });

      await h.prisma.apiRequestMetricLog.deleteMany();
      await new Promise((resolve) => setTimeout(resolve, 30));
      await seedMetric(h, {
        statusCode: 500,
        durationMs: 50,
        createdAt: new Date(now - 5 * 60 * 1000),
      });
      await seedMetric(h, {
        statusCode: 200,
        durationMs: 20,
        createdAt: new Date(now - 3 * 60 * 1000),
      });
      await seedMetric(h, {
        statusCode: 404,
        durationMs: 10,
        createdAt: new Date(now - 1 * 60 * 1000),
      });

      const oneHour = await request(h.app)
        .get("/api/v1/admin/monitoring/overview?hours=1")
        .set("Authorization", `Bearer ${admin.accessToken}`)
        .expect(200);

      expect(oneHour.body.status).toBe("HEALTHY");
      expect(oneHour.body.windowHours).toBe(1);
      expect(oneHour.body.apiHealth.status).toBe("UP");
      expect(oneHour.body.databaseHealth.status).toBe("HEALTHY");
      expect(oneHour.body.syncQueue).toEqual({
        appliedTotal: 1,
        failedTotal: 2,
        conflictTotal: 1,
        appliedInWindow: 1,
        failedInWindow: 1,
        conflictInWindow: 1,
      });
      expect(oneHour.body.systemErrors).toMatchObject({
        status: "MEASURED",
        failedSyncInWindow: 1,
        conflictSyncInWindow: 1,
        errorTracking: {
          status: "NOT_CONFIGURED",
          provider: "Sentry",
          verification: "CONFIGURATION_ONLY",
        },
      });
      expect(oneHour.body.systemErrors.serverError5xxInWindow).toBeGreaterThanOrEqual(
        1
      );
      expect(oneHour.body.notificationDelivery).toMatchObject({
        status: "MEASURED",
        inApp: {
          totalInWindow: 3,
          readInWindow: 1,
          unreadInWindow: 2,
          readRatePct: 33.33,
        },
        campaigns: {
          totalInWindow: 2,
          byStatus: { SENT: 1, DRAFT: 1 },
          inAppDeliveredTotalInWindow: 3,
          pushStatusCounts: { SENT: 1, NOT_CONFIGURED: 1 },
        },
        pushProvider: {
          status: "NOT_CONFIGURED",
          verification: "CONFIGURATION_ONLY",
        },
      });
      expect(oneHour.body.backgroundJobs).toMatchObject({
        status: "NOT_CONFIGURED",
        workerImplemented: false,
        queueImplemented: false,
      });
      expect(oneHour.body.backgroundJobs.detail).toContain(
        "No background worker"
      );
      expect(oneHour.body.integrationHealth).toMatchObject({
        verification: "CONFIGURATION_ONLY",
        probed: false,
        providers: {
          cloudBackup: {
            status: "NOT_CONFIGURED",
            requiredEnv: "CLOUD_BACKUP_BUCKET",
          },
          smsOtp: {
            status: "NOT_CONFIGURED",
            requiredEnv: "SMS_OTP_PROVIDER_URL + SMS_OTP_API_KEY",
          },
        },
      });
      expect(oneHour.body.backupStatus).toMatchObject({
        status: "NOT_CONFIGURED",
        verified: false,
      });

      const twoHours = await request(h.app)
        .get("/api/v1/admin/monitoring/overview?hours=2")
        .set("Authorization", `Bearer ${admin.accessToken}`)
        .expect(200);
      expect(twoHours.body.notificationDelivery.inApp).toMatchObject({
        totalInWindow: 4,
        readInWindow: 1,
        unreadInWindow: 3,
      });
      expect(twoHours.body.notificationDelivery.campaigns).toMatchObject({
        totalInWindow: 3,
        byStatus: { SENT: 2, DRAFT: 1 },
        inAppDeliveredTotalInWindow: 8,
      });

      await h.prisma.notification.deleteMany();
      await h.prisma.notificationCampaign.deleteMany();
      const empty = await request(h.app)
        .get("/api/v1/admin/monitoring/overview?hours=1")
        .set("Authorization", `Bearer ${admin.accessToken}`)
        .expect(200);
      expect(empty.body.notificationDelivery).toMatchObject({
        status: "NO_DATA_IN_WINDOW",
        inApp: {
          totalInWindow: 0,
          readInWindow: 0,
          unreadInWindow: 0,
          readRatePct: null,
        },
        campaigns: {
          totalInWindow: 0,
          byStatus: {},
          inAppDeliveredTotalInWindow: 0,
          pushStatusCounts: {},
        },
      });
    });
  });

  it("never reports backup VERIFIED without evidence and never fabricates cloud backup success", async () => {
    await withHarness(async (h) => {
      const admin = await loginAs(h, "SUPER_ADMIN", "backup");

      const emptyOverview = await request(h.app)
        .get("/api/v1/admin/monitoring/overview?hours=24")
        .set("Authorization", `Bearer ${admin.accessToken}`)
        .expect(200);
      expect(emptyOverview.body.backupStatus).toMatchObject({
        status: "NOT_CONFIGURED",
        verified: false,
      });

      await h.prisma.backupRecord.create({
        data: {
          backupType: "FULL",
          provider: "LOCAL",
          status: "VERIFIED",
          createdAt: new Date(),
        },
      });

      const unevidenced = await request(h.app)
        .get("/api/v1/admin/monitoring/overview?hours=24")
        .set("Authorization", `Bearer ${admin.accessToken}`)
        .expect(200);
      expect(unevidenced.body.backupStatus.status).toBe("UNVERIFIED");
      expect(unevidenced.body.backupStatus.verified).toBe(false);
      expect(
        unevidenced.body.backupStatus.verificationReasons.length
      ).toBeGreaterThan(0);

      const status = await request(h.app)
        .get("/api/v1/admin/backup/status")
        .set("Authorization", `Bearer ${admin.accessToken}`)
        .expect(200);
      expect(status.body.cloudBackupProvider.status).toBe("NOT_CONFIGURED");
      expect(status.body.backupExecution.implemented).toBe(false);
      expect(status.body.backupExecution.verifiedStatusRequiresEvidence).toBe(
        true
      );
      expect(status.body.latestBackup).toMatchObject({
        status: "UNVERIFIED",
        recordedStatus: "VERIFIED",
        verified: false,
      });
      expect(status.body.latestVerifiedBackup).toBeNull();

      const history = await request(h.app)
        .get("/api/v1/admin/backup/history")
        .set("Authorization", `Bearer ${admin.accessToken}`)
        .expect(200);
      expect(history.body.history[0]).toMatchObject({
        status: "UNVERIFIED",
        recordedStatus: "VERIFIED",
        verified: false,
      });

      const systemHealth = await request(h.app)
        .get("/api/v1/admin/dashboard/system-health")
        .set("Authorization", `Bearer ${admin.accessToken}`)
        .expect(200);
      expect(systemHealth.body.backups.status).toBe("UNVERIFIED");

      const trigger = await request(h.app)
        .post("/api/v1/admin/backup/trigger")
        .set("Authorization", `Bearer ${admin.accessToken}`)
        .expect(200);
      expect(trigger.body.status).toBe("NOT_CONFIGURED");
      expect(trigger.body.verified).toBe(false);
      expect(trigger.body.backupRecord).toMatchObject({
        backupType: "RECORD_ONLY",
        status: "NOT_CONFIGURED",
        sizeBytes: null,
      });

      await h.prisma.backupRecord.create({
        data: {
          backupType: "FULL",
          provider: "S3_COMPATIBLE",
          status: "VERIFIED",
          sizeBytes: 2048,
          checksumSha256: "b".repeat(64),
          completedAt: new Date(),
          createdAt: new Date(Date.now() + 1_000),
        },
      });

      const verifiedStatus = await request(h.app)
        .get("/api/v1/admin/backup/status")
        .set("Authorization", `Bearer ${admin.accessToken}`)
        .expect(200);
      expect(verifiedStatus.body.latestBackup).toMatchObject({
        status: "VERIFIED",
        recordedStatus: "VERIFIED",
        verified: true,
      });
      expect(verifiedStatus.body.latestVerifiedBackup).not.toBeNull();
      expect(verifiedStatus.body.latestVerifiedBackup.status).toBe("VERIFIED");

      const verifiedOverview = await request(h.app)
        .get("/api/v1/admin/monitoring/overview?hours=24")
        .set("Authorization", `Bearer ${admin.accessToken}`)
        .expect(200);
      expect(verifiedOverview.body.backupStatus).toMatchObject({
        status: "VERIFIED",
        verified: true,
        provider: "S3_COMPATIBLE",
      });

      const configuredService = new AdminBackupService(adminBackupRepository, {
        cloudBackupConfigured: true,
      });
      const configuredTrigger = await configuredService.triggerBackup(
        { id: admin.adminAccount.id } as unknown as AuthenticatedAdminUser,
        { requestId: "ab09-configured-trigger" }
      );
      expect(configuredTrigger.status).toBe("FAILED");
      expect(configuredTrigger.verified).toBe(false);
      expect(configuredTrigger.backupRecord).toMatchObject({
        backupType: "RECORD_ONLY",
        provider: "UNIMPLEMENTED",
        status: "FAILED",
        recordedStatus: "FAILED",
        verified: false,
      });
      expect(configuredTrigger.verificationReasons.join(" ")).toContain(
        "not implemented"
      );
    });
  });

  it("degrades monitoring gracefully when the database or individual metric queries fail", async () => {
    const downRepo = {
      probeDatabase: async () => ({
        ok: false,
        latencyMs: null,
        error: "connection refused",
      }),
    } as unknown as AdminMonitoringRepository;
    const downOverview = await new AdminMonitoringService(
      downRepo,
      NO_INTEGRATIONS
    ).getOverview({ hours: 24 });

    expect(downOverview.status).toBe("DEGRADED");
    expect(downOverview.degradedComponents).toEqual(["database"]);
    expect(downOverview.databaseHealth).toEqual({
      status: "DOWN",
      pingLatencyMs: null,
    });
    expect(downOverview.apiLatency.status).toBe("UNAVAILABLE");
    expect(downOverview.apiErrorRate.status).toBe("UNAVAILABLE");
    expect(downOverview.notificationDelivery.status).toBe("UNAVAILABLE");
    expect(downOverview.systemErrors.status).toBe("UNAVAILABLE");
    expect(downOverview.backupStatus).toMatchObject({
      status: "UNKNOWN",
      verified: false,
    });

    const partialRepo = {
      probeDatabase: async () => ({ ok: true, latencyMs: 3, error: null }),
      aggregateRequestMetrics: async () => {
        throw new Error("metrics query failed");
      },
      getSyncQueueStatusCounts: async () => [
        { status: "APPLIED", lifetimeCount: 2, windowCount: 1 },
      ],
      findFailedSyncOperations: async () => [],
      aggregateAttachments: async () => ({
        _sum: { sizeBytes: 0n },
        _count: { id: 0 },
      }),
      findLatestBackup: async () => null,
      aggregateNotificationDelivery: async () => ({
        totalInWindow: 0,
        readInWindow: 0,
      }),
      aggregateCampaignDelivery: async () => [],
    } as unknown as AdminMonitoringRepository;

    const partial = await new AdminMonitoringService(
      partialRepo,
      NO_INTEGRATIONS
    ).getOverview({ hours: 24 });
    expect(partial.status).toBe("DEGRADED");
    expect(partial.degradedComponents).toContain("apiRequestMetrics");
    expect(partial.apiLatency.status).toBe("UNAVAILABLE");
    expect(partial.databaseHealth).toEqual({
      status: "HEALTHY",
      pingLatencyMs: 3,
    });
    expect(partial.syncQueue.appliedTotal).toBe(2);
    expect(partial.notificationDelivery.status).toBe("NO_DATA_IN_WINDOW");

    const configured = await new AdminMonitoringService(
      partialRepo,
      ALL_INTEGRATIONS
    ).getOverview({ hours: 24 });
    expect(configured.integrationHealth.providers.cloudBackup.status).toBe(
      "CONFIGURED"
    );
    expect(configured.notificationDelivery.pushProvider.status).toBe(
      "CONFIGURED"
    );
    expect(configured.crashFreeSessions.status).toBe("CONFIGURED");
    expect(configured.androidAnr.status).toBe("CONFIGURED");
    expect(configured.backupStatus.status).toBe("NO_RUNS_RECORDED");
  });

  it("uses the additive AB-09 indexes for bounded support and monitoring queries", async () => {
    await withHarness(async (h) => {
      async function explain(sql: string, params: unknown[] = []): Promise<string> {
        await h.pglite.exec("SET enable_seqscan = off");
        try {
          const result = await h.pglite.query<Record<string, string>>(
            `EXPLAIN ${sql}`,
            params
          );
          return result.rows
            .map((row) => Object.values(row)[0] ?? "")
            .join("\n");
        } finally {
          await h.pglite.exec("RESET enable_seqscan");
        }
      }

      const from = new Date(Date.now() - HOUR_MS);
      const to = new Date();
      const ticketId = randomUUID();

      const notifications = await explain(
        `SELECT COUNT(*) FROM "notifications" WHERE "createdAt" >= $1 AND "createdAt" <= $2`,
        [from, to]
      );
      const campaigns = await explain(
        `SELECT COUNT(*) FROM "notification_campaigns" WHERE "createdAt" >= $1 AND "createdAt" <= $2`,
        [from, to]
      );
      const grants = await explain(
        `SELECT "id" FROM "support_access_grants" WHERE "ticketId" = $1 AND "status" IN ('PENDING', 'APPROVED')`,
        [ticketId]
      );
      const tickets = await explain(
        `SELECT "id" FROM "support_tickets" ORDER BY "createdAt" DESC LIMIT 50`
      );
      const backups = await explain(
        `SELECT "id" FROM "backup_records" ORDER BY "createdAt" DESC LIMIT 1`
      );

      expect(notifications).toContain("notifications_createdAt_idx");
      expect(campaigns).toContain("notification_campaigns_createdAt_idx");
      expect(grants).toContain("support_access_grants_ticketId_status_idx");
      expect(tickets).toContain("support_tickets_createdAt_idx");
      expect(backups).toContain("backup_records_createdAt_idx");
    });
  });
});

describe("AB-09 Backup Evidence Unit Tests", () => {
  const base: BackupEvidenceRecord = {
    status: "VERIFIED",
    provider: "S3_COMPATIBLE",
    sizeBytes: 1024n,
    checksumSha256: "c".repeat(64),
    completedAt: new Date("2026-12-19T10:00:00.000Z"),
  };

  it("requires full evidence before accepting a VERIFIED record", () => {
    expect(evaluateBackupEvidence(base)).toEqual({
      status: "VERIFIED",
      verified: true,
      reasons: [],
    });
    expect(
      evaluateBackupEvidence({ ...base, provider: "NONE" })
    ).toMatchObject({ status: "UNVERIFIED", verified: false });
    expect(
      evaluateBackupEvidence({ ...base, sizeBytes: 0n })
    ).toMatchObject({ status: "UNVERIFIED", verified: false });
    expect(
      evaluateBackupEvidence({ ...base, checksumSha256: "short" })
    ).toMatchObject({ status: "UNVERIFIED", verified: false });
    expect(
      evaluateBackupEvidence({ ...base, completedAt: null })
    ).toMatchObject({ status: "UNVERIFIED", verified: false });
  });

  it("passes through NOT_CONFIGURED and FAILED without marking them verified", () => {
    expect(
      evaluateBackupEvidence({ ...base, status: "NOT_CONFIGURED" })
    ).toMatchObject({ status: "NOT_CONFIGURED", verified: false });
    expect(
      evaluateBackupEvidence({ ...base, status: "FAILED" })
    ).toMatchObject({ status: "FAILED", verified: false });
  });
});
