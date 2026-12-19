import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import type { AdminRoleCode } from "../generated/prisma/client.js";
import {
  createBackendTestHarness,
  type TestHarness,
} from "./helpers/test-harness.js";

const PASSWORD = "AnalyticsTestPass123!";
const HOUR_MS = 60 * 60 * 1000;

async function withHarness(
  fn: (h: TestHarness) => Promise<void>
): Promise<void> {
  const h = await createBackendTestHarness();
  try {
    await fn(h);
  } finally {
    await h.cleanup();
  }
}

async function loginAs(
  h: TestHarness,
  roleCode: AdminRoleCode
): Promise<string> {
  const result = await h.createAndAuthenticateAdmin({
    email: `${roleCode.toLowerCase()}-${randomUUID().slice(0, 8)}@pukurbondhu.test`,
    displayName: `${roleCode} Analytics Tester`,
    password: PASSWORD,
    roleCode,
  });
  return result.accessToken;
}

let phoneSequence = 0;

async function seedUser(
  h: TestHarness,
  data: {
    status?: "ACTIVE" | "SUSPENDED" | "DELETION_PENDING" | "DELETED";
    createdAt?: Date;
    lastActiveAt?: Date | null;
  } = {}
) {
  phoneSequence += 1;
  return h.prisma.user.create({
    data: {
      phone: `+88017${String(phoneSequence).padStart(8, "0")}`,
      displayNameBn: "Test User",
      displayNameEn: "Test User",
      status: data.status ?? "ACTIVE",
      createdAt: data.createdAt ?? new Date(),
      lastActiveAt: data.lastActiveAt ?? null,
    },
  });
}

async function seedFarm(
  h: TestHarness,
  params: {
    ownerUserId: string;
    district?: string;
    status?: "ACTIVE" | "ARCHIVED";
    currency?: string;
    createdAt?: Date;
    name?: string;
  }
) {
  return h.prisma.farm.create({
    data: {
      ownerUserId: params.ownerUserId,
      nameBn: params.name ?? "Test Farm",
      nameEn: params.name ?? "Test Farm",
      districtBn: params.district ?? "Dhaka",
      upazilaBn: "Savar",
      status: params.status ?? "ACTIVE",
      currency: params.currency ?? "BDT",
      createdAt: params.createdAt ?? new Date(),
    },
  });
}

async function seedSubscription(
  h: TestHarness,
  params: {
    farmId: string;
    plan?: "FREE" | "TRIAL" | "STANDARD" | "PRO" | "TEAM";
    status?: "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED" | "EXPIRED";
    monthlyPriceBdt: number | string;
  }
) {
  return h.prisma.subscription.create({
    data: {
      farmId: params.farmId,
      plan: params.plan ?? "PRO",
      status: params.status ?? "ACTIVE",
      monthlyPriceBdt: params.monthlyPriceBdt,
    },
  });
}

