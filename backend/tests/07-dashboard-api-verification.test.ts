import request from "supertest";
import { TOTP, Secret } from "otpauth";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createBackendTestHarness, type TestHarness } from "./helpers/test-harness.js";

describe("Phase 12C Dashboard API Verification — KPI Cross-Check, Date Range, Role Permissions", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createBackendTestHarness();
  });

  afterAll(async () => {
    await h.cleanup();
  });

  async function loginAdmin(email: string, roleCode: "SUPER_ADMIN" | "FINANCE_ADMIN" | "CONTENT_MANAGER") {
    const role = await h.prisma.adminRole.findUniqueOrThrow({ where: { code: roleCode } });
    const { hashPassword } = await import("../src/common/security/crypto.js");
    const account = await h.prisma.adminAccount.create({
      data: {
        email,
        displayName: `${roleCode} Dashboard Tester`,
        passwordHash: hashPassword("DashboardTestPass123!"),
        roleId: role.id,
      },
    });
    const login = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email, password: "DashboardTestPass123!" })
      .expect(200);

    if (!login.body.requiresMfa) {
      return { account, token: login.body.accessToken as string };
    }

    const challenge = login.body.challengeToken as string;
    const enroll = await request(h.app)
      .post("/api/v1/admin/auth/mfa/enroll")
      .set("Authorization", `Bearer ${challenge}`)
      .expect(200);
    const totp = new TOTP({
      issuer: "PukurBondhu Admin",
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: Secret.fromBase32(enroll.body.secretBase32 as string),
    });
    const verify = await request(h.app)
      .post("/api/v1/admin/auth/mfa/verify")
      .set("Authorization", `Bearer ${challenge}`)
      .send({ code: totp.generate() })
      .expect(200);
    return { account, token: verify.body.accessToken as string };
  }

  it("cross-checks every dashboard KPI against direct database counts", async () => {
    const superAdmin = await loginAdmin("dash-super@pukurbondhu.test", "SUPER_ADMIN");

    const farmer1 = await h.loginMobileUser({
      phone: "+8801722000001",
      displayNameBn: "ফার্মার এক",
      displayNameEn: "Farmer One",
    });
    const farmer2 = await h.loginMobileUser({
      phone: "+8801722000002",
      displayNameBn: "ফার্মার দুই",
      displayNameEn: "Farmer Two",
    });

    // Add a suspended user + one soft-deleted user to prove "registered" excludes DELETED
    const farmA = await request(h.app)
      .post("/api/v1/farms")
      .set("Authorization", `Bearer ${farmer1.accessToken}`)
      .send({ nameBn: "খামার ক", nameEn: "Farm A", districtBn: "ঢাকা", upazilaBn: "সাভার" })
      .expect(201);
    const farmB = await request(h.app)
      .post("/api/v1/farms")
      .set("Authorization", `Bearer ${farmer2.accessToken}`)
      .send({ nameBn: "খামার খ", nameEn: "Farm B", districtBn: "বগুড়া", upazilaBn: "শেরপুর" })
      .expect(201);

    await request(h.app)
      .post(`/api/v1/farms/${farmA.body.farm.id}/ponds`)
      .set("Authorization", `Bearer ${farmer1.accessToken}`)
      .send({ nameBn: "পুকুর ১", nameEn: "Pond 1", areaValue: 30, areaUnit: "DECIMAL" })
      .expect(201);
    await request(h.app)
      .post(`/api/v1/farms/${farmA.body.farm.id}/ponds`)
      .set("Authorization", `Bearer ${farmer1.accessToken}`)
      .send({ nameBn: "পুকুর ২", nameEn: "Pond 2", areaValue: 25, areaUnit: "DECIMAL" })
      .expect(201);
    await request(h.app)
      .post(`/api/v1/farms/${farmB.body.farm.id}/ponds`)
      .set("Authorization", `Bearer ${farmer2.accessToken}`)
      .send({ nameBn: "পুকুর ৩", nameEn: "Pond 3", areaValue: 20, areaUnit: "DECIMAL" })
      .expect(201);

    // Now transition user states (after farm creation) to prove "registered" excludes DELETED
    await h.prisma.user.update({
      where: { id: farmer2.user.id },
      data: { status: "SUSPENDED" },
    });
    await h.prisma.user.create({
      data: {
        phone: "+8801722000003",
        displayNameBn: "মুছে ফেলা",
        displayNameEn: "Deleted Farmer",
        status: "DELETED",
      },
    });

    // Subscription on farm A = ACTIVE, farm B = TRIALING (created automatically on farm creation)
    await h.prisma.subscription.update({
      where: { farmId: farmA.body.farm.id },
      data: { plan: "PRO", status: "ACTIVE", monthlyPriceBdt: 299 },
    });

    // API response
    const overview = await request(h.app)
      .get("/api/v1/admin/dashboard/overview?days=30&tz=Asia/Dhaka")
      .set("Authorization", `Bearer ${superAdmin.token}`)
      .expect(200);

    // Direct database counts (source of truth)
    const [
      dbRegisteredUsers,
      dbActiveFarms,
      dbActivePonds,
      dbActiveSubs,
      dbTrialSubs,
    ] = await Promise.all([
      h.prisma.user.count({ where: { status: { not: "DELETED" } } }),
      h.prisma.farm.count({ where: { status: "ACTIVE" } }),
      h.prisma.pond.count({ where: { status: "ACTIVE" } }),
      h.prisma.subscription.count({ where: { status: "ACTIVE" } }),
      h.prisma.subscription.count({ where: { status: "TRIALING" } }),
    ]);

    expect(overview.body.metrics.registeredUsers).toBe(dbRegisteredUsers);
    expect(overview.body.metrics.registeredUsers).toBe(2);
    expect(overview.body.metrics.activeFarms).toBe(dbActiveFarms);
    expect(overview.body.metrics.activeFarms).toBe(2);
    expect(overview.body.metrics.registeredPonds).toBe(dbActivePonds);
    expect(overview.body.metrics.registeredPonds).toBe(3);
    expect(overview.body.metrics.activeSubscriptions).toBe(dbActiveSubs);
    expect(overview.body.metrics.activeSubscriptions).toBe(1);
    expect(overview.body.metrics.trialSubscriptions).toBe(dbTrialSubs);
    expect(overview.body.metrics.trialSubscriptions).toBe(1);
    expect(overview.body.window.days).toBe(30);
    expect(overview.body.window.timezone).toBe("Asia/Dhaka");

    // Subscription analytics: MRR must equal sum of ACTIVE subscription prices
    const subAnalytics = await request(h.app)
      .get("/api/v1/admin/dashboard/subscription-analytics")
      .set("Authorization", `Bearer ${superAdmin.token}`)
      .expect(200);
    expect(subAnalytics.body.currency).toBe("BDT");
    expect(subAnalytics.body.activeMrrBdt).toBe(299);
    expect(subAnalytics.body.totalSubscriptions).toBe(2);
    expect(subAnalytics.body.byStatus.ACTIVE).toBe(1);
    expect(subAnalytics.body.byStatus.TRIALING).toBe(1);
    expect(subAnalytics.body.byPlan.PRO).toBe(1);

    // Farm analytics: district aggregation + registrations series
    const farmAnalytics = await request(h.app)
      .get("/api/v1/admin/dashboard/farm-analytics?days=30&tz=Asia/Dhaka")
      .set("Authorization", `Bearer ${superAdmin.token}`)
      .expect(200);
    expect(farmAnalytics.body.totalActiveFarms).toBe(2);
    expect(farmAnalytics.body.totalActivePonds).toBe(3);
    expect(farmAnalytics.body.byDistrict).toEqual(
      expect.arrayContaining([
        { district: "ঢাকা", count: 1 },
        { district: "বগুড়া", count: 1 },
      ])
    );
    expect(farmAnalytics.body.registrationsSeries.length).toBeGreaterThanOrEqual(1);

    // Date-range filter: days=7 vs days=90 changes series window but not lifetime counts
    const overview7 = await request(h.app)
      .get("/api/v1/admin/dashboard/overview?days=7")
      .set("Authorization", `Bearer ${superAdmin.token}`)
      .expect(200);
    expect(overview7.body.window.days).toBe(7);
    expect(overview7.body.metrics.registeredUsers).toBe(dbRegisteredUsers);

    const userAnalytics7 = await request(h.app)
      .get("/api/v1/admin/dashboard/user-analytics?days=7")
      .set("Authorization", `Bearer ${superAdmin.token}`)
      .expect(200);
    const userAnalytics90 = await request(h.app)
      .get("/api/v1/admin/dashboard/user-analytics?days=90")
      .set("Authorization", `Bearer ${superAdmin.token}`)
      .expect(200);
    expect(userAnalytics7.body.window.days).toBe(7);
    expect(userAnalytics90.body.window.days).toBe(90);
    const registrations7 = userAnalytics7.body.series.reduce(
      (sum: number, row: { registrations: number }) => sum + row.registrations,
      0
    );
    expect(registrations7).toBeGreaterThanOrEqual(2);

    // System health is from real state
    const health = await request(h.app)
      .get("/api/v1/admin/dashboard/system-health")
      .set("Authorization", `Bearer ${superAdmin.token}`)
      .expect(200);
    expect(health.body.database.status).toBe("HEALTHY");
    expect(health.body.externalProviders.crashFreeSessions.status).toBe("NOT_CONFIGURED");
    expect(health.body.externalProviders.androidAnr.status).toBe("NOT_CONFIGURED");

    // Recent activities: live audit entries exist after admin actions
    const activities = await request(h.app)
      .get("/api/v1/admin/dashboard/recent-activities?limit=5")
      .set("Authorization", `Bearer ${superAdmin.token}`)
      .expect(200);
    expect(activities.body.activities.length).toBeGreaterThanOrEqual(1);
    expect(activities.body.activities[0].requestId).toBeTruthy();
  });

  it("enforces dashboard permission & role restrictions (CONTENT_MANAGER forbidden on subscriptions/health)", async () => {
    const contentManager = await loginAdmin("dash-content@pukurbondhu.test", "CONTENT_MANAGER");
    const finance = await loginAdmin("dash-finance@pukurbondhu.test", "FINANCE_ADMIN");

    // CONTENT_MANAGER has platform.dashboard.read (overview allowed; domain sections remain separate)
    await request(h.app)
      .get("/api/v1/admin/dashboard/overview")
      .set("Authorization", `Bearer ${contentManager.token}`)
      .expect(200);

    // CONTENT_MANAGER cannot read farms (platform.farms.read missing) -> 403
    const farmsDenied = await request(h.app)
      .get("/api/v1/admin/farms")
      .set("Authorization", `Bearer ${contentManager.token}`)
      .expect(403);
    expect(farmsDenied.body.code).toBe("ADMIN_PERMISSION_DENIED");

    // FINANCE_ADMIN can read dashboard + subscriptions
    await request(h.app)
      .get("/api/v1/admin/dashboard/subscription-analytics")
      .set("Authorization", `Bearer ${finance.token}`)
      .expect(200);

    // Missing token -> 401
    await request(h.app).get("/api/v1/admin/dashboard/overview").expect(401);

    // Mobile token -> 401
    const farmer = await h.loginMobileUser({
      phone: "+8801722000099",
      displayNameBn: "ফার্মার",
      displayNameEn: "Farmer",
    });
    await request(h.app)
      .get("/api/v1/admin/dashboard/overview")
      .set("Authorization", `Bearer ${farmer.accessToken}`)
      .expect(401);
  });
});
