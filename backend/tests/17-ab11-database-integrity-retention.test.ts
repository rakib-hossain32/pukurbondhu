import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { hashPassword } from "../src/common/security/crypto.js";
import {
  MAX_RETENTION_BATCH_SIZE,
  RetentionService,
} from "../src/database/retention/retention.service.js";
import { reportsService } from "../src/modules/reports/services/reports.service.js";
import {
  createBackendTestHarness,
  type TestHarness,
} from "./helpers/test-harness.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const PASSWORD = "Ab11StrongPassword123!";

let phoneSequence = 0;

function nextPhone(): string {
  phoneSequence += 1;
  return `+88019${String(phoneSequence).padStart(8, "0")}`;
}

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

async function seedUser(h: TestHarness) {
  return h.prisma.user.create({
    data: {
      phone: nextPhone(),
      displayNameBn: "AB11 User",
      displayNameEn: "AB11 User",
    },
  });
}

async function seedFarm(
  h: TestHarness,
  ownerUserId: string,
  overrides: { currency?: string; name?: string } = {}
) {
  return h.prisma.farm.create({
    data: {
      ownerUserId,
      nameBn: overrides.name ?? "AB11 Farm",
      nameEn: overrides.name ?? "AB11 Farm",
      districtBn: "Dhaka",
      upazilaBn: "Savar",
      currency: overrides.currency ?? "BDT",
    },
  });
}

async function seedPond(h: TestHarness, farmId: string, name: string) {
  return h.prisma.pond.create({
    data: {
      farmId,
      nameBn: name,
      nameEn: name,
      areaValue: 1,
      areaDecimal: 1,
    },
  });
}

async function seedMember(h: TestHarness, farmId: string) {
  return h.prisma.farmMember.create({
    data: {
      farmId,
      nameBn: "AB11 Member",
      phone: nextPhone(),
      role: "WORKER",
    },
  });
}

async function seedCycle(
  h: TestHarness,
  params: {
    farmId: string;
    pondId: string;
    status?: "ACTIVE" | "CLOSED";
    name?: string;
  }
) {
  return h.prisma.cultureCycle.create({
    data: {
      farmId: params.farmId,
      pondId: params.pondId,
      nameBn: params.name ?? "AB11 Cycle",
      cultureMethodBn: "Semi-intensive",
      speciesIds: ["PANGAS"],
      speciesBn: "Pangas",
      speciesEn: "Pangas",
      startDate: new Date("2026-01-01T00:00:00.000Z"),
      status: params.status ?? "ACTIVE",
    },
  });
}

