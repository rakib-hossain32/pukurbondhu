import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createBackendTestHarness, type TestHarness } from "./helpers/test-harness.js";

type AdminSession = Awaited<
  ReturnType<TestHarness["createAndAuthenticateAdmin"]>
>;

describe("Admin Management APIs — Contracts, Pagination, Validation, Privacy & Monitoring", () => {
  let h: TestHarness;
  let superAdmin: AdminSession;
  let supportAgent: AdminSession;
  let farmerId: string;
  let farmId: string;

  beforeAll(async () => {
    h = await createBackendTestHarness();

    superAdmin = await h.createAndAuthenticateAdmin({
      email: "super-contract@pukurbondhu.test",
      displayName: "Super Contract Admin",
      password: "SuperContractPass123!",
      roleCode: "SUPER_ADMIN",
    });
    supportAgent = await h.createAndAuthenticateAdmin({
      email: "support-contract@pukurbondhu.test",
      displayName: "Support Contract Agent",
      password: "SupportContractPass123!",
      roleCode: "SUPPORT_AGENT",
    });

    const farmer = await h.loginMobileUser({
      phone: "+8801719990001",
      displayNameBn: "ফার্মার ব্যবহারকারী",
      displayNameEn: "Contract Farmer",
    });
    farmerId = farmer.user.id;

    const farmRes = await request(h.app)
      .post("/api/v1/farms")
      .set("Authorization", `Bearer ${farmer.accessToken}`)
      .send({
        nameBn: "কন্ট্রাক্ট টেস্ট খামার",
        nameEn: "Contract Test Farm",
        districtBn: "ঢাকা",
        upazilaBn: "সাভার",
      })
      .expect(201);
    farmId = farmRes.body.farm.id as string;
  });

  afterAll(async () => {
    await h.cleanup();
  });

  it("returns real date-range & timezone-aware dashboard aggregations with lenient fallbacks", async () => {
    const overview = await request(h.app)
      .get("/api/v1/admin/dashboard/overview?days=7&tz=Asia/Dhaka")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);

    expect(overview.body.window.days).toBe(7);
    expect(overview.body.window.timezone).toBe("Asia/Dhaka");
    expect(new Date(overview.body.window.from).toISOString()).toBe(
      overview.body.window.from
    );
    expect(overview.body.metrics.registeredUsers).toBe(1);
    expect(overview.body.metrics.activeFarms).toBe(1);
    expect(overview.body.isEmpty).toBe(false);
    expect(overview.body.requestId).toBeTruthy();

    // Out-of-range days falls back to the documented default of 30.
    const fallback = await request(h.app)
      .get("/api/v1/admin/dashboard/overview?days=999")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(fallback.body.window.days).toBe(30);

    const userAnalytics = await request(h.app)
      .get("/api/v1/admin/dashboard/user-analytics?days=7&tz=Asia/Dhaka")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(userAnalytics.body.totalActiveUsers).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(userAnalytics.body.series)).toBe(true);
    const registrationsSum = userAnalytics.body.series.reduce(
      (sum: number, row: { registrations: number }) => sum + row.registrations,
      0
    );
    expect(registrationsSum).toBeGreaterThanOrEqual(1);

    const farmAnalytics = await request(h.app)
      .get("/api/v1/admin/dashboard/farm-analytics?days=30&tz=Asia/Dhaka")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(farmAnalytics.body.byDistrict).toContainEqual({
      district: "ঢাকা",
      count: 1,
    });
    expect(farmAnalytics.body.registrationsSeries.length).toBeGreaterThanOrEqual(1);

    const subAnalytics = await request(h.app)
      .get("/api/v1/admin/dashboard/subscription-analytics")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(subAnalytics.body.currency).toBe("BDT");
    expect(typeof subAnalytics.body.byPlan).toBe("object");
    expect(typeof subAnalytics.body.isEmpty).toBe("boolean");

    const health = await request(h.app)
      .get("/api/v1/admin/dashboard/system-health")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(health.body.database.status).toBe("HEALTHY");
    expect(health.body.externalProviders.crashFreeSessions.status).toBe(
      "NOT_CONFIGURED"
    );
    expect(health.body.externalProviders.androidAnr.status).toBe("NOT_CONFIGURED");
    expect(health.body.externalProviders.cloudBackup.status).toBe("NOT_CONFIGURED");

    const recent = await request(h.app)
      .get("/api/v1/admin/dashboard/recent-activities?limit=5")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(recent.body.activities.length).toBeLessThanOrEqual(5);
    expect(Array.isArray(recent.body.activities)).toBe(true);
    for (const activity of recent.body.activities) {
      expect(activity.admin?.role?.code).toBeTruthy();
      expect(activity.admin?.passwordHash).toBeUndefined();
    }
  });

  it("enforces content validation, role permissions and audit creation", async () => {
    await request(h.app)
      .get("/api/v1/admin/content/species")
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .expect(403);

    // Invalid payload -> 422 VALIDATION_ERROR with fieldErrors
    const invalid = await request(h.app)
      .post("/api/v1/admin/content/announcements")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({ titleBn: "x", titleEn: "x", bodyBn: "short", bodyEn: "short" })
      .expect(422);
    expect(invalid.body.code).toBe("VALIDATION_ERROR");
    expect(invalid.body.fieldErrors.titleBn).toBeTruthy();

    const created = await request(h.app)
      .post("/api/v1/admin/content/announcements")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({
        titleBn: "শীতকালীন পুকুর নির্দেশিকা",
        titleEn: "Winter Pond Advisory",
        bodyBn: "পানির তাপমাত্রা নিয়মিত পরীক্ষা করুন।",
        bodyEn: "Monitor water temperature regularly.",
        isPublished: true,
      })
      .expect(201);

    expect(created.body.announcement.publishAt).toBeTruthy();
    expect(created.body.requestId).toBeTruthy();

    const audit = await h.prisma.adminAuditLog.findFirst({
      where: {
        action: "ANNOUNCEMENT_CREATED",
        targetId: created.body.announcement.id,
      },
    });
    expect(audit).not.toBeNull();
    expect(audit?.requestId).toBeTruthy();

    const list = await request(h.app)
      .get("/api/v1/admin/content/announcements")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(list.body.announcements.length).toBeGreaterThanOrEqual(1);
  });

  it("validates support ticket lifecycle, pagination, phone masking and reply audit", async () => {
    const created = await request(h.app)
      .post("/api/v1/admin/support/tickets")
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .send({
        userId: farmerId,
        farmId,
        subject: "Pond aeration schedule question",
        initialMessage: "Need help understanding the aeration schedule.",
      })
      .expect(201);
    const ticketId = created.body.ticket.id as string;

    const invalidStatus = await request(h.app)
      .get("/api/v1/admin/support/tickets?status=NOT_A_STATUS")
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .expect(422);
    expect(invalidStatus.body.code).toBe("VALIDATION_ERROR");

    const page = await request(h.app)
      .get("/api/v1/admin/support/tickets?status=OPEN&page=1&pageSize=10")
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .expect(200);
    expect(page.body.page).toBe(1);
    expect(page.body.pageSize).toBe(10);
    expect(page.body.total).toBeGreaterThanOrEqual(1);
    expect(page.body.tickets[0].user.phone).toBeUndefined();
    expect(page.body.tickets[0].user.maskedPhone).toContain("***");

    const detail = await request(h.app)
      .get(`/api/v1/admin/support/tickets/${ticketId}`)
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .expect(200);
    expect(detail.body.ticket.messages).toHaveLength(1);
    expect(detail.body.ticket.user.phone).toBeUndefined();

    const badPatch = await request(h.app)
      .patch(`/api/v1/admin/support/tickets/${ticketId}`)
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .send({ status: "BOGUS", reason: "Invalid status value test" })
      .expect(422);
    expect(badPatch.body.fieldErrors.status).toBeTruthy();

    const patched = await request(h.app)
      .patch(`/api/v1/admin/support/tickets/${ticketId}`)
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .send({
        status: "IN_PROGRESS",
        priority: "HIGH",
        csatScore: 5,
        reason: "Taking ownership of farmer ticket",
      })
      .expect(200);
    expect(patched.body.ticket.status).toBe("IN_PROGRESS");
    expect(patched.body.ticket.priority).toBe("HIGH");

    const reply = await request(h.app)
      .post(`/api/v1/admin/support/tickets/${ticketId}/messages`)
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .send({ body: "We reviewed your pond schedule and shared steps." })
      .expect(201);
    expect(reply.body.message.senderType).toBe("ADMIN");

    const afterReply = await h.prisma.supportTicket.findUniqueOrThrow({
      where: { id: ticketId },
    });
    expect(afterReply.firstRepliedAt).not.toBeNull();

    const replyAudit = await h.prisma.adminAuditLog.findFirst({
      where: { action: "SUPPORT_TICKET_REPLIED", targetId: ticketId },
    });
    expect(replyAudit).not.toBeNull();

    const internalNote = await request(h.app)
      .post(`/api/v1/admin/support/tickets/${ticketId}/messages`)
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .send({ body: "Internal escalation note", isInternalNote: true })
      .expect(201);
    expect(internalNote.body.message.isInternalNote).toBe(true);
  });

  it("validates configuration upserts, backup honesty and monitoring window parsing", async () => {
    const flagUpdate = await request(h.app)
      .put("/api/v1/admin/configuration/flags")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({
        key: "enable_contract_test_flag",
        name: "Contract test flag",
        enabled: true,
        rolloutPercent: 10,
        reason: "Contract verification flag",
      })
      .expect(200);
    expect(flagUpdate.body.flag.key).toBe("enable_contract_test_flag");

    const flagAudit = await h.prisma.adminAuditLog.findFirst({
      where: {
        action: "FEATURE_FLAG_UPDATED",
        targetId: flagUpdate.body.flag.id,
      },
    });
    expect(flagAudit).not.toBeNull();
    expect(flagAudit?.afterJson).toBeTruthy();

    const badFlag = await request(h.app)
      .put("/api/v1/admin/configuration/flags")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({
        key: "missing_reason_flag",
        name: "Missing reason",
        enabled: false,
        rolloutPercent: 0,
      })
      .expect(422);
    expect(badFlag.body.fieldErrors.reason).toBeTruthy();

    const setting = await request(h.app)
      .put("/api/v1/admin/configuration/settings")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({
        key: "min_supported_build",
        category: "MOBILE",
        valueJson: { minBuild: 10 },
        description: "Minimum supported Android build",
        minAndroidVersion: "1.0.0",
        reason: "Set minimum supported build",
      })
      .expect(200);
    expect(setting.body.configuration.valueJson).toEqual({ minBuild: 10 });

    await request(h.app)
      .get("/api/v1/admin/configuration/flags")
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .expect(403);

    const flags = await request(h.app)
      .get("/api/v1/admin/configuration/flags")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(
      flags.body.flags.some(
        (flag: { key: string }) => flag.key === "enable_contract_test_flag"
      )
    ).toBe(true);

    const settings = await request(h.app)
      .get("/api/v1/admin/configuration/settings")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(
      settings.body.configurations.some(
        (cfg: { key: string }) => cfg.key === "min_supported_build"
      )
    ).toBe(true);

    // Monitoring query normalization matches legacy behavior
    const notANumber = await request(h.app)
      .get("/api/v1/admin/monitoring/overview?hours=abc")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(notANumber.body.windowHours).toBe(24);
    expect(notANumber.body.databaseHealth.status).toBe("HEALTHY");
    expect(notANumber.body.crashFreeSessions.status).toBe("NOT_CONFIGURED");
    expect(notANumber.body.androidAnr.status).toBe("NOT_CONFIGURED");

    const clamped = await request(h.app)
      .get("/api/v1/admin/monitoring/overview?hours=500")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(clamped.body.windowHours).toBe(168);

    const zeroFallback = await request(h.app)
      .get("/api/v1/admin/monitoring/overview?hours=0")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(zeroFallback.body.windowHours).toBe(24);

    await request(h.app)
      .get("/api/v1/admin/monitoring/overview")
      .expect(401);

    // Backup read/manage permissions and honest NOT_CONFIGURED status
    await request(h.app)
      .get("/api/v1/admin/backup/status")
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .expect(403);

    const backupStatus = await request(h.app)
      .get("/api/v1/admin/backup/status")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(backupStatus.body.cloudBackupProvider.status).toBe("NOT_CONFIGURED");
    expect(backupStatus.body.cloudBackupProvider.requiredEnv).toBe(
      "CLOUD_BACKUP_BUCKET"
    );

    const triggered = await request(h.app)
      .post("/api/v1/admin/backup/trigger")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(triggered.body.status).toBe("NOT_CONFIGURED");
    expect(triggered.body.backupRecord.sizeBytes).toBeNull();

    const history = await request(h.app)
      .get("/api/v1/admin/backup/history")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(history.body.history.length).toBeGreaterThanOrEqual(1);
    expect(history.body.history[0].initiatedByAdmin.displayName).toBe(
      "Super Contract Admin"
    );

    const backupAudit = await h.prisma.adminAuditLog.findFirst({
      where: {
        action: "ADMIN_BACKUP_TRIGGERED",
        targetId: triggered.body.backupRecord.id,
      },
    });
    expect(backupAudit).not.toBeNull();
  });
});