async function seedSession(
  h: TestHarness,
  params: {
    userId: string;
    lastSeenAt: Date;
    revokedAt?: Date | null;
  }
) {
  return h.prisma.userSession.create({
    data: {
      userId: params.userId,
      deviceId: `device-${randomUUID().slice(0, 8)}`,
      refreshTokenHash: randomUUID(),
      expiresAt: new Date(params.lastSeenAt.getTime() + 30 * 24 * HOUR_MS),
      lastSeenAt: params.lastSeenAt,
      revokedAt: params.revokedAt ?? null,
      createdAt: params.lastSeenAt,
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
    errorMessage?: string | null;
  }
) {
  return h.prisma.syncOperation.create({
    data: {
      farmId: params.farmId,
      userId: params.userId,
      deviceId: "sync-device",
      clientMutationId: randomUUID(),
      entityType: "POND",
      entityId: randomUUID(),
      operation: "CREATE",
      status: params.status,
      payloadJson: {},
      errorMessage: params.errorMessage ?? null,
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

describe("AB-05 Admin Dashboard and Analytics APIs", () => {
  it("aggregates dashboard metrics in SQL with bounded windows, local-day buckets and timezone correctness", async () => {
    await withHarness(async (h) => {
      const token = await loginAs(h, "SUPER_ADMIN");

      const windowFrom = new Date("2026-01-10T00:00:00.000Z");
      const windowTo = new Date("2026-01-12T00:00:00.000Z");

      const u1 = await seedUser(h, {
        status: "ACTIVE",
        createdAt: new Date("2026-01-10T10:00:00.000Z"),
        lastActiveAt: new Date("2026-01-10T10:05:00.000Z"),
      });
      const u2 = await seedUser(h, {
        status: "ACTIVE",
        createdAt: new Date("2026-01-10T20:00:00.000Z"),
        lastActiveAt: new Date("2026-01-10T20:05:00.000Z"),
      });
      const u3 = await seedUser(h, {
        status: "SUSPENDED",
        createdAt: new Date("2026-01-11T05:00:00.000Z"),
        lastActiveAt: new Date("2026-01-11T05:05:00.000Z"),
      });
      await seedUser(h, {
        status: "DELETED",
        createdAt: new Date("2026-01-11T06:00:00.000Z"),
        lastActiveAt: new Date("2026-01-11T06:05:00.000Z"),
      });
      const u5 = await seedUser(h, {
        status: "ACTIVE",
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
        lastActiveAt: new Date("2026-01-11T10:00:00.000Z"),
      });
      const u6 = await seedUser(h, {
        status: "ACTIVE",
        createdAt: new Date("2026-01-11T11:00:00.000Z"),
        lastActiveAt: new Date("2026-01-13T00:00:00.000Z"),
      });
      await seedUser(h, {
        status: "ACTIVE",
        createdAt: new Date("2026-01-11T12:00:00.000Z"),
        lastActiveAt: new Date("2026-01-10T23:00:00.000Z"),
      });

      await seedSession(h, {
        userId: u1.id,
        lastSeenAt: new Date("2026-01-10T10:10:00.000Z"),
      });
      await seedSession(h, {
        userId: u5.id,
        lastSeenAt: new Date("2026-01-11T10:10:00.000Z"),
      });
      await seedSession(h, {
        userId: u5.id,
        lastSeenAt: new Date("2026-01-10T21:00:00.000Z"),
      });
      await seedSession(h, {
        userId: u2.id,
        lastSeenAt: new Date("2026-01-11T01:00:00.000Z"),
        revokedAt: new Date("2026-01-11T02:00:00.000Z"),
      });
      await seedSession(h, {
        userId: u6.id,
        lastSeenAt: new Date("2026-01-13T00:00:00.000Z"),
      });
      await seedSession(h, {
        userId: u3.id,
        lastSeenAt: new Date("2026-01-11T05:30:00.000Z"),
      });
      await seedSession(h, {
        userId: u1.id,
        lastSeenAt: windowTo,
      });

      const f1 = await seedFarm(h, {
        ownerUserId: u1.id,
        district: "Dhaka",
        currency: "BDT",
        createdAt: new Date("2026-01-10T10:00:00.000Z"),
        name: "Farm 1",
      });
      const f2 = await seedFarm(h, {
        ownerUserId: u2.id,
        district: "Bogura",
        currency: "BDT",
        createdAt: new Date("2026-01-10T20:00:00.000Z"),
        name: "Farm 2",
      });
      const f3 = await seedFarm(h, {
        ownerUserId: u5.id,
        district: "Dhaka",
        currency: "USD",
        createdAt: new Date("2026-01-11T10:00:00.000Z"),
        name: "Farm 3",
      });
      const f4 = await seedFarm(h, {
        ownerUserId: u6.id,
        district: "Dhaka",
        currency: "BDT",
        status: "ARCHIVED",
        createdAt: new Date("2026-01-11T12:00:00.000Z"),
        name: "Farm 4",
      });

      const pond1 = await h.prisma.pond.create({
        data: {
          farmId: f1.id,
          nameBn: "Pond 1",
          nameEn: "Pond 1",
          areaValue: 10,
          areaDecimal: 10,
          status: "ACTIVE",
        },
      });
      await h.prisma.pond.create({
        data: {
          farmId: f1.id,
          nameBn: "Pond 2",
          nameEn: "Pond 2",
          areaValue: 10,
          areaDecimal: 10,
          status: "ACTIVE",
        },
      });
      const pond3 = await h.prisma.pond.create({
        data: {
          farmId: f2.id,
          nameBn: "Pond 3",
          nameEn: "Pond 3",
          areaValue: 10,
          areaDecimal: 10,
          status: "ACTIVE",
        },
      });
      await h.prisma.pond.create({
        data: {
          farmId: f1.id,
          nameBn: "Pond 4",
          nameEn: "Pond 4",
          areaValue: 10,
          areaDecimal: 10,
          status: "ARCHIVED",
        },
      });

      await h.prisma.cultureCycle.create({
        data: {
          farmId: f1.id,
          pondId: pond1.id,
          nameBn: "Cycle 1",
          cultureMethodBn: "Semi-intensive",
          speciesIds: ["PANGAS"],
          speciesBn: "Pangas",
          speciesEn: "Pangas",
          startDate: new Date("2026-01-01T00:00:00.000Z"),
          status: "ACTIVE",
        },
      });
      await h.prisma.cultureCycle.create({
        data: {
          farmId: f2.id,
          pondId: pond3.id,
          nameBn: "Cycle 2",
          cultureMethodBn: "Semi-intensive",
          speciesIds: ["PANGAS"],
          speciesBn: "Pangas",
          speciesEn: "Pangas",
          startDate: new Date("2026-01-01T00:00:00.000Z"),
          status: "ACTIVE",
        },
      });
      await h.prisma.cultureCycle.create({
        data: {
          farmId: f1.id,
          pondId: pond1.id,
          nameBn: "Cycle 3",
          cultureMethodBn: "Semi-intensive",
          speciesIds: ["PANGAS"],
          speciesBn: "Pangas",
          speciesEn: "Pangas",
          startDate: new Date("2026-01-01T00:00:00.000Z"),
          status: "CLOSED",
        },
      });

      await seedSubscription(h, {
        farmId: f1.id,
        plan: "PRO",
        status: "ACTIVE",
        monthlyPriceBdt: 0.1,
      });
      await seedSubscription(h, {
        farmId: f2.id,
        plan: "FREE",
        status: "TRIALING",
        monthlyPriceBdt: 0,
      });
      await seedSubscription(h, {
        farmId: f3.id,
        plan: "PRO",
        status: "ACTIVE",
        monthlyPriceBdt: 10.5,
      });
      await seedSubscription(h, {
        farmId: f4.id,
        plan: "PRO",
        status: "CANCELED",
        monthlyPriceBdt: 5,
      });

      await seedSyncOperation(h, {
        farmId: f1.id,
        userId: u1.id,
        status: "FAILED",
        createdAt: new Date("2026-01-11T10:00:00.000Z"),
      });
      await seedSyncOperation(h, {
        farmId: f1.id,
        userId: u1.id,
        status: "CONFLICT",
        createdAt: new Date("2026-01-02T10:00:00.000Z"),
      });
      await seedSyncOperation(h, {
        farmId: f1.id,
        userId: u1.id,
        status: "APPLIED",
        createdAt: new Date("2026-01-11T11:00:00.000Z"),
      });

      await seedMetric(h, {
        statusCode: 200,
        durationMs: 10,
        createdAt: new Date("2026-01-10T12:00:00.000Z"),
      });
      await seedMetric(h, {
        statusCode: 404,
        durationMs: 20,
        createdAt: new Date("2026-01-11T12:00:00.000Z"),
      });
      await seedMetric(h, {
        statusCode: 500,
        durationMs: 30,
        createdAt: new Date("2026-01-11T23:59:59.000Z"),
      });
      await seedMetric(h, {
        statusCode: 503,
        durationMs: 40,
        createdAt: windowTo,
      });
      await seedMetric(h, {
        statusCode: 500,
        durationMs: 50,
        createdAt: new Date("2026-01-12T00:00:00.001Z"),
      });

      const windowQuery =
        "from=2026-01-10T00:00:00.000Z&to=2026-01-12T00:00:00.000Z&days=2&tz=Asia/Dhaka";

      const overview = await request(h.app)
        .get(`/api/v1/admin/dashboard/overview?${windowQuery}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(overview.body.window).toMatchObject({
        days: 2,
        timezone: "Asia/Dhaka",
        from: windowFrom.toISOString(),
        to: windowTo.toISOString(),
      });
      expect(overview.body.metrics).toEqual({
        registeredUsers: 6,
        activeFarms: 3,
        registeredPonds: 3,
        activeCultureCycles: 2,
        activeSubscriptions: 2,
        trialSubscriptions: 1,
        dailyActiveUsers: 1,
        monthlyActiveUsers: 4,
        newRegistrations: 6,
        failedSyncCount: 2,
        failedSyncCountInWindow: 1,
        apiErrorRatePct: 50,
        apiSampleCount: 4,
      });
      expect(overview.body.isEmpty).toBe(false);

      const userAnalytics = await request(h.app)
        .get(`/api/v1/admin/dashboard/user-analytics?${windowQuery}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(userAnalytics.body.totalActiveUsers).toBe(5);
      expect(userAnalytics.body.isEmpty).toBe(false);
      expect(userAnalytics.body.series).toEqual([
        { date: "2026-01-10", registrations: 1, activeUsers: 1, activeSessions: 1 },
        { date: "2026-01-11", registrations: 5, activeUsers: 3, activeSessions: 3 },
        { date: "2026-01-12", registrations: 0, activeUsers: 0, activeSessions: 1 },
      ]);

      const userAnalyticsUtc = await request(h.app)
        .get(
          "/api/v1/admin/dashboard/user-analytics?from=2026-01-10T00:00:00.000Z&to=2026-01-12T00:00:00.000Z&days=2&tz=UTC"
        )
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(userAnalyticsUtc.body.series).toEqual([
        { date: "2026-01-10", registrations: 2, activeUsers: 3, activeSessions: 2 },
        { date: "2026-01-11", registrations: 4, activeUsers: 1, activeSessions: 2 },
        { date: "2026-01-12", registrations: 0, activeUsers: 0, activeSessions: 1 },
      ]);

      const farmAnalytics = await request(h.app)
        .get(`/api/v1/admin/dashboard/farm-analytics?${windowQuery}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(farmAnalytics.body).toMatchObject({
        totalActiveFarms: 3,
        totalActivePonds: 3,
        totalActiveCycles: 2,
        isEmpty: false,
      });
      expect(farmAnalytics.body.byDistrict).toEqual([
        { district: "Dhaka", count: 2 },
        { district: "Bogura", count: 1 },
      ]);
      expect(farmAnalytics.body.registrationsSeries).toEqual([
        { date: "2026-01-10", count: 1 },
        { date: "2026-01-11", count: 2 },
      ]);

      const subscriptions = await request(h.app)
        .get("/api/v1/admin/dashboard/subscription-analytics")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(subscriptions.body).toMatchObject({
        totalSubscriptions: 4,
        activeMrrBdt: 0.1,
        currency: null,
        contractedMrr: null,
        collectedRevenue: null,
        recognizedRevenue: null,
        revenueDataStatus: "NO_BILLING_LEDGER",
        isEmpty: false,
        byPlan: { PRO: 3, FREE: 1 },
        byStatus: { ACTIVE: 2, TRIALING: 1, CANCELED: 1 },
        byCurrency: [
          {
            currency: "BDT",
            subscriptionCount: 3,
            activeSubscriptions: 1,
            contractedMrr: "0.10",
          },
          {
            currency: "USD",
            subscriptionCount: 1,
            activeSubscriptions: 1,
            contractedMrr: "10.50",
          },
        ],
      });

      const health = await request(h.app)
        .get("/api/v1/admin/dashboard/system-health")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(health.body.sync).toEqual({
        failedCount: 1,
        conflictCount: 1,
        failedLastHour: 0,
        conflictLastHour: 0,
      });
      expect(health.body.backups).toEqual({
        status: "NOT_CONFIGURED",
        lastBackupAt: null,
      });
    });
  });

  it("returns honest zero-data states without fabricating revenue or rates", async () => {
    await withHarness(async (h) => {
      const token = await loginAs(h, "SUPER_ADMIN");
      const windowQuery =
        "from=2025-01-01T00:00:00.000Z&to=2025-01-02T00:00:00.000Z&days=1&tz=Asia/Dhaka";

      const overview = await request(h.app)
        .get(`/api/v1/admin/dashboard/overview?${windowQuery}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(overview.body.metrics).toEqual({
        registeredUsers: 0,
        activeFarms: 0,
        registeredPonds: 0,
        activeCultureCycles: 0,
        activeSubscriptions: 0,
        trialSubscriptions: 0,
        dailyActiveUsers: 0,
        monthlyActiveUsers: 0,
        newRegistrations: 0,
        failedSyncCount: 0,
        failedSyncCountInWindow: 0,
        apiErrorRatePct: null,
        apiSampleCount: 0,
      });
      expect(overview.body.isEmpty).toBe(true);

      const userAnalytics = await request(h.app)
        .get(`/api/v1/admin/dashboard/user-analytics?${windowQuery}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(userAnalytics.body).toMatchObject({
        totalActiveUsers: 0,
        isEmpty: true,
        series: [],
      });

      const farmAnalytics = await request(h.app)
        .get(`/api/v1/admin/dashboard/farm-analytics?${windowQuery}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(farmAnalytics.body).toMatchObject({
        totalActiveFarms: 0,
        totalActivePonds: 0,
        totalActiveCycles: 0,
        isEmpty: true,
        byDistrict: [],
        registrationsSeries: [],
      });

      const subscriptions = await request(h.app)
        .get("/api/v1/admin/dashboard/subscription-analytics")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(subscriptions.body).toMatchObject({
        totalSubscriptions: 0,
        activeMrrBdt: 0,
        currency: null,
        contractedMrr: null,
        collectedRevenue: null,
        recognizedRevenue: null,
        revenueDataStatus: "NO_BILLING_LEDGER",
        isEmpty: true,
        byPlan: {},
        byStatus: {},
        byCurrency: [],
      });
      expect(subscriptions.body.requestId).toBeTruthy();

      await h.prisma.apiRequestMetricLog.deleteMany();
      const health = await request(h.app)
        .get("/api/v1/admin/dashboard/system-health")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(health.body.api).toEqual({
        sampleCount: 0,
        errorRatePct: null,
        avgLatencyMs: null,
      });
      expect(health.body.sync).toEqual({
        failedCount: 0,
        conflictCount: 0,
        failedLastHour: 0,
        conflictLastHour: 0,
      });
      expect(health.body.backups).toEqual({
        status: "NOT_CONFIGURED",
        lastBackupAt: null,
      });

      await h.prisma.apiRequestMetricLog.deleteMany();
      const monitoring = await request(h.app)
        .get("/api/v1/admin/monitoring/overview?hours=24")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(monitoring.body.apiLatency).toEqual({
        status: "NO_SAMPLES_IN_WINDOW",
        sampleCount: 0,
        avgMs: null,
        p95Ms: null,
      });
      expect(monitoring.body.apiErrorRate).toEqual({
        status: "NO_SAMPLES_IN_WINDOW",
        totalRequests: 0,
        serverError5xx: 0,
        clientError4xx: 0,
        errorRatePct: null,
      });
      expect(monitoring.body.syncQueue).toEqual({
        appliedTotal: 0,
        failedTotal: 0,
        conflictTotal: 0,
        appliedInWindow: 0,
        failedInWindow: 0,
        conflictInWindow: 0,
      });
      expect(monitoring.body.failedSynchronization).toEqual([]);
      expect(monitoring.body.storageUsage).toMatchObject({
        attachmentCount: 0,
        attachmentBytes: 0,
      });
    });
  });
});

describe("AB-05 Admin Analytics Precision and Authorization", () => {
  it("keeps decimal monetary precision and derives subscription currency from farm data", async () => {
    await withHarness(async (h) => {
      const token = await loginAs(h, "FINANCE_ADMIN");
      const owner = await seedUser(h);

      const farmA = await seedFarm(h, { ownerUserId: owner.id, currency: "BDT" });
      const farmB = await seedFarm(h, { ownerUserId: owner.id, currency: "BDT" });
      await seedSubscription(h, {
        farmId: farmA.id,
        status: "ACTIVE",
        monthlyPriceBdt: 0.1,
      });
      await seedSubscription(h, {
        farmId: farmB.id,
        status: "ACTIVE",
        monthlyPriceBdt: 0.2,
      });

      const singleCurrency = await request(h.app)
        .get("/api/v1/admin/dashboard/subscription-analytics")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(singleCurrency.body.activeMrrBdt).toBe(0.3);
      expect(singleCurrency.body.contractedMrr).toBe("0.30");
      expect(singleCurrency.body.currency).toBe("BDT");
      expect(singleCurrency.body.byCurrency).toEqual([
        {
          currency: "BDT",
          subscriptionCount: 2,
          activeSubscriptions: 2,
          contractedMrr: "0.30",
        },
      ]);
      expect(singleCurrency.body.collectedRevenue).toBeNull();
      expect(singleCurrency.body.recognizedRevenue).toBeNull();
      expect(singleCurrency.body.revenueDataStatus).toBe("NO_BILLING_LEDGER");

      const largeFarm = await seedFarm(h, { ownerUserId: owner.id, currency: "BDT" });
      const tinyFarm = await seedFarm(h, { ownerUserId: owner.id, currency: "BDT" });
      await seedSubscription(h, {
        farmId: largeFarm.id,
        status: "ACTIVE",
        monthlyPriceBdt: "9999999999.99",
      });
      await seedSubscription(h, {
        farmId: tinyFarm.id,
        status: "ACTIVE",
        monthlyPriceBdt: "0.01",
      });

      const precise = await request(h.app)
        .get("/api/v1/admin/dashboard/subscription-analytics")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(precise.body.activeMrrBdt).toBe(10000000000.3);
      expect(precise.body.contractedMrr).toBe("10000000000.30");

      const usdFarm = await seedFarm(h, { ownerUserId: owner.id, currency: "USD" });
      await seedSubscription(h, {
        farmId: usdFarm.id,
        status: "ACTIVE",
        monthlyPriceBdt: "10.50",
      });

      const mixed = await request(h.app)
        .get("/api/v1/admin/dashboard/subscription-analytics")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(mixed.body.activeMrrBdt).toBe(10000000000.3);
      expect(mixed.body.currency).toBeNull();
      expect(mixed.body.contractedMrr).toBeNull();
      expect(mixed.body.byCurrency).toEqual([
        {
          currency: "BDT",
          subscriptionCount: 4,
          activeSubscriptions: 4,
          contractedMrr: "10000000000.30",
        },
        {
          currency: "USD",
          subscriptionCount: 1,
          activeSubscriptions: 1,
          contractedMrr: "10.50",
        },
      ]);
    });
  });

  it("enforces granular RBAC so content and support roles cannot read finance or restricted system metrics", async () => {
    await withHarness(async (h) => {
      const owner = await seedUser(h);
      const farm = await seedFarm(h, { ownerUserId: owner.id });
      await seedSubscription(h, {
        farmId: farm.id,
        status: "ACTIVE",
        monthlyPriceBdt: 299,
      });

      const content = await loginAs(h, "CONTENT_MANAGER");
      const support = await loginAs(h, "SUPPORT_AGENT");
      const operations = await loginAs(h, "OPERATIONS_ADMIN");
      const finance = await loginAs(h, "FINANCE_ADMIN");

      const contentOverview = await request(h.app)
        .get("/api/v1/admin/dashboard/overview")
        .set("Authorization", `Bearer ${content}`)
        .expect(200);
      expect(contentOverview.body.metrics).toEqual({});

      for (const path of [
        "/api/v1/admin/dashboard/user-analytics",
        "/api/v1/admin/dashboard/farm-analytics",
        "/api/v1/admin/dashboard/subscription-analytics",
        "/api/v1/admin/dashboard/system-health",
        "/api/v1/admin/dashboard/recent-activities",
        "/api/v1/admin/monitoring/overview",
      ]) {
        const denied = await request(h.app)
          .get(path)
          .set("Authorization", `Bearer ${content}`)
          .expect(403);
        expect(denied.body.code).toBe("ADMIN_PERMISSION_DENIED");
      }

      const supportOverview = await request(h.app)
        .get("/api/v1/admin/dashboard/overview")
        .set("Authorization", `Bearer ${support}`)
        .expect(200);
      expect(supportOverview.body.metrics.registeredUsers).toBe(1);
      expect(supportOverview.body.metrics.activeFarms).toBe(1);
      expect(supportOverview.body.metrics.activeSubscriptions).toBeUndefined();
      expect(supportOverview.body.metrics.trialSubscriptions).toBeUndefined();
      expect(supportOverview.body.metrics.failedSyncCount).toBeUndefined();
      expect(supportOverview.body.metrics.apiSampleCount).toBeUndefined();
      expect(supportOverview.body.metrics.apiErrorRatePct).toBeUndefined();

      await request(h.app)
        .get("/api/v1/admin/dashboard/user-analytics")
        .set("Authorization", `Bearer ${support}`)
        .expect(200);
      await request(h.app)
        .get("/api/v1/admin/dashboard/farm-analytics")
        .set("Authorization", `Bearer ${support}`)
        .expect(200);
      for (const path of [
        "/api/v1/admin/dashboard/subscription-analytics",
        "/api/v1/admin/dashboard/system-health",
        "/api/v1/admin/dashboard/recent-activities",
        "/api/v1/admin/monitoring/overview",
      ]) {
        await request(h.app)
          .get(path)
          .set("Authorization", `Bearer ${support}`)
          .expect(403);
      }

      const operationsOverview = await request(h.app)
        .get("/api/v1/admin/dashboard/overview")
        .set("Authorization", `Bearer ${operations}`)
        .expect(200);
      expect(operationsOverview.body.metrics.activeSubscriptions).toBe(1);
      expect(operationsOverview.body.metrics.failedSyncCount).toBe(0);
      await request(h.app)
        .get("/api/v1/admin/dashboard/subscription-analytics")
        .set("Authorization", `Bearer ${operations}`)
        .expect(403);
      await request(h.app)
        .get("/api/v1/admin/monitoring/overview")
        .set("Authorization", `Bearer ${operations}`)
        .expect(200);

      const financeOverview = await request(h.app)
        .get("/api/v1/admin/dashboard/overview")
        .set("Authorization", `Bearer ${finance}`)
        .expect(200);
      expect(financeOverview.body.metrics.registeredUsers).toBeUndefined();
      expect(financeOverview.body.metrics.activeFarms).toBe(1);
      expect(financeOverview.body.metrics.activeSubscriptions).toBe(1);
      await request(h.app)
        .get("/api/v1/admin/dashboard/subscription-analytics")
        .set("Authorization", `Bearer ${finance}`)
        .expect(200);
      await request(h.app)
        .get("/api/v1/admin/dashboard/user-analytics")
        .set("Authorization", `Bearer ${finance}`)
        .expect(403);
      await request(h.app)
        .get("/api/v1/admin/dashboard/farm-analytics")
        .set("Authorization", `Bearer ${finance}`)
        .expect(200);
    });
  });
});

describe("AB-05 Admin Monitoring and Query Performance", () => {
  it("computes monitoring percentiles and windowed sync counts in SQL and redacts failed sync errors", async () => {
    await withHarness(async (h) => {
      const token = await loginAs(h, "SUPER_ADMIN");
      const owner = await seedUser(h);
      const farm = await seedFarm(h, { ownerUserId: owner.id });
      const now = Date.now();

      await seedSyncOperation(h, {
        farmId: farm.id,
        userId: owner.id,
        status: "APPLIED",
        createdAt: new Date(now - 10 * 60 * 1000),
      });
      const redactedSync = await seedSyncOperation(h, {
        farmId: farm.id,
        userId: owner.id,
        status: "FAILED",
        createdAt: new Date(now - 5 * 60 * 1000),
        errorMessage:
          "Sync failed for +8801712345678 email rafiq@example.com token=abc123secret Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature123456",
      });
      const longSync = await seedSyncOperation(h, {
        farmId: farm.id,
        userId: owner.id,
        status: "CONFLICT",
        createdAt: new Date(now - 2 * HOUR_MS),
        errorMessage: `Version conflict ${"x".repeat(400)}`,
      });
      await seedSyncOperation(h, {
        farmId: farm.id,
        userId: owner.id,
        status: "FAILED",
        createdAt: new Date(now - 30 * HOUR_MS),
      });

      await h.prisma.attachment.createMany({
        data: [
          {
            farmId: farm.id,
            ownerEntityType: "FARM",
            ownerEntityId: farm.id,
            storageKey: `attachments/${randomUUID()}`,
            mimeType: "image/jpeg",
            sizeBytes: 1000,
            checksumSha256: "a".repeat(64),
            uploadedByUserId: owner.id,
          },
          {
            farmId: farm.id,
            ownerEntityType: "FARM",
            ownerEntityId: farm.id,
            storageKey: `attachments/${randomUUID()}`,
            mimeType: "image/jpeg",
            sizeBytes: 2500,
            checksumSha256: "b".repeat(64),
            uploadedByUserId: owner.id,
          },
        ],
      });
      await h.prisma.backupRecord.create({
        data: {
          backupType: "FULL",
          provider: "LOCAL",
          status: "VERIFIED",
          sizeBytes: 4096,
          checksumSha256: "a".repeat(64),
          completedAt: new Date(now - 19 * 60 * 1000),
          createdAt: new Date(now - 20 * 60 * 1000),
        },
      });

      await h.prisma.apiRequestMetricLog.deleteMany();
      const recentMetrics: Array<[number, number, number]> = [
        [200, 10, 10],
        [200, 20, 15],
        [404, 30, 20],
        [500, 40, 25],
        [500, 100, 30],
      ];
      for (const [statusCode, durationMs, minutesAgo] of recentMetrics) {
        await seedMetric(h, {
          statusCode,
          durationMs,
          createdAt: new Date(now - minutesAgo * 60 * 1000),
        });
      }

      const oneHour = await request(h.app)
        .get("/api/v1/admin/monitoring/overview?hours=1")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(oneHour.body.apiLatency).toEqual({
        status: "MEASURED",
        sampleCount: 5,
        avgMs: 40,
        p95Ms: 88,
      });
      expect(oneHour.body.apiErrorRate).toEqual({
        status: "MEASURED",
        totalRequests: 5,
        serverError5xx: 2,
        clientError4xx: 1,
        errorRatePct: 40,
      });
      expect(oneHour.body.syncQueue).toEqual({
        appliedTotal: 1,
        failedTotal: 2,
        conflictTotal: 1,
        appliedInWindow: 1,
        failedInWindow: 1,
        conflictInWindow: 0,
      });

      const failedRows = oneHour.body.failedSynchronization as Array<{
        id: string;
        errorMessage: string | null;
      }>;
      const redactedRow = failedRows.find((row) => row.id === redactedSync.id);
      expect(redactedRow?.errorMessage).toBeTruthy();
      expect(redactedRow?.errorMessage).not.toContain("+8801712345678");
      expect(redactedRow?.errorMessage).not.toContain("rafiq@example.com");
      expect(redactedRow?.errorMessage).not.toContain("abc123secret");
      expect(redactedRow?.errorMessage).not.toContain("eyJhbGciOiJIUzI1NiJ9");
      expect(redactedRow?.errorMessage).toContain("[REDACTED_PHONE]");
      expect(redactedRow?.errorMessage).toContain("[REDACTED_EMAIL]");
      expect(redactedRow?.errorMessage).toContain("[REDACTED_TOKEN]");

      const longRow = failedRows.find((row) => row.id === longSync.id);
      expect(longRow?.errorMessage?.length).toBeLessThanOrEqual(240);
      expect(longRow?.errorMessage?.endsWith("...[truncated]")).toBe(true);

      expect(oneHour.body.storageUsage).toMatchObject({
        attachmentCount: 2,
        attachmentBytes: 3500,
        objectStorageProvider: "NOT_CONFIGURED",
      });
      expect(oneHour.body.backupStatus).toMatchObject({
        status: "VERIFIED",
        provider: "LOCAL",
      });

      await h.prisma.apiRequestMetricLog.deleteMany();
      for (const [statusCode, durationMs, minutesAgo] of recentMetrics) {
        await seedMetric(h, {
          statusCode,
          durationMs,
          createdAt: new Date(now - minutesAgo * 60 * 1000),
        });
      }
      await seedMetric(h, {
        statusCode: 500,
        durationMs: 500,
        createdAt: new Date(now - 2 * HOUR_MS),
      });
      await seedMetric(h, {
        statusCode: 500,
        durationMs: 600,
        createdAt: new Date(now + HOUR_MS),
      });

      const twentyFourHours = await request(h.app)
        .get("/api/v1/admin/monitoring/overview?hours=24")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(twentyFourHours.body.apiLatency).toEqual({
        status: "MEASURED",
        sampleCount: 6,
        avgMs: 117,
        p95Ms: 400,
      });
      expect(twentyFourHours.body.apiErrorRate).toEqual({
        status: "MEASURED",
        totalRequests: 6,
        serverError5xx: 3,
        clientError4xx: 1,
        errorRatePct: 50,
      });
      expect(twentyFourHours.body.syncQueue).toEqual({
        appliedTotal: 1,
        failedTotal: 2,
        conflictTotal: 1,
        appliedInWindow: 1,
        failedInWindow: 1,
        conflictInWindow: 1,
      });

      await h.prisma.apiRequestMetricLog.deleteMany();
      for (const [statusCode, durationMs, minutesAgo] of recentMetrics) {
        await seedMetric(h, {
          statusCode,
          durationMs,
          createdAt: new Date(now - minutesAgo * 60 * 1000),
        });
      }

      const systemHealth = await request(h.app)
        .get("/api/v1/admin/dashboard/system-health")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(systemHealth.body.api).toEqual({
        sampleCount: 5,
        errorRatePct: 40,
        avgLatencyMs: 40,
      });
      expect(systemHealth.body.sync).toEqual({
        failedCount: 2,
        conflictCount: 1,
        failedLastHour: 1,
        conflictLastHour: 0,
      });
      expect(systemHealth.body.backups).toMatchObject({ status: "VERIFIED" });
    });
  });

  it("bounds large analytics responses and uses additive indexes in query plans", async () => {
    await withHarness(async (h) => {
      const token = await loginAs(h, "SUPER_ADMIN");
      const now = Date.now();
      const owner = await seedUser(h);

      await h.prisma.user.createMany({
        data: Array.from({ length: 300 }, (_, index) => ({
          phone: `+88018${String(index).padStart(8, "0")}`,
          displayNameBn: "Bulk User",
          displayNameEn: "Bulk User",
          status: "ACTIVE" as const,
          createdAt: new Date(now - (index % 20) * 24 * HOUR_MS),
          lastActiveAt: new Date(now - (index % 10) * HOUR_MS),
        })),
      });

      await h.prisma.farm.createMany({
        data: Array.from({ length: 120 }, (_, index) => ({
          ownerUserId: owner.id,
          nameBn: `Bulk Farm ${index}`,
          nameEn: `Bulk Farm ${index}`,
          districtBn: `District ${String(index).padStart(3, "0")}`,
          upazilaBn: "Savar",
          status: "ACTIVE" as const,
          createdAt: new Date(now - (index % 20) * 24 * HOUR_MS),
        })),
      });

      const firstFarm = await h.prisma.farm.findFirstOrThrow({
        where: { ownerUserId: owner.id },
      });
      await h.prisma.syncOperation.createMany({
        data: Array.from({ length: 40 }, () => ({
          farmId: firstFarm.id,
          userId: owner.id,
          deviceId: "bulk-device",
          clientMutationId: randomUUID(),
          entityType: "POND",
          entityId: randomUUID(),
          operation: "CREATE" as const,
          status: "FAILED" as const,
          payloadJson: {},
          createdAt: new Date(now - 5 * 60 * 1000),
        })),
      });

      const overview = await request(h.app)
        .get("/api/v1/admin/dashboard/overview?days=30&tz=Asia/Dhaka")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(overview.body.metrics.registeredUsers).toBe(301);
      expect(overview.body.metrics.activeFarms).toBe(120);

      const userAnalytics = await request(h.app)
        .get("/api/v1/admin/dashboard/user-analytics?days=30&tz=Asia/Dhaka")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(userAnalytics.body.series.length).toBeLessThanOrEqual(31);
      const registrationTotal = userAnalytics.body.series.reduce(
        (sum: number, row: { registrations: number }) => sum + row.registrations,
        0
      );
      expect(registrationTotal).toBe(301);

      const farmAnalytics = await request(h.app)
        .get("/api/v1/admin/dashboard/farm-analytics?days=30&tz=Asia/Dhaka")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(farmAnalytics.body.totalActiveFarms).toBe(120);
      expect(farmAnalytics.body.byDistrict.length).toBe(100);
      expect(farmAnalytics.body.registrationsSeries.length).toBeLessThanOrEqual(31);

      await h.prisma.apiRequestMetricLog.deleteMany();
      await h.prisma.apiRequestMetricLog.createMany({
        data: Array.from({ length: 150 }, (_, index) => ({
          routeGroup: "mobile",
          method: "GET",
          pathPattern: "/api/v1/farms",
          statusCode: index % 10 === 0 ? 500 : 200,
          durationMs: 10 + (index % 50),
          source: "MOBILE",
          createdAt: new Date(now - (index % 30) * 60 * 1000),
        })),
      });

      const monitoring = await request(h.app)
        .get("/api/v1/admin/monitoring/overview?hours=1")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(monitoring.body.apiLatency.sampleCount).toBe(150);
      expect(monitoring.body.failedSynchronization.length).toBe(25);
      expect(monitoring.body.syncQueue.failedTotal).toBe(40);

      async function explain(sql: string, params: unknown[]): Promise<string> {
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

      const from = new Date(now - 30 * 24 * HOUR_MS);
      const to = new Date(now);
      const plans = {
        activeUsers: await explain(
          `SELECT COUNT(*)::int FROM "users" WHERE "status" = 'ACTIVE' AND "lastActiveAt" >= $1 AND "lastActiveAt" <= $2`,
          [from, to]
        ),
        registrations: await explain(
          `SELECT COUNT(*)::int FROM "users" WHERE "createdAt" >= $1 AND "createdAt" <= $2`,
          [from, to]
        ),
        sessions: await explain(
          `SELECT COUNT(*)::int FROM "user_sessions" WHERE "lastSeenAt" >= $1 AND "lastSeenAt" <= $2`,
          [from, to]
        ),
        farms: await explain(
          `SELECT COUNT(*)::int FROM "farms" WHERE "status" = 'ACTIVE' AND "createdAt" >= $1 AND "createdAt" <= $2`,
          [from, to]
        ),
        apiMetrics: await explain(
          `SELECT COUNT(*)::int FROM "api_request_metric_logs" WHERE "createdAt" >= $1 AND "createdAt" <= $2`,
          [from, to]
        ),
        auditLogs: await explain(
          `SELECT COUNT(*)::int FROM "admin_audit_logs" WHERE "createdAt" >= $1 AND "createdAt" <= $2`,
          [from, to]
        ),
      };

      expect(plans.activeUsers).toContain("users_status_lastActiveAt_idx");
      expect(plans.registrations).toContain("users_createdAt_idx");
      expect(plans.sessions).toContain("user_sessions_lastSeenAt_idx");
      expect(plans.farms).toContain("farms_status_createdAt_idx");
      expect(plans.apiMetrics).toContain("api_request_metric_logs_createdAt_idx");
      expect(plans.auditLogs).toContain("admin_audit_logs_createdAt_idx");
    });
  });

  it("validates timezone, explicit ranges and max span while preserving days fallback", async () => {
    await withHarness(async (h) => {
      const token = await loginAs(h, "SUPER_ADMIN");

      const fallback = await request(h.app)
        .get("/api/v1/admin/dashboard/overview?days=999")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(fallback.body.window.days).toBe(30);

      const invalidTimezone = await request(h.app)
        .get("/api/v1/admin/dashboard/overview?tz=Mars/Olympus")
        .set("Authorization", `Bearer ${token}`)
        .expect(422);
      expect(invalidTimezone.body.code).toBe("VALIDATION_ERROR");
      expect(invalidTimezone.body.fieldErrors.tz).toBeTruthy();

      const invalidFrom = await request(h.app)
        .get("/api/v1/admin/dashboard/overview?from=not-a-date")
        .set("Authorization", `Bearer ${token}`)
        .expect(422);
      expect(invalidFrom.body.fieldErrors.from).toBeTruthy();

      const reversed = await request(h.app)
        .get(
          "/api/v1/admin/dashboard/overview?from=2026-01-12T00:00:00.000Z&to=2026-01-10T00:00:00.000Z"
        )
        .set("Authorization", `Bearer ${token}`)
        .expect(422);
      expect(reversed.body.fieldErrors.from).toBeTruthy();

      const tooWide = await request(h.app)
        .get(
          "/api/v1/admin/dashboard/overview?from=2024-01-01T00:00:00.000Z&to=2026-01-01T00:00:00.000Z"
        )
        .set("Authorization", `Bearer ${token}`)
        .expect(422);
      expect(tooWide.body.fieldErrors.from).toBeTruthy();

      const exact = await request(h.app)
        .get(
          "/api/v1/admin/dashboard/user-analytics?from=2026-01-10T00:00:00.000Z&to=2026-01-12T00:00:00.000Z&tz=UTC"
        )
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(exact.body.window.from).toBe("2026-01-10T00:00:00.000Z");
      expect(exact.body.window.to).toBe("2026-01-12T00:00:00.000Z");
      expect(exact.body.window.timezone).toBe("UTC");
    });
  });
});