async function explain(
  h: TestHarness,
  sql: string,
  params: unknown[] = []
): Promise<string> {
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

const AB11_INDEXES = [
  "farm_members_phone_inviteStatus_userId_idx",
  "member_pond_scope_pondId_idx",
  "fish_transfers_fromCycleId_idx",
  "fish_transfers_toCycleId_idx",
  "notifications_campaignId_userId_idx",
  "audit_events_farmId_createdAt_idx",
  "subscriptions_updatedAt_idx",
  "admin_accounts_createdAt_idx",
  "admin_audit_logs_requestId_idx",
  "admin_audit_logs_result_createdAt_idx",
  "notification_deliveries_channel_status_nextAttemptAt_idx",
  "invoices_farmId_createdAt_idx",
  "refund_requests_farmId_createdAt_idx",
  "user_sessions_expiresAt_idx",
  "admin_sessions_expiresAt_idx",
  "otp_challenges_expiresAt_idx",
  "culture_cycles_one_active_per_pond_key",
];

describe("AB-11 Database Optimization, Integrity and Tenant Security", () => {
  it("applies migration 0010 with all additive indexes, constraints and triggers", async () => {
    await withHarness(async (h) => {
      expect(h.appliedMigrations.at(-1)).toBe(
        "0010_ab11_database_integrity_retention"
      );

      const indexRows = await h.pglite.query<{ indexname: string }>(
        `SELECT indexname FROM pg_indexes WHERE schemaname = 'public'`
      );
      const indexNames = new Set(indexRows.rows.map((row) => row.indexname));
      for (const indexName of AB11_INDEXES) {
        expect(indexNames.has(indexName), `missing index ${indexName}`).toBe(true);
      }

      const constraintRows = await h.pglite.query<{ conname: string }>(
        `SELECT conname FROM pg_constraint WHERE conname = 'subscriptions_monthly_price_nonneg'`
      );
      expect(constraintRows.rows).toHaveLength(1);

      const triggerRows = await h.pglite.query<{ tgname: string }>(
        `SELECT tgname FROM pg_trigger WHERE NOT tgisinternal`
      );
      const triggerNames = new Set(triggerRows.rows.map((row) => row.tgname));
      for (const triggerName of [
        "trg_member_pond_scope_tenant_consistency",
        "trg_culture_cycles_tenant_consistency",
        "trg_sales_tenant_consistency",
        "trg_payments_tenant_consistency",
        "trg_support_access_grants_tenant_consistency",
        "trg_invoices_tenant_consistency",
        "trg_billing_payments_tenant_consistency",
        "trg_admin_audit_logs_no_truncate",
        "trg_audit_events_no_truncate",
        "trg_billing_payments_no_truncate",
        "trg_platform_verification_records_no_truncate",
        "trg_content_revisions_no_truncate",
      ]) {
        expect(triggerNames.has(triggerName), `missing trigger ${triggerName}`).toBe(
          true
        );
      }
    });
  });

  it("uses the AB-11 indexes for bounded lookup, analytics and retention queries", async () => {
    await withHarness(async (h) => {
      const cases: Array<{ index: string; sql: string; params?: unknown[] }> = [
        {
          index: "farm_members_phone_inviteStatus_userId_idx",
          sql: `SELECT "id" FROM "farm_members" WHERE "phone" = $1 AND "inviteStatus" = 'ACCEPTED' AND "userId" = $2`,
          params: ["+8801900000000", randomUUID()],
        },
        {
          index: "member_pond_scope_pondId_idx",
          sql: `SELECT "memberId" FROM "member_pond_scope" WHERE "pondId" = $1`,
          params: [randomUUID()],
        },
        {
          index: "fish_transfers_fromCycleId_idx",
          sql: `SELECT "id" FROM "fish_transfers" WHERE "fromCycleId" = $1`,
          params: [randomUUID()],
        },
        {
          index: "fish_transfers_toCycleId_idx",
          sql: `SELECT "id" FROM "fish_transfers" WHERE "toCycleId" = $1`,
          params: [randomUUID()],
        },
        {
          index: "notifications_campaignId_userId_idx",
          sql: `SELECT "id" FROM "notifications" WHERE "campaignId" = $1 AND "userId" = $2`,
          params: [randomUUID(), randomUUID()],
        },
        {
          index: "audit_events_farmId_createdAt_idx",
          sql: `SELECT "id" FROM "audit_events" WHERE "farmId" = $1 AND "createdAt" >= $2`,
          params: [randomUUID(), new Date()],
        },
        {
          index: "subscriptions_updatedAt_idx",
          sql: `SELECT "id" FROM "subscriptions" ORDER BY "updatedAt" DESC LIMIT 20`,
        },
        {
          index: "admin_accounts_createdAt_idx",
          sql: `SELECT "id" FROM "admin_accounts" ORDER BY "createdAt" DESC LIMIT 20`,
        },
        {
          index: "admin_audit_logs_requestId_idx",
          sql: `SELECT "id" FROM "admin_audit_logs" WHERE "requestId" = $1`,
          params: ["req-ab11"],
        },
        {
          index: "admin_audit_logs_result_createdAt_idx",
          sql: `SELECT "id" FROM "admin_audit_logs" WHERE "result" = 'SUCCESS' AND "createdAt" >= $1`,
          params: [new Date()],
        },
        {
          index: "notification_deliveries_channel_status_nextAttemptAt_idx",
          sql: `SELECT "id" FROM "notification_deliveries" WHERE "channel" = 'PUSH' AND "status" = 'PENDING' AND "nextAttemptAt" <= $1`,
          params: [new Date()],
        },
        {
          index: "invoices_farmId_createdAt_idx",
          sql: `SELECT "id" FROM "invoices" WHERE "farmId" = $1 ORDER BY "createdAt" DESC LIMIT 20`,
          params: [randomUUID()],
        },
        {
          index: "refund_requests_farmId_createdAt_idx",
          sql: `SELECT "id" FROM "refund_requests" WHERE "farmId" = $1 ORDER BY "createdAt" DESC LIMIT 20`,
          params: [randomUUID()],
        },
        {
          index: "user_sessions_expiresAt_idx",
          sql: `SELECT "id" FROM "user_sessions" WHERE "expiresAt" < $1`,
          params: [new Date()],
        },
        {
          index: "admin_sessions_expiresAt_idx",
          sql: `SELECT "id" FROM "admin_sessions" WHERE "expiresAt" < $1`,
          params: [new Date()],
        },
        {
          index: "otp_challenges_expiresAt_idx",
          sql: `SELECT "id" FROM "otp_challenges" WHERE "expiresAt" < $1`,
          params: [new Date()],
        },
        {
          index: "culture_cycles_one_active_per_pond_key",
          sql: `SELECT "id" FROM "culture_cycles" WHERE "pondId" = $1 AND "status" = 'ACTIVE'`,
          params: [randomUUID()],
        },
      ];

      for (const queryCase of cases) {
        const plan = await explain(h, queryCase.sql, queryCase.params ?? []);
        expect(
          plan.includes(queryCase.index),
          `${queryCase.index} was not used:\n${plan}`
        ).toBe(true);
      }
    });
  });

  it("enforces one active cycle per pond and non-negative subscription pricing", async () => {
    await withHarness(async (h) => {
      const user = await seedUser(h);
      const farm = await seedFarm(h, user.id);
      const pond = await seedPond(h, farm.id, "Pond 1");

      const active = await seedCycle(h, {
        farmId: farm.id,
        pondId: pond.id,
        status: "ACTIVE",
        name: "Active 1",
      });

      await expect(
        seedCycle(h, {
          farmId: farm.id,
          pondId: pond.id,
          status: "ACTIVE",
          name: "Active 2",
        })
      ).rejects.toThrow();

      await expect(
        seedCycle(h, {
          farmId: farm.id,
          pondId: pond.id,
          status: "CLOSED",
          name: "Closed 1",
        })
      ).resolves.toBeDefined();
      await expect(
        seedCycle(h, {
          farmId: farm.id,
          pondId: pond.id,
          status: "CLOSED",
          name: "Closed 2",
        })
      ).resolves.toBeDefined();

      await h.prisma.cultureCycle.update({
        where: { id: active.id },
        data: { status: "CLOSED" },
      });
      await expect(
        seedCycle(h, {
          farmId: farm.id,
          pondId: pond.id,
          status: "ACTIVE",
          name: "Active 3",
        })
      ).resolves.toBeDefined();

      const secondFarm = await seedFarm(h, user.id, { name: "Farm 2" });
      await expect(
        h.prisma.subscription.create({
          data: {
            farmId: secondFarm.id,
            plan: "PRO",
            status: "ACTIVE",
            monthlyPriceBdt: "-0.01",
          },
        })
      ).rejects.toThrow();
      await expect(
        h.prisma.subscription.create({
          data: {
            farmId: secondFarm.id,
            plan: "PRO",
            status: "ACTIVE",
            monthlyPriceBdt: "0.00",
          },
        })
      ).resolves.toBeDefined();
    });
  });

  it("allows only one active cycle when concurrent creates race", async () => {
    await withHarness(async (h) => {
      const user = await seedUser(h);
      const farm = await seedFarm(h, user.id);
      const pond = await seedPond(h, farm.id, "Race Pond");

      const results = await Promise.allSettled([
        seedCycle(h, {
          farmId: farm.id,
          pondId: pond.id,
          status: "ACTIVE",
          name: "Race 1",
        }),
        seedCycle(h, {
          farmId: farm.id,
          pondId: pond.id,
          status: "ACTIVE",
          name: "Race 2",
        }),
      ]);

      expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(
        1
      );
      expect(results.filter((result) => result.status === "rejected")).toHaveLength(
        1
      );
      expect(
        await h.prisma.cultureCycle.count({
          where: { pondId: pond.id, status: "ACTIVE" },
        })
      ).toBe(1);
    });
  });

  it("rejects cross-farm references across farm and billing domains", async () => {
    await withHarness(async (h) => {
      const user1 = await seedUser(h);
      const user2 = await seedUser(h);
      const farm1 = await seedFarm(h, user1.id, { name: "Farm 1" });
      const farm2 = await seedFarm(h, user2.id, { name: "Farm 2" });
      const pond1 = await seedPond(h, farm1.id, "Farm 1 Pond");
      const pond2 = await seedPond(h, farm2.id, "Farm 2 Pond");
      const pond3 = await seedPond(h, farm2.id, "Farm 2 Pond 2");
      const member1 = await seedMember(h, farm1.id);

      const cycle1 = await seedCycle(h, {
        farmId: farm1.id,
        pondId: pond1.id,
        status: "ACTIVE",
        name: "Farm 1 Cycle",
      });
      await seedCycle(h, {
        farmId: farm2.id,
        pondId: pond2.id,
        status: "ACTIVE",
        name: "Farm 2 Cycle",
      });

      await expect(
        h.prisma.memberPondScope.create({
          data: { memberId: member1.id, pondId: pond3.id },
        })
      ).rejects.toThrow(/Tenant consistency violation/);
      await expect(
        h.prisma.memberPondScope.create({
          data: { memberId: member1.id, pondId: pond1.id },
        })
      ).resolves.toBeDefined();

      await expect(
        seedCycle(h, {
          farmId: farm1.id,
          pondId: pond3.id,
          status: "CLOSED",
          name: "Cross Farm Cycle",
        })
      ).rejects.toThrow(/Tenant consistency violation/);
      await expect(
        h.prisma.cultureCycle.update({
          where: { id: cycle1.id },
          data: { pondId: pond3.id },
        })
      ).rejects.toThrow(/Tenant consistency violation/);
      await expect(
        seedCycle(h, {
          farmId: farm1.id,
          pondId: pond1.id,
          status: "CLOSED",
          name: "Same Farm Closed Cycle",
        })
      ).resolves.toBeDefined();

      const sale2 = await h.prisma.sale.create({
        data: {
          farmId: farm2.id,
          buyerNameBn: "Buyer",
          speciesBn: "Pangas",
          weightKg: "1.000",
          pricePerKg: "100.00",
          grossAmount: "100.00",
          netTotal: "100.00",
          receivedAmount: "0.00",
          dueAmount: "100.00",
          saleDate: new Date("2026-01-10T00:00:00.000Z"),
        },
      });
      await expect(
        h.prisma.payment.create({
          data: {
            farmId: farm1.id,
            saleId: sale2.id,
            amount: "10.00",
            paymentDate: new Date("2026-01-10T00:00:00.000Z"),
            recordedByUserId: user1.id,
            recordedByBn: "User",
          },
        })
      ).rejects.toThrow(/Tenant consistency violation/);

      const subscription1 = await h.prisma.subscription.create({
        data: {
          farmId: farm1.id,
          plan: "PRO",
          status: "ACTIVE",
          monthlyPriceBdt: "100.00",
        },
      });
      const subscription2 = await h.prisma.subscription.create({
        data: {
          farmId: farm2.id,
          plan: "PRO",
          status: "ACTIVE",
          monthlyPriceBdt: "100.00",
        },
      });
      await expect(
        h.prisma.invoice.create({
          data: {
            invoiceNumber: `INV-${randomUUID()}`,
            subscriptionId: subscription2.id,
            farmId: farm2.id,
            currency: "BDT",
            totalAmount: "100.00",
            dueAt: new Date("2026-02-01T00:00:00.000Z"),
          },
        })
      ).resolves.toBeDefined();
      await expect(
        h.prisma.invoice.create({
          data: {
            invoiceNumber: `INV-${randomUUID()}`,
            subscriptionId: subscription2.id,
            farmId: farm1.id,
            currency: "BDT",
            totalAmount: "100.00",
            dueAt: new Date("2026-02-01T00:00:00.000Z"),
          },
        })
      ).rejects.toThrow(/Tenant consistency violation/);
      await expect(
        h.prisma.invoice.create({
          data: {
            invoiceNumber: `INV-${randomUUID()}`,
            subscriptionId: subscription1.id,
            farmId: farm1.id,
            currency: "BDT",
            totalAmount: "100.00",
            dueAt: new Date("2026-02-01T00:00:00.000Z"),
          },
        })
      ).resolves.toBeDefined();
    });
  });

  it("protects append-only ledgers from update, delete and truncate", async () => {
    await withHarness(async (h) => {
      const user = await seedUser(h);
      const farm = await seedFarm(h, user.id);
      const auditLog = await h.prisma.adminAuditLog.create({
        data: {
          action: "AB11_AUDIT_TEST",
          targetType: "FARM",
          targetId: farm.id,
          reason: "AB-11 append-only test",
          requestId: `req-${randomUUID()}`,
        },
      });
      const auditEvent = await h.prisma.auditEvent.create({
        data: {
          farmId: farm.id,
          entityType: "POND",
          entityId: randomUUID(),
          actionBn: "AB-11 test",
          actorUserId: user.id,
          actorNameBn: "AB11 User",
          reasonBn: "AB-11 append-only test",
          requestId: `req-${randomUUID()}`,
        },
      });

      await expect(
        h.pglite.query(
          `UPDATE "admin_audit_logs" SET "reason" = 'tampered' WHERE "id" = $1`,
          [auditLog.id]
        )
      ).rejects.toThrow(/append-only/i);
      await expect(
        h.pglite.query(`DELETE FROM "admin_audit_logs" WHERE "id" = $1`, [
          auditLog.id,
        ])
      ).rejects.toThrow(/append-only/i);
      await expect(
        h.pglite.query(`DELETE FROM "audit_events" WHERE "id" = $1`, [
          auditEvent.id,
        ])
      ).rejects.toThrow(/append-only/i);

      for (const table of [
        "admin_audit_logs",
        "audit_events",
        "subscription_events",
        "billing_payments",
        "platform_verification_records",
        "content_revisions",
      ]) {
        const sql =
          table === "billing_payments"
            ? `TRUNCATE TABLE "${table}" CASCADE`
            : `TRUNCATE TABLE "${table}"`;
        await expect(h.pglite.exec(sql)).rejects.toThrow(/append-only/i);
      }

      expect(await h.prisma.adminAuditLog.count()).toBe(1);
      expect(await h.prisma.auditEvent.count()).toBe(1);
    });
  });

  it("runs retention as bounded dry-run-first cleanup without touching protected ledgers", async () => {
    await withHarness(async (h) => {
      const now = new Date();
      const old = (days: number) => new Date(now.getTime() - days * DAY_MS);
      const future = (days: number) => new Date(now.getTime() + days * DAY_MS);
      const policy = {
        otpChallengeDays: 7,
        userSessionDays: 30,
        adminSessionDays: 30,
        idempotencyRecordDays: 30,
        apiRequestMetricLogDays: 30,
      };

      const user = await seedUser(h);
      const farm = await seedFarm(h, user.id);
      const role = await h.prisma.adminRole.findUniqueOrThrow({
        where: { code: "SUPER_ADMIN" },
      });
      const admin = await h.prisma.adminAccount.create({
        data: {
          email: `ab11-retention-${randomUUID()}@pukurbondhu.test`,
          displayName: "AB11 Retention Admin",
          passwordHash: hashPassword(PASSWORD),
          roleId: role.id,
        },
      });
      const adminAuditLog = await h.prisma.adminAuditLog.create({
        data: {
          adminId: admin.id,
          action: "AB11_RETENTION_TEST",
          targetType: "FARM",
          targetId: farm.id,
          reason: "Retention must not touch audit ledgers",
          requestId: `req-${randomUUID()}`,
        },
      });
      const auditEvent = await h.prisma.auditEvent.create({
        data: {
          farmId: farm.id,
          entityType: "POND",
          entityId: randomUUID(),
          actionBn: "AB-11 retention test",
          actorUserId: user.id,
          actorNameBn: "AB11 User",
          reasonBn: "Retention must not touch audit ledgers",
          requestId: `req-${randomUUID()}`,
        },
      });

      const oldOtp1 = await h.prisma.otpChallenge.create({
        data: {
          phone: nextPhone(),
          codeHash: "hash-1",
          expiresAt: old(10),
          createdAt: old(10),
        },
      });
      const oldOtp2 = await h.prisma.otpChallenge.create({
        data: {
          phone: nextPhone(),
          codeHash: "hash-2",
          expiresAt: old(9),
          createdAt: old(9),
        },
      });
      const recentOtp = await h.prisma.otpChallenge.create({
        data: {
          phone: nextPhone(),
          codeHash: "hash-3",
          expiresAt: old(1),
          createdAt: old(1),
        },
      });
      const activeOtp = await h.prisma.otpChallenge.create({
        data: {
          phone: nextPhone(),
          codeHash: "hash-4",
          expiresAt: future(1),
          createdAt: old(100),
        },
      });

      const oldExpiredSession = await h.prisma.userSession.create({
        data: {
          userId: user.id,
          deviceId: "old-expired",
          refreshTokenHash: randomUUID(),
          expiresAt: old(40),
          lastSeenAt: old(40),
          createdAt: old(60),
        },
      });
      const oldRevokedSession = await h.prisma.userSession.create({
        data: {
          userId: user.id,
          deviceId: "old-revoked",
          refreshTokenHash: randomUUID(),
          expiresAt: future(10),
          revokedAt: old(40),
          lastSeenAt: old(40),
          createdAt: old(60),
        },
      });
      const recentSession = await h.prisma.userSession.create({
        data: {
          userId: user.id,
          deviceId: "recent",
          refreshTokenHash: randomUUID(),
          expiresAt: old(1),
          lastSeenAt: old(1),
          createdAt: old(1),
        },
      });
      const activeSession = await h.prisma.userSession.create({
        data: {
          userId: user.id,
          deviceId: "active",
          refreshTokenHash: randomUUID(),
          expiresAt: future(10),
          lastSeenAt: old(100),
          createdAt: old(100),
        },
      });

      const oldAdminSession = await h.prisma.adminSession.create({
        data: {
          adminId: admin.id,
          tokenHash: randomUUID(),
          ipHash: "hash",
          expiresAt: old(40),
          createdAt: old(60),
        },
      });
      const activeAdminSession = await h.prisma.adminSession.create({
        data: {
          adminId: admin.id,
          tokenHash: randomUUID(),
          ipHash: "hash",
          expiresAt: future(10),
          createdAt: old(100),
        },
      });

      const oldIdempotency = await h.prisma.idempotencyRecord.create({
        data: {
          scopeKey: "ab11",
          idempotencyKey: `old-${randomUUID()}`,
          requestHash: "hash",
          statusCode: 200,
          responseJson: { ok: true },
          createdAt: old(40),
        },
      });
      const recentIdempotency = await h.prisma.idempotencyRecord.create({
        data: {
          scopeKey: "ab11",
          idempotencyKey: `recent-${randomUUID()}`,
          requestHash: "hash",
          statusCode: 200,
          responseJson: { ok: true },
          createdAt: old(1),
        },
      });

      const oldMetric = await h.prisma.apiRequestMetricLog.create({
        data: {
          routeGroup: "mobile",
          method: "GET",
          pathPattern: "/api/v1/farms",
          statusCode: 200,
          durationMs: 10,
          source: "MOBILE",
          createdAt: old(40),
        },
      });
      const recentMetric = await h.prisma.apiRequestMetricLog.create({
        data: {
          routeGroup: "mobile",
          method: "GET",
          pathPattern: "/api/v1/farms",
          statusCode: 200,
          durationMs: 10,
          source: "MOBILE",
          createdAt: old(1),
        },
      });

      const service = new RetentionService();
      await expect(
        service.run({ now, policy, batchSize: 0 })
      ).rejects.toThrow(/between 1/);
      await expect(
        service.run({
          now,
          policy,
          batchSize: MAX_RETENTION_BATCH_SIZE + 1,
        })
      ).rejects.toThrow(/between 1/);

      const dryRun = await service.run({ now, policy, batchSize: 1 });
      expect(dryRun.dryRun).toBe(true);
      expect(dryRun.tables.map((table) => table.table)).toEqual([
        "otp_challenges",
        "user_sessions",
        "admin_sessions",
        "idempotency_records",
        "api_request_metric_logs",
      ]);
      expect(
        dryRun.tables.find((table) => table.table === "otp_challenges")
          ?.eligibleCount
      ).toBe(2);
      expect(
        dryRun.tables.find((table) => table.table === "user_sessions")
          ?.eligibleCount
      ).toBe(2);
      expect(
        dryRun.tables.find((table) => table.table === "admin_sessions")
          ?.eligibleCount
      ).toBe(1);
      expect(dryRun.tables.every((table) => table.deletedCount === 0)).toBe(true);
      expect(await h.prisma.otpChallenge.count()).toBe(4);
      expect(await h.prisma.userSession.count()).toBe(4);
      expect(await h.prisma.adminSession.count()).toBe(2);
      expect(await h.prisma.idempotencyRecord.count()).toBe(2);
      expect(await h.prisma.apiRequestMetricLog.count()).toBe(2);

      const firstRun = await service.run({
        dryRun: false,
        now,
        policy,
        batchSize: 1,
      });
      expect(firstRun.tables.every((table) => table.deletedCount <= 1)).toBe(true);
      expect(
        firstRun.tables.find((table) => table.table === "otp_challenges")
          ?.deletedCount
      ).toBe(1);
      expect(
        firstRun.tables.find((table) => table.table === "user_sessions")
          ?.deletedCount
      ).toBe(1);
      expect(await h.prisma.otpChallenge.count()).toBe(3);
      expect(await h.prisma.userSession.count()).toBe(3);
      expect(await h.prisma.adminSession.count()).toBe(1);
      expect(await h.prisma.idempotencyRecord.count()).toBe(1);
      expect(await h.prisma.apiRequestMetricLog.count()).toBe(1);

      const remainingAfterFirstRun = await h.prisma.userSession.findMany({
        select: { id: true },
      });
      const remainingSessionIdsAfterFirstRun = new Set(
        remainingAfterFirstRun.map((row) => row.id)
      );
      expect(remainingSessionIdsAfterFirstRun.has(oldExpiredSession.id)).toBe(
        false
      );
      expect(remainingSessionIdsAfterFirstRun.has(oldRevokedSession.id)).toBe(
        true
      );

      const secondRun = await service.run({
        dryRun: false,
        now,
        policy,
        batchSize: 100,
      });
      expect(
        secondRun.tables.find((table) => table.table === "otp_challenges")
          ?.deletedCount
      ).toBe(1);
      expect(
        secondRun.tables.find((table) => table.table === "user_sessions")
          ?.deletedCount
      ).toBe(1);
      expect(
        secondRun.tables.find((table) => table.table === "admin_sessions")
          ?.deletedCount
      ).toBe(0);
      expect(await h.prisma.otpChallenge.count()).toBe(2);
      expect(await h.prisma.userSession.count()).toBe(2);
      expect(await h.prisma.adminSession.count()).toBe(1);
      expect(await h.prisma.idempotencyRecord.count()).toBe(1);
      expect(await h.prisma.apiRequestMetricLog.count()).toBe(1);

      const remainingOtpIds = new Set(
        (
          await h.prisma.otpChallenge.findMany({ select: { id: true } })
        ).map((row) => row.id)
      );
      expect(remainingOtpIds.has(recentOtp.id)).toBe(true);
      expect(remainingOtpIds.has(activeOtp.id)).toBe(true);
      expect(remainingOtpIds.has(oldOtp1.id)).toBe(false);
      expect(remainingOtpIds.has(oldOtp2.id)).toBe(false);

      const remainingSessionIds = new Set(
        (
          await h.prisma.userSession.findMany({ select: { id: true } })
        ).map((row) => row.id)
      );
      expect(remainingSessionIds.has(recentSession.id)).toBe(true);
      expect(remainingSessionIds.has(activeSession.id)).toBe(true);
      expect(remainingSessionIds.has(oldExpiredSession.id)).toBe(false);
      expect(remainingSessionIds.has(oldRevokedSession.id)).toBe(false);

      const remainingAdminSessionIds = new Set(
        (
          await h.prisma.adminSession.findMany({ select: { id: true } })
        ).map((row) => row.id)
      );
      expect(remainingAdminSessionIds.has(activeAdminSession.id)).toBe(true);
      expect(remainingAdminSessionIds.has(oldAdminSession.id)).toBe(false);

      const remainingIdempotencyIds = new Set(
        (
          await h.prisma.idempotencyRecord.findMany({ select: { id: true } })
        ).map((row) => row.id)
      );
      expect(remainingIdempotencyIds.has(recentIdempotency.id)).toBe(true);
      expect(remainingIdempotencyIds.has(oldIdempotency.id)).toBe(false);

      const remainingMetricIds = new Set(
        (
          await h.prisma.apiRequestMetricLog.findMany({ select: { id: true } })
        ).map((row) => row.id)
      );
      expect(remainingMetricIds.has(recentMetric.id)).toBe(true);
      expect(remainingMetricIds.has(oldMetric.id)).toBe(false);

      expect(await h.prisma.adminAuditLog.count()).toBe(1);
      expect(
        await h.prisma.adminAuditLog.findUnique({
          where: { id: adminAuditLog.id },
        })
      ).not.toBeNull();
      expect(await h.prisma.auditEvent.count()).toBe(1);
      expect(
        await h.prisma.auditEvent.findUnique({ where: { id: auditEvent.id } })
      ).not.toBeNull();
    });
  });

  it("rolls back partial writes when a tenant-consistency trigger rejects the transaction", async () => {
    await withHarness(async (h) => {
      const user = await seedUser(h);
      const farm1 = await seedFarm(h, user.id, { name: "Farm 1" });
      const farm2 = await seedFarm(h, user.id, { name: "Farm 2" });
      const pond1 = await seedPond(h, farm1.id, "Farm 1 Pond");
      const pond2 = await seedPond(h, farm2.id, "Farm 2 Pond");
      const member = await seedMember(h, farm1.id);

      await expect(
        h.prisma.$transaction(async (tx) => {
          await tx.memberPondScope.create({
            data: { memberId: member.id, pondId: pond1.id },
          });
          await tx.cultureCycle.create({
            data: {
              farmId: farm1.id,
              pondId: pond2.id,
              nameBn: "Cross Farm Cycle",
              cultureMethodBn: "Semi-intensive",
              speciesIds: ["PANGAS"],
              speciesBn: "Pangas",
              speciesEn: "Pangas",
              startDate: new Date("2026-01-01T00:00:00.000Z"),
              status: "CLOSED",
            },
          });
        })
      ).rejects.toThrow(/Tenant consistency violation/);

      expect(
        await h.prisma.memberPondScope.count({
          where: { memberId: member.id, pondId: pond1.id },
        })
      ).toBe(0);
      expect(
        await h.prisma.cultureCycle.count({ where: { farmId: farm1.id } })
      ).toBe(0);
    });
  });

  it("computes exact farm-currency financial summaries from database aggregates", async () => {
    await withHarness(async (h) => {
      const user = await seedUser(h);
      const farm = await seedFarm(h, user.id, {
        currency: "USD",
        name: "USD Farm",
      });

      await h.prisma.sale.create({
        data: {
          farmId: farm.id,
          buyerNameBn: "Buyer A",
          speciesBn: "Pangas",
          weightKg: "1.000",
          pricePerKg: "10000000000.10",
          grossAmount: "10000000000.10",
          netTotal: "10000000000.10",
          receivedAmount: "10000000000.00",
          dueAmount: "0.10",
          saleDate: new Date("2026-01-10T00:00:00.000Z"),
        },
      });
      await h.prisma.sale.create({
        data: {
          farmId: farm.id,
          buyerNameBn: "Buyer B",
          speciesBn: "Pangas",
          weightKg: "1.000",
          pricePerKg: "0.20",
          grossAmount: "0.20",
          netTotal: "0.20",
          receivedAmount: "0.20",
          dueAmount: "0.00",
          saleDate: new Date("2026-01-11T00:00:00.000Z"),
        },
      });
      await h.prisma.expense.create({
        data: {
          farmId: farm.id,
          categoryBn: "Labour",
          amount: "0.10",
          currency: "USD",
          expenseDate: new Date("2026-01-10T00:00:00.000Z"),
          createdById: user.id,
          createdByBn: "AB11 User",
        },
      });
      await h.prisma.expense.create({
        data: {
          farmId: farm.id,
          categoryBn: "Fuel",
          amount: "0.20",
          currency: "USD",
          expenseDate: new Date("2026-01-11T00:00:00.000Z"),
          createdById: user.id,
          createdByBn: "AB11 User",
        },
      });
      await h.prisma.expense.create({
        data: {
          farmId: farm.id,
          categoryBn: "Inventory",
          amount: "5.00",
          currency: "USD",
          expenseDate: new Date("2026-01-11T00:00:00.000Z"),
          isInventoryPurchase: true,
          createdById: user.id,
          createdByBn: "AB11 User",
        },
      });

      const summary = await reportsService.getFarmFinancialSummary(farm.id);
      expect(summary).toEqual({
        currency: "USD",
        totalRevenue: 10000000000.3,
        cashReceived: 10000000000.2,
        totalReceivable: 0.1,
        nonInventoryOperatingExpenses: 0.3,
        inventoryPurchasesCashPaid: 5,
        feedConsumedCost: 0,
        totalOperatingExpenses: 0.3,
        estimatedOperatingProfit: 10000000000,
        isEstimated: true,
      });
    });
  });
});
