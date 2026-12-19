import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createBackendTestHarness, type TestHarness } from "./helpers/test-harness.js";

describe("Admin RBAC Matrix, Escalation Guards, Privacy, Dashboard Aggregation & Monitoring", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createBackendTestHarness();
  });

  afterAll(async () => {
    await h.cleanup();
  });

  it("verifies all 5 admin roles, blocks escalation, enforces time-limited support inspection, masks PII & computes real dashboard/monitoring data", async () => {
    const superAdmin = await h.createAndAuthenticateAdmin({
      email: "super-gov@pukurbondhu.test",
      displayName: "Platform Super Admin",
      password: "SuperGovPassword123!",
      roleCode: "SUPER_ADMIN",
    });
    const opsAdmin = await h.createAndAuthenticateAdmin({
      email: "ops-gov@pukurbondhu.test",
      displayName: "Operations Admin",
      password: "OpsGovPassword123!",
      roleCode: "OPERATIONS_ADMIN",
    });
    const financeAdmin = await h.createAndAuthenticateAdmin({
      email: "fin-gov@pukurbondhu.test",
      displayName: "Finance Admin",
      password: "FinGovPassword123!",
      roleCode: "FINANCE_ADMIN",
    });
    const supportAgent = await h.createAndAuthenticateAdmin({
      email: "support@pukurbondhu.test",
      displayName: "Support Specialist",
      password: "SupportPassword123!",
      roleCode: "SUPPORT_AGENT",
    });
    const contentManager = await h.createAndAuthenticateAdmin({
      email: "content@pukurbondhu.test",
      displayName: "Content Manager",
      password: "ContentPassword123!",
      roleCode: "CONTENT_MANAGER",
    });

    // Seed real mobile farmer + farm + pond + deletion request so dashboard aggregates real Postgres rows
    const farmer = await h.loginMobileUser({
      phone: "+8801715556677",
      displayNameBn: "মাহমুদ হাসান",
      displayNameEn: "Mahmud Hasan",
    });

    const farmRes = await request(h.app)
      .post("/api/v1/farms")
      .set("Authorization", `Bearer ${farmer.accessToken}`)
      .send({
        nameBn: "ব্রহ্মপুত্র হ্যাচারি",
        nameEn: "Brahmaputra Hatchery",
        districtBn: "বগুড়া",
        upazilaBn: "শেরপুর",
      })
      .expect(201);
    const farmId = farmRes.body.farm.id as string;

    await request(h.app)
      .post(`/api/v1/farms/${farmId}/ponds`)
      .set("Authorization", `Bearer ${farmer.accessToken}`)
      .send({ nameBn: "পুকুর ক", nameEn: "Pond A", areaValue: 40, areaUnit: "DECIMAL" })
      .expect(201);

    // 1. Dashboard overview returns genuine Postgres counts without fabrication
    const dashOverview = await request(h.app)
      .get("/api/v1/admin/dashboard/overview?tz=Asia/Dhaka&days=30")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);

    expect(dashOverview.body.metrics.registeredUsers).toBe(1);
    expect(dashOverview.body.metrics.activeFarms).toBe(1);
    expect(dashOverview.body.metrics.registeredPonds).toBe(1);
    expect(dashOverview.body.metrics.trialSubscriptions).toBe(1);

    await request(h.app)
      .get("/api/v1/admin/dashboard/user-analytics?days=7")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    await request(h.app)
      .get("/api/v1/admin/dashboard/farm-analytics")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    await request(h.app)
      .get("/api/v1/admin/dashboard/subscription-analytics")
      .set("Authorization", `Bearer ${financeAdmin.accessToken}`)
      .expect(200);
    await request(h.app)
      .get("/api/v1/admin/dashboard/recent-activities")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);

    // 2. Data minimization & masking: user list masks raw phone number
    const usersRes = await request(h.app)
      .get("/api/v1/admin/users")
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .expect(200);

    expect(usersRes.body.users[0].phone).toBeUndefined();
    expect(usersRes.body.users[0].maskedPhone).toContain("***");
    expect(usersRes.body.users[0].maskedPhone).not.toBe("+8801715556677");

    // 3. RBAC enforcement & privilege escalation prevention
    await request(h.app)
      .get("/api/v1/admin/staff")
      .set("Authorization", `Bearer ${opsAdmin.accessToken}`)
      .expect(403);

    await request(h.app)
      .post("/api/v1/admin/staff")
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .send({
        email: "rogue@pukurbondhu.test",
        displayName: "Rogue",
        password: "RoguePassword123!",
        roleCode: "SUPER_ADMIN",
        reason: "Escalation test",
      })
      .expect(403);

    await request(h.app)
      .patch(`/api/v1/admin/subscriptions/${farmId}`)
      .set("Authorization", `Bearer ${opsAdmin.accessToken}`)
      .send({ plan: "PRO", reason: "Ops cannot alter billing" })
      .expect(403);

    // FINANCE_ADMIN CAN update subscriptions cleanly with audit trail
    await request(h.app)
      .patch(`/api/v1/admin/subscriptions/${farmId}`)
      .set("Authorization", `Bearer ${financeAdmin.accessToken}`)
      .send({
        plan: "PRO",
        status: "ACTIVE",
        monthlyPriceBdt: 199,
        reason: "Manual bank settlement verified",
      })
      .expect(200);

    // CONTENT_MANAGER CAN manage species & campaigns (reports pushStatus=NOT_CONFIGURED honestly)
    // and CANNOT read PII, users, staff, audit logs or financial settings
    await request(h.app)
      .post("/api/v1/admin/content/species")
      .set("Authorization", `Bearer ${contentManager.accessToken}`)
      .send({
        code: "SILVER_CARP",
        nameBn: "সিলভার কার্প",
        nameEn: "Silver Carp",
        scientificName: "Hypophthalmichthys molitrix",
        category: "CARP",
        advisorySource: "DoF Aquaculture Guide",
        advisoryNotesBn: "তথ্যসূত্র: প্লাঙ্কটন নির্ভর প্রজাতি।",
      })
      .expect(201);

    const campRes = await request(h.app)
      .post("/api/v1/admin/content/campaigns")
      .set("Authorization", `Bearer ${contentManager.accessToken}`)
      .send({
        titleBn: "বর্ষাকালীন পুকুর সতর্কতা",
        titleEn: "Monsoon Pond Advisory",
        bodyBn: "বৃষ্টির পর পুকুরের অক্সিজেন পরীক্ষা করুন।",
        bodyEn: "Check dissolved oxygen after heavy rain.",
      })
      .expect(201);

    const dispatchRes = await request(h.app)
      .post(`/api/v1/admin/content/campaigns/${campRes.body.campaign.id}/dispatch`)
      .set("Authorization", `Bearer ${contentManager.accessToken}`)
      .expect(200);
    expect(dispatchRes.body.campaign.inAppDeliveredCount).toBe(1);
    expect(dispatchRes.body.campaign.pushStatus).toBe("NOT_CONFIGURED");

    await request(h.app)
      .get("/api/v1/admin/users")
      .set("Authorization", `Bearer ${contentManager.accessToken}`)
      .expect(403);
    await request(h.app)
      .get("/api/v1/admin/audit-logs")
      .set("Authorization", `Bearer ${contentManager.accessToken}`)
      .expect(403);

    // 4. Privacy-restricted reason-based Support Inspection workflow
    await request(h.app)
      .get(`/api/v1/admin/farms/${farmId}/support-inspect`)
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .expect(403);

    // Grant time-limited support access
    const ticketRes = await request(h.app)
      .post("/api/v1/admin/support/tickets")
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .send({
        userId: farmer.user.id,
        farmId,
        subject: "Offline pond sync diagnostics",
        initialMessage: "Farmer requested sync queue check on Pond A.",
      })
      .expect(201);

    const pendingGrantRes = await request(h.app)
      .post(`/api/v1/admin/farms/${farmId}/support-access-grants`)
      .set("Authorization", `Bearer ${opsAdmin.accessToken}`)
      .send({
        targetAdminId: supportAgent.adminAccount.id,
        ticketId: ticketRes.body.ticket.id,
        durationMinutes: 30,
        reason: "Request sync diagnostic read for ticket",
      })
      .expect(201);
    expect(pendingGrantRes.body.grant.status).toBe("PENDING");

    await request(h.app)
      .post(
        `/api/v1/admin/farms/${farmId}/support-access-grants/${pendingGrantRes.body.grant.id}/approve`
      )
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({ reason: "Independent approval for ticket diagnostics" })
      .expect(200);

    const inspectRes = await request(h.app)
      .get(`/api/v1/admin/farms/${farmId}/support-inspect`)
      .set("Authorization", `Bearer ${supportAgent.accessToken}`)
      .set("x-support-reason", "Reviewing ticket sync backlog")
      .expect(200);

    expect(inspectRes.body.redactionPolicy).toBe("FINANCE_AND_OWNER_PII_REDACTED");
    expect(inspectRes.body.farm.sales).toBeUndefined();

    // 5. Configuration, Monitoring & Honest NOT_CONFIGURED External Integrations
    await request(h.app)
      .put("/api/v1/admin/configuration/flags")
      .set("Authorization", `Bearer ${opsAdmin.accessToken}`)
      .send({
        key: "enable_voice_notes",
        name: "Voice notes beta",
        enabled: true,
        rolloutPercent: 25,
        reason: "Enable internal rollout flag",
      })
      .expect(200);

    const monitoringRes = await request(h.app)
      .get("/api/v1/admin/monitoring/overview")
      .set("Authorization", `Bearer ${opsAdmin.accessToken}`)
      .expect(200);

    expect(monitoringRes.body.databaseHealth.status).toBe("HEALTHY");
    expect(monitoringRes.body.crashFreeSessions.status).toBe("NOT_CONFIGURED");
    expect(monitoringRes.body.androidAnr.status).toBe("NOT_CONFIGURED");
    expect(monitoringRes.body.backupStatus.status).toBe("NOT_CONFIGURED");

    const backupTrigger = await request(h.app)
      .post("/api/v1/admin/backup/trigger")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(backupTrigger.body.status).toBe("NOT_CONFIGURED");

    // 6. Staff creation omits passwordHash & audit log captures escalation denials cleanly
    const staffRes = await request(h.app)
      .get("/api/v1/admin/staff")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);

    for (const acc of staffRes.body.staff) {
      expect(acc.passwordHash).toBeUndefined();
      expect(acc.mfa?.secretEncrypted).toBeUndefined();
    }

    const deniedAudits = await request(h.app)
      .get("/api/v1/admin/audit-logs?result=DENIED")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(deniedAudits.body.logs.length).toBeGreaterThanOrEqual(4);

    // 7. Account deletion flow: farmer submits deletion -> OPS executes PII erasure & revokes sessions
    const delReq = await request(h.app)
      .delete("/api/v1/account")
      .set("Authorization", `Bearer ${farmer.accessToken}`)
      .send({ reason: "Testing PDPA 2026 deletion workflow" })
      .expect(202);

    await request(h.app)
      .get("/api/v1/farms")
      .set("Authorization", `Bearer ${farmer.accessToken}`)
      .expect(403);

    await request(h.app)
      .post(`/api/v1/admin/users/deletion-requests/${delReq.body.deletionRequestId}/decision`)
      .set("Authorization", `Bearer ${opsAdmin.accessToken}`)
      .send({ decision: "EXECUTED", reviewNote: "Verified retention & executed" })
      .expect(200);

    const erasedUser = await h.prisma.user.findUniqueOrThrow({
      where: { id: farmer.user.id },
    });
    expect(erasedUser.status).toBe("DELETED");
    expect(erasedUser.phone).toBe(`deleted:${farmer.user.id}`);
  });
});
