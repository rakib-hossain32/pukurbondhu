import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AdminRoleCode,
  FarmRole,
} from "../generated/prisma/client.js";
import {
  ADMIN_PERMISSIONS,
  ROLE_PERMISSION_MAP,
} from "../src/database/seed-rbac.js";
import { createBackendTestHarness, type TestHarness } from "./helpers/test-harness.js";

type AdminActor = Awaited<
  ReturnType<TestHarness["createAndAuthenticateAdmin"]>
>;

type RoleMap = Record<AdminRoleCode, AdminActor>;

type FarmerFixture = {
  userId: string;
  accessToken: string;
  farmId: string;
  phone: string;
};

const ALL_ROLES: readonly AdminRoleCode[] = [
  "SUPER_ADMIN",
  "OPERATIONS_ADMIN",
  "FINANCE_ADMIN",
  "SUPPORT_AGENT",
  "CONTENT_MANAGER",
];

async function createActor(
  h: TestHarness,
  roleCode: AdminRoleCode,
  suffix: string
): Promise<AdminActor> {
  return h.createAndAuthenticateAdmin({
    email: `ab04-${suffix}-${roleCode.toLowerCase()}@pukurbondhu.test`,
    displayName: `AB-04 ${roleCode} ${suffix}`,
    password: `Ab04${suffix}${roleCode}Pass123!`,
    roleCode,
  });
}

async function createRoleMap(h: TestHarness): Promise<RoleMap> {
  const roles = {} as RoleMap;
  for (const role of ALL_ROLES) {
    roles[role] = await createActor(h, role, "matrix");
  }
  return roles;
}

async function createFarmerFarm(
  h: TestHarness,
  suffix: string,
  phone: string
): Promise<FarmerFixture> {
  const mobile = await h.loginMobileUser({
    phone,
    displayNameBn: `AB-04 কৃষক ${suffix}`,
    displayNameEn: `AB-04 Farmer ${suffix}`,
  });
  const farmRes = await request(h.app)
    .post("/api/v1/farms")
    .set("Authorization", `Bearer ${mobile.accessToken}`)
    .send({
      nameBn: `AB-04 খামার ${suffix}`,
      nameEn: `AB-04 Farm ${suffix}`,
      districtBn: "ঢাকা",
      upazilaBn: "সাভার",
    });
  if (farmRes.status !== 201) {
    throw new Error(`Failed to create AB-04 farm: ${farmRes.status}`);
  }
  return {
    userId: mobile.user.id,
    accessToken: mobile.accessToken,
    farmId: farmRes.body.farm.id as string,
    phone,
  };
}

async function createTicket(
  h: TestHarness,
  support: AdminActor,
  farmer: FarmerFixture,
  subject: string
): Promise<string> {
  const res = await request(h.app)
    .post("/api/v1/admin/support/tickets")
    .set("Authorization", `Bearer ${support.accessToken}`)
    .send({
      userId: farmer.userId,
      farmId: farmer.farmId,
      subject,
      initialMessage: `Safe AB-04 test ticket: ${subject}`,
    });
  if (res.status !== 201) {
    throw new Error(`Failed to create AB-04 ticket: ${res.status}`);
  }
  return res.body.ticket.id as string;
}

async function setStepUpFresh(
  h: TestHarness,
  sessions: readonly string[],
  fresh = true
): Promise<void> {
  await h.prisma.adminSession.updateMany({
    where: { id: { in: [...sessions] } },
    data: {
      stepUpVerifiedAt: fresh
        ? new Date()
        : new Date(Date.now() - 11 * 60 * 1000),
    },
  });
}

function bearer(actor: AdminActor): { Authorization: string } {
  return { Authorization: `Bearer ${actor.accessToken}` };
}

describe("AB-04 Platform RBAC and authorization architecture", () => {
  let h: TestHarness;
  let admins: RoleMap;
  let farmerA: FarmerFixture;
  let farmerB: FarmerFixture;
  let ticketA: string;

  beforeAll(async () => {
    h = await createBackendTestHarness();
    admins = await createRoleMap(h);
    farmerA = await createFarmerFarm(h, "Primary", "+8801740400001");
    farmerB = await createFarmerFarm(h, "Secondary", "+8801740400002");
    ticketA = await createTicket(
      h,
      admins.SUPPORT_AGENT,
      farmerA,
      "AB-04 primary ticket"
    );
  });

  afterAll(async () => {
    await h.cleanup();
  });

  it("seeds a granular platform permission catalog and deny-by-default role mappings", async () => {
    const catalogCodes = ADMIN_PERMISSIONS.map((permission) => permission.code);
    expect(catalogCodes).toHaveLength(50);
    expect(new Set(catalogCodes).size).toBe(50);
    expect(catalogCodes.every((code) => code.startsWith("platform."))).toBe(true);
    expect(catalogCodes.some((code) => code.startsWith("admin."))).toBe(false);

    for (const [roleCode, config] of Object.entries(ROLE_PERMISSION_MAP) as Array<
      [AdminRoleCode, (typeof ROLE_PERMISSION_MAP)[AdminRoleCode]]
    >) {
      expect(config.requiresMfa).toBe(true);
      expect(
        config.permissions.every((permission) =>
          catalogCodes.includes(permission as (typeof catalogCodes)[number])
        )
      ).toBe(true);

      const role = await h.prisma.adminRole.findUniqueOrThrow({
        where: { code: roleCode },
        include: {
          permissions: { include: { permission: true } },
        },
      });
      const storedCodes = role.permissions
        .map((rolePermission) => rolePermission.permission.code)
        .sort();
      expect(role.requiresMfa).toBe(true);
      expect(storedCodes).toEqual([...config.permissions].sort());
    }

    const storedPermissions = await h.prisma.adminPermission.findMany({
      select: { code: true },
    });
    expect(storedPermissions.map((permission) => permission.code).sort()).toEqual(
      [...catalogCodes].sort()
    );
    expect(
      storedPermissions.some((permission) => permission.code.startsWith("admin."))
    ).toBe(false);

    expect(Object.values(FarmRole)).toEqual([
      "OWNER",
      "MANAGER",
      "WORKER",
      "ACCOUNTANT",
    ]);
    expect(
      Object.values(FarmRole).some((role) =>
        catalogCodes.includes(role as (typeof catalogCodes)[number])
      )
    ).toBe(false);
  });

  it("enforces the role allow/deny matrix on every sensitive read surface", async () => {
    const cases: Array<{
      path: string;
      allowed: AdminRoleCode[];
    }> = [
      { path: "/api/v1/admin/dashboard/overview", allowed: ALL_ROLES.slice() },
      {
        path: "/api/v1/admin/dashboard/user-analytics",
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN", "SUPPORT_AGENT"],
      },
      {
        path: "/api/v1/admin/dashboard/farm-analytics",
        allowed: [
          "SUPER_ADMIN",
          "OPERATIONS_ADMIN",
          "FINANCE_ADMIN",
          "SUPPORT_AGENT",
        ],
      },
      {
        path: "/api/v1/admin/dashboard/subscription-analytics",
        allowed: ["SUPER_ADMIN", "FINANCE_ADMIN"],
      },
      {
        path: "/api/v1/admin/dashboard/system-health",
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN"],
      },
      {
        path: "/api/v1/admin/dashboard/recent-activities?limit=5",
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN", "FINANCE_ADMIN"],
      },
      {
        path: "/api/v1/admin/users",
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN", "SUPPORT_AGENT"],
      },
      {
        path: "/api/v1/admin/users/deletion-requests",
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN"],
      },
      {
        path: "/api/v1/admin/farms",
        allowed: [
          "SUPER_ADMIN",
          "OPERATIONS_ADMIN",
          "FINANCE_ADMIN",
          "SUPPORT_AGENT",
        ],
      },
      {
        path: `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`,
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN"],
      },
      {
        path: "/api/v1/admin/subscriptions",
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN", "FINANCE_ADMIN"],
      },
      {
        path: "/api/v1/admin/content/species",
        allowed: ["SUPER_ADMIN", "CONTENT_MANAGER"],
      },
      {
        path: "/api/v1/admin/support/tickets",
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN", "SUPPORT_AGENT"],
      },
      {
        path: "/api/v1/admin/monitoring/overview",
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN"],
      },
      {
        path: "/api/v1/admin/configuration/flags",
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN"],
      },
      {
        path: "/api/v1/admin/staff",
        allowed: ["SUPER_ADMIN"],
      },
      {
        path: "/api/v1/admin/audit-logs?pageSize=10",
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN", "FINANCE_ADMIN"],
      },
      {
        path: "/api/v1/admin/backup/status",
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN", "FINANCE_ADMIN"],
      },
    ];

    for (const matrixCase of cases) {
      for (const role of ALL_ROLES) {
        const response = await request(h.app)
          .get(matrixCase.path)
          .set(bearer(admins[role]));
        if (matrixCase.allowed.includes(role)) {
          expect(response.status, `${role} ${matrixCase.path}`).toBe(200);
        } else {
          expect(response.status, `${role} ${matrixCase.path}`).toBe(403);
          expect(response.body.code).toBe("ADMIN_PERMISSION_DENIED");
        }
      }
    }

    const deniedAudit = await h.prisma.adminAuditLog.count({
      where: {
        action: "PERMISSION_ESCALATION_ATTEMPT",
        result: "DENIED",
      },
    });
    expect(deniedAudit).toBeGreaterThan(0);
  });

  it("filters dashboard, farm, subscription and audit fields to the least privilege required", async () => {
    await h.prisma.subscription.update({
      where: { farmId: farmerA.farmId },
      data: { plan: "PRO", status: "ACTIVE", monthlyPriceBdt: 299 },
    });

    await request(h.app)
      .put("/api/v1/admin/configuration/flags")
      .set(bearer(admins.SUPER_ADMIN))
      .send({
        key: "ab04_field_filter_flag",
        name: "AB-04 field filter flag",
        enabled: true,
        rolloutPercent: 10,
        reason: "Create before/after audit details for field filtering",
      })
      .expect(200);

    const supportOverview = await request(h.app)
      .get("/api/v1/admin/dashboard/overview")
      .set(bearer(admins.SUPPORT_AGENT))
      .expect(200);
    expect(supportOverview.body.metrics.registeredUsers).toBeTypeOf("number");
    expect(supportOverview.body.metrics.activeFarms).toBeTypeOf("number");
    expect(supportOverview.body.metrics).not.toHaveProperty("activeSubscriptions");
    expect(supportOverview.body.metrics).not.toHaveProperty("trialSubscriptions");
    expect(supportOverview.body.metrics).not.toHaveProperty("failedSyncCount");
    expect(supportOverview.body.metrics).not.toHaveProperty("apiErrorRatePct");

    const contentOverview = await request(h.app)
      .get("/api/v1/admin/dashboard/overview")
      .set(bearer(admins.CONTENT_MANAGER))
      .expect(200);
    expect(contentOverview.body.metrics).toEqual({});

    const financeOverview = await request(h.app)
      .get("/api/v1/admin/dashboard/overview")
      .set(bearer(admins.FINANCE_ADMIN))
      .expect(200);
    expect(financeOverview.body.metrics.activeSubscriptions).toBeTypeOf("number");
    expect(financeOverview.body.metrics).not.toHaveProperty("registeredUsers");

    const supportFarms = await request(h.app)
      .get("/api/v1/admin/farms?pageSize=50")
      .set(bearer(admins.SUPPORT_AGENT))
      .expect(200);
    const supportFarm = (
      supportFarms.body.farms as Array<Record<string, unknown>>
    ).find((farm) => farm.id === farmerA.farmId);
    expect(supportFarm).toBeDefined();
    expect(supportFarm).not.toHaveProperty("subscription");
    expect(JSON.stringify(supportFarm)).not.toContain("monthlyPriceBdt");

    const opsFarms = await request(h.app)
      .get("/api/v1/admin/farms?pageSize=50")
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(200);
    const opsFarm = (
      opsFarms.body.farms as Array<Record<string, unknown>>
    ).find((farm) => farm.id === farmerA.farmId);
    expect(opsFarm?.subscription).toEqual({ plan: "PRO", status: "ACTIVE" });
    expect(JSON.stringify(opsFarm)).not.toContain("monthlyPriceBdt");

    const opsSubscriptions = await request(h.app)
      .get("/api/v1/admin/subscriptions")
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(200);
    const opsSubscription = (
      opsSubscriptions.body.subscriptions as Array<Record<string, unknown>>
    ).find((subscription) => subscription.farmId === farmerA.farmId);
    expect(opsSubscription).toBeDefined();
    expect(opsSubscription).not.toHaveProperty("monthlyPriceBdt");

    const financeSubscriptions = await request(h.app)
      .get("/api/v1/admin/subscriptions")
      .set(bearer(admins.FINANCE_ADMIN))
      .expect(200);
    const financeSubscription = (
      financeSubscriptions.body.subscriptions as Array<Record<string, unknown>>
    ).find((subscription) => subscription.farmId === farmerA.farmId);
    expect(financeSubscription?.monthlyPriceBdt).toBe(299);

    const opsActivities = await request(h.app)
      .get("/api/v1/admin/dashboard/recent-activities?limit=50")
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(200);
    expect(
      (opsActivities.body.activities as Array<Record<string, unknown>>).every(
        (activity) => !("beforeJson" in activity) && !("afterJson" in activity)
      )
    ).toBe(true);

    const superActivities = await request(h.app)
      .get("/api/v1/admin/dashboard/recent-activities?limit=50")
      .set(bearer(admins.SUPER_ADMIN))
      .expect(200);
    expect(
      (superActivities.body.activities as Array<Record<string, unknown>>).some(
        (activity) => "afterJson" in activity
      )
    ).toBe(true);

    const opsAuditLogs = await request(h.app)
      .get("/api/v1/admin/audit-logs?action=FEATURE_FLAG_UPDATED&pageSize=10")
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(200);
    expect(
      (opsAuditLogs.body.logs as Array<Record<string, unknown>>).every(
        (log) => !("beforeJson" in log) && !("afterJson" in log)
      )
    ).toBe(true);

    const superAuditLogs = await request(h.app)
      .get("/api/v1/admin/audit-logs?action=FEATURE_FLAG_UPDATED&pageSize=10")
      .set(bearer(admins.SUPER_ADMIN))
      .expect(200);
    expect(
      (superAuditLogs.body.logs as Array<Record<string, unknown>>).some(
        (log) => "afterJson" in log
      )
    ).toBe(true);
  });

  it("makes campaign dispatch single-use and enforces audience filters", async () => {
    await setStepUpFresh(h, [admins.CONTENT_MANAGER.sessionId]);
    const activeUsers = await h.prisma.user.count({
      where: { status: "ACTIVE" },
    });

    const created = await request(h.app)
      .post("/api/v1/admin/content/campaigns")
      .set(bearer(admins.CONTENT_MANAGER))
      .send({
        titleBn: "AB-04 এককালীন ক্যাম্পেইন",
        titleEn: "AB-04 single-use campaign",
        bodyBn: "নিরাপদ এককালীন ক্যাম্পেইন পরীক্ষা।",
        bodyEn: "Safe single-use campaign verification.",
        targetRole: "ALL",
      });
    expect(created.status).toBe(201);
    const campaignId = created.body.campaign.id as string;

    await request(h.app)
      .post(`/api/v1/admin/content/campaigns/${campaignId}/dispatch`)
      .set(bearer(admins.CONTENT_MANAGER))
      .expect(200);
    expect(
      await h.prisma.notification.count({ where: { campaignId } })
    ).toBe(activeUsers);

    await setStepUpFresh(h, [admins.CONTENT_MANAGER.sessionId]);
    const repeatedDispatch = await request(h.app)
      .post(`/api/v1/admin/content/campaigns/${campaignId}/dispatch`)
      .set(bearer(admins.CONTENT_MANAGER));
    expect(repeatedDispatch.status).toBe(409);
    expect(repeatedDispatch.body.code).toBe("CONFLICT");
    expect(
      await h.prisma.notification.count({ where: { campaignId } })
    ).toBe(activeUsers);

    const nonMatching = await request(h.app)
      .post("/api/v1/admin/content/campaigns")
      .set(bearer(admins.CONTENT_MANAGER))
      .send({
        titleBn: "AB-04 অমিল দর্শক ক্যাম্পেইন",
        titleEn: "AB-04 non-matching audience",
        bodyBn: "এই বার্তা কোনো ব্যবহারকারীর কাছে যাবে না।",
        bodyEn: "This campaign must not match any recipient.",
        targetRole: "NO_SUCH_ROLE",
        targetDistrict: "NO_SUCH_DISTRICT",
        targetPlan: "TEAM",
      });
    expect(nonMatching.status).toBe(201);
    const nonMatchingId = nonMatching.body.campaign.id as string;

    await setStepUpFresh(h, [admins.CONTENT_MANAGER.sessionId]);
    await request(h.app)
      .post(`/api/v1/admin/content/campaigns/${nonMatchingId}/dispatch`)
      .set(bearer(admins.CONTENT_MANAGER))
      .expect(200);
    expect(
      await h.prisma.notification.count({
        where: { campaignId: nonMatchingId },
      })
    ).toBe(0);
  });

  it("enforces the support-grant lifecycle, independent actors, ticket binding, expiry and revocation", async () => {
    const opsTwo = await createActor(h, "OPERATIONS_ADMIN", "secondary");
    const ticketB = await createTicket(
      h,
      admins.SUPPORT_AGENT,
      farmerB,
      "AB-04 secondary ticket"
    );

    const supportSelfGrant = await request(h.app)
      .post(`/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`)
      .set(bearer(admins.SUPPORT_AGENT))
      .send({
        targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
        ticketId: ticketA,
        durationMinutes: 30,
        reason: "Support must never self-grant access",
      });
    expect(supportSelfGrant.status).toBe(403);
    expect(supportSelfGrant.body.code).toBe("ADMIN_PERMISSION_DENIED");

    const selfTarget = await request(h.app)
      .post(`/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        targetAdminId: admins.OPERATIONS_ADMIN.adminAccount.id,
        ticketId: ticketA,
        durationMinutes: 30,
        reason: "Requester cannot target themselves",
      });
    expect(selfTarget.status).toBe(403);
    expect(selfTarget.body.code).toBe("SUPPORT_GRANT_SELF_TARGET");

    const wrongFarmTicket = await request(h.app)
      .post(`/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
        ticketId: ticketB,
        durationMinutes: 30,
        reason: "Ticket from another farm must be rejected",
      });
    expect(wrongFarmTicket.status).toBe(403);
    expect(wrongFarmTicket.body.code).toBe("SUPPORT_TICKET_FARM_MISMATCH");

    await h.prisma.supportTicket.update({
      where: { id: ticketA },
      data: { status: "CLOSED" },
    });
    const closedTicket = await request(h.app)
      .post(`/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
        ticketId: ticketA,
        durationMinutes: 30,
        reason: "Closed ticket cannot authorize a grant",
      });
    expect(closedTicket.status).toBe(409);
    await h.prisma.supportTicket.update({
      where: { id: ticketA },
      data: { status: "OPEN" },
    });

    await h.prisma.adminAccount.update({
      where: { id: admins.SUPPORT_AGENT.adminAccount.id },
      data: { status: "SUSPENDED" },
    });
    const inactiveTarget = await request(h.app)
      .post(`/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
        ticketId: ticketA,
        durationMinutes: 30,
        reason: "Inactive target must not receive support grants",
      });
    expect(inactiveTarget.status).toBe(404);
    await h.prisma.adminAccount.update({
      where: { id: admins.SUPPORT_AGENT.adminAccount.id },
      data: { status: "ACTIVE" },
    });

    const pendingGrantRes = await request(h.app)
      .post(`/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
        ticketId: ticketA,
        durationMinutes: 30,
        reason: "Request time-limited support inspection for ticket",
        status: "APPROVED",
        approvedByAdminId: admins.OPERATIONS_ADMIN.adminAccount.id,
      });
    expect(pendingGrantRes.status).toBe(201);
    expect(pendingGrantRes.body.grant.status).toBe("PENDING");
    expect(pendingGrantRes.body.grant.approvedByAdminId).toBeNull();
    const pendingGrantId = pendingGrantRes.body.grant.id as string;

    const inspectBeforeApproval = await request(h.app)
      .get(`/api/v1/admin/farms/${farmerA.farmId}/support-inspect`)
      .set(bearer(admins.SUPPORT_AGENT))
      .set("x-support-reason", "Checking pending grant enforcement");
    expect(inspectBeforeApproval.status).toBe(403);
    expect(inspectBeforeApproval.body.code).toBe("SUPPORT_GRANT_REQUIRED");

    const selfApproval = await request(h.app)
      .post(
        `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${pendingGrantId}/approve`
      )
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ reason: "Requester must not approve their own request" });
    expect(selfApproval.status).toBe(403);
    expect(selfApproval.body.code).toBe("SUPPORT_GRANT_SELF_APPROVAL");

    const supportApproval = await request(h.app)
      .post(
        `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${pendingGrantId}/approve`
      )
      .set(bearer(admins.SUPPORT_AGENT))
      .send({ reason: "Support agent cannot approve grants" });
    expect(supportApproval.status).toBe(403);
    expect(supportApproval.body.code).toBe("ADMIN_PERMISSION_DENIED");

    await request(h.app)
      .post(
        `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${pendingGrantId}/approve`
      )
      .set(bearer(admins.SUPER_ADMIN))
      .send({ reason: "Independent Super Admin approval" })
      .expect(200);

    const inspectApproved = await request(h.app)
      .get(`/api/v1/admin/farms/${farmerA.farmId}/support-inspect`)
      .set(bearer(admins.SUPPORT_AGENT))
      .set("x-support-reason", "Inspecting farm under approved support ticket")
      .expect(200);
    expect(inspectApproved.body.redactionPolicy).toBe(
      "FINANCE_AND_OWNER_PII_REDACTED"
    );
    const inspectJson = JSON.stringify(inspectApproved.body);
    expect(inspectJson).not.toContain(farmerA.phone);
    expect(inspectJson).not.toContain("monthlyPriceBdt");
    expect(inspectApproved.body.farm).not.toHaveProperty("subscription");
    expect(inspectApproved.body.farm).not.toHaveProperty("sales");
    expect(inspectApproved.body.farm).not.toHaveProperty("expenses");

    await h.prisma.supportAccessGrant.update({
      where: { id: pendingGrantId },
      data: {
        createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    const expiredInspect = await request(h.app)
      .get(`/api/v1/admin/farms/${farmerA.farmId}/support-inspect`)
      .set(bearer(admins.SUPPORT_AGENT))
      .set("x-support-reason", "Checking expired grant enforcement");
    expect(expiredInspect.status).toBe(403);
    expect(expiredInspect.body.code).toBe("SUPPORT_GRANT_REQUIRED");

    const listedGrants = await request(h.app)
      .get(`/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(200);
    const expiredGrant = (
      listedGrants.body.grants as Array<Record<string, unknown>>
    ).find((grant) => grant.id === pendingGrantId);
    expect(expiredGrant?.status).toBe("EXPIRED");

    const revokeRequest = await request(h.app)
      .post(`/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
        ticketId: ticketA,
        durationMinutes: 30,
        reason: "Create grant for revocation test",
      });
    expect(revokeRequest.status).toBe(201);
    const revocableId = revokeRequest.body.grant.id as string;
    await request(h.app)
      .post(
        `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${revocableId}/approve`
      )
      .set(bearer(admins.SUPER_ADMIN))
      .send({ reason: "Approve before revocation test" })
      .expect(200);
    await request(h.app)
      .post(
        `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${revocableId}/revoke`
      )
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ reason: "Revoking grant during security verification" })
      .expect(200);
    const inspectRevoked = await request(h.app)
      .get(`/api/v1/admin/farms/${farmerA.farmId}/support-inspect`)
      .set(bearer(admins.SUPPORT_AGENT))
      .set("x-support-reason", "Checking revoked grant enforcement");
    expect(inspectRevoked.status).toBe(403);
    expect(inspectRevoked.body.code).toBe("SUPPORT_GRANT_REQUIRED");

    const revokeAgain = await request(h.app)
      .post(
        `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${revocableId}/revoke`
      )
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ reason: "Repeated revocation must be rejected" });
    expect(revokeAgain.status).toBe(409);

    const targetApprovalRequest = await request(h.app)
      .post(`/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`)
      .set(bearer(admins.SUPER_ADMIN))
      .send({
        targetAdminId: opsTwo.adminAccount.id,
        ticketId: ticketA,
        durationMinutes: 30,
        reason: "Target self-approval separation test",
      });
    expect(targetApprovalRequest.status).toBe(201);
    const targetGrantId = targetApprovalRequest.body.grant.id as string;
    const targetSelfApproval = await request(h.app)
      .post(
        `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${targetGrantId}/approve`
      )
      .set(bearer(opsTwo))
      .send({ reason: "Target must not approve their own grant" });
    expect(targetSelfApproval.status).toBe(403);
    expect(targetSelfApproval.body.code).toBe("SUPPORT_GRANT_TARGET_APPROVAL");
    await request(h.app)
      .post(
        `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${targetGrantId}/approve`
      )
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ reason: "Independent approver for secondary operator" })
      .expect(200);

    const wrongFarmRevoke = await request(h.app)
      .post(
        `/api/v1/admin/farms/${farmerB.farmId}/support-access-grants/${targetGrantId}/revoke`
      )
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ reason: "Cross-farm grant identifiers must not resolve" });
    expect(wrongFarmRevoke.status).toBe(404);

    const closedTicketGrantRequest = await request(h.app)
      .post(`/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
        ticketId: ticketA,
        durationMinutes: 30,
        reason: "Create grant before closing its ticket",
      });
    expect(closedTicketGrantRequest.status).toBe(201);
    const closedTicketGrantId = closedTicketGrantRequest.body.grant.id as string;
    await request(h.app)
      .post(
        `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${closedTicketGrantId}/approve`
      )
      .set(bearer(admins.SUPER_ADMIN))
      .send({ reason: "Approve before closing the bound ticket" })
      .expect(200);
    await h.prisma.supportTicket.update({
      where: { id: ticketA },
      data: { status: "CLOSED" },
    });
    const inspectClosedTicket = await request(h.app)
      .get(`/api/v1/admin/farms/${farmerA.farmId}/support-inspect`)
      .set(bearer(admins.SUPPORT_AGENT))
      .set("x-support-reason", "Checking closed ticket grant enforcement");
    expect(inspectClosedTicket.status).toBe(403);
    expect(inspectClosedTicket.body.code).toBe("SUPPORT_GRANT_TICKET_INVALID");
    await h.prisma.supportTicket.update({
      where: { id: ticketA },
      data: { status: "OPEN" },
    });

    const missingTicket = await request(h.app)
      .post(`/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
        durationMinutes: 30,
        reason: "Grant request without a ticket must fail validation",
      });
    expect(missingTicket.status).toBe(422);

    await expect(
      h.prisma.supportAccessGrant.create({
        data: {
          adminId: admins.SUPPORT_AGENT.adminAccount.id,
          farmId: farmerA.farmId,
          ticketId: ticketA,
          reason: "Database separation constraint verification",
          requestedByAdminId: admins.SUPPORT_AGENT.adminAccount.id,
          approvedByAdminId: admins.OPERATIONS_ADMIN.adminAccount.id,
          status: "APPROVED",
          approvedAt: new Date(),
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      })
    ).rejects.toThrow();
  });

  it("requires recent step-up authentication for privileged mutations and support inspection", async () => {
    const sessions = ALL_ROLES.map((role) => admins[role].sessionId);
    const randomId = randomUUID();
    const checks: Array<{
      actor: AdminActor;
      method: "get" | "post" | "patch" | "put";
      path: string;
      body?: Record<string, unknown>;
      headers?: Record<string, string>;
    }> = [
      {
        actor: admins.OPERATIONS_ADMIN,
        method: "post",
        path: `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`,
        body: {
          targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
          ticketId: ticketA,
          durationMinutes: 30,
          reason: "Step-up enforcement for grant request",
        },
      },
      {
        actor: admins.OPERATIONS_ADMIN,
        method: "post",
        path: `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${randomId}/approve`,
        body: { reason: "Step-up enforcement for grant approval" },
      },
      {
        actor: admins.OPERATIONS_ADMIN,
        method: "post",
        path: `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${randomId}/revoke`,
        body: { reason: "Step-up enforcement for grant revocation" },
      },
      {
        actor: admins.SUPPORT_AGENT,
        method: "get",
        path: `/api/v1/admin/farms/${farmerA.farmId}/support-inspect`,
        headers: { "x-support-reason": "Step-up enforcement for inspection" },
      },
      {
        actor: admins.OPERATIONS_ADMIN,
        method: "patch",
        path: `/api/v1/admin/users/${farmerA.userId}/status`,
        body: { status: "SUSPENDED", reason: "Step-up enforcement user status" },
      },
      {
        actor: admins.OPERATIONS_ADMIN,
        method: "post",
        path: `/api/v1/admin/users/deletion-requests/${randomId}/decision`,
        body: { decision: "REJECTED", reviewNote: "Step-up deletion check" },
      },
      {
        actor: admins.FINANCE_ADMIN,
        method: "patch",
        path: `/api/v1/admin/subscriptions/${farmerA.farmId}`,
        body: { plan: "PRO", reason: "Step-up subscription change check" },
      },
      {
        actor: admins.CONTENT_MANAGER,
        method: "post",
        path: "/api/v1/admin/content/species",
        body: {
          code: "AB04_STEP_UP_SPECIES",
          nameBn: "ধাপ যাচাই প্রজাতি",
          nameEn: "Step-up species",
          scientificName: "Stepup testus",
          category: "OTHER",
          advisorySource: "AB-04 test",
        },
      },
      {
        actor: admins.CONTENT_MANAGER,
        method: "post",
        path: "/api/v1/admin/content/announcements",
        body: {
          titleBn: "ধাপ যাচাই ঘোষণা",
          titleEn: "Step-up announcement",
          bodyBn: "নিরাপদ পরীক্ষামূলক ঘোষণা।",
          bodyEn: "Safe step-up test announcement.",
          isPublished: true,
        },
      },
      {
        actor: admins.CONTENT_MANAGER,
        method: "post",
        path: "/api/v1/admin/content/campaigns",
        body: {
          titleBn: "ধাপ যাচাই ক্যাম্পেইন",
          titleEn: "Step-up campaign",
          bodyBn: "নিরাপদ পরীক্ষামূলক ক্যাম্পেইন।",
          bodyEn: "Safe step-up test campaign.",
          targetRole: "ALL",
        },
      },
      {
        actor: admins.CONTENT_MANAGER,
        method: "post",
        path: `/api/v1/admin/content/campaigns/${randomId}/dispatch`,
      },
      {
        actor: admins.OPERATIONS_ADMIN,
        method: "put",
        path: "/api/v1/admin/configuration/flags",
        body: {
          key: "ab04_step_up_flag",
          name: "AB-04 step-up flag",
          enabled: false,
          rolloutPercent: 0,
          reason: "Step-up configuration check",
        },
      },
      {
        actor: admins.OPERATIONS_ADMIN,
        method: "put",
        path: "/api/v1/admin/configuration/settings",
        body: {
          key: "ab04_step_up_setting",
          valueJson: { enabled: false },
          reason: "Step-up setting check",
        },
      },
      {
        actor: admins.SUPER_ADMIN,
        method: "post",
        path: "/api/v1/admin/backup/trigger",
      },
      {
        actor: admins.SUPER_ADMIN,
        method: "post",
        path: "/api/v1/admin/staff",
        body: {
          email: "ab04-stepup-staff@pukurbondhu.test",
          displayName: "AB-04 Stepup Staff",
          password: "Ab04StepUpStaffPass123!",
          roleCode: "SUPPORT_AGENT",
          reason: "Step-up staff creation check",
        },
      },
      {
        actor: admins.SUPER_ADMIN,
        method: "patch",
        path: `/api/v1/admin/staff/${admins.SUPPORT_AGENT.adminAccount.id}/role`,
        body: { roleCode: "SUPPORT_AGENT", reason: "Step-up role check" },
      },
      {
        actor: admins.SUPER_ADMIN,
        method: "patch",
        path: `/api/v1/admin/staff/${admins.SUPPORT_AGENT.adminAccount.id}/status`,
        body: { status: "SUSPENDED", reason: "Step-up status check" },
      },
      {
        actor: admins.SUPER_ADMIN,
        method: "post",
        path: "/api/v1/admin/auth/password/change",
        body: {
          currentPassword: "WrongPassword123!",
          newPassword: "Ab04StepUpPassword123!",
        },
      },
    ];

    try {
      await setStepUpFresh(h, sessions, false);
      for (const check of checks) {
        const response =
          check.method === "get"
            ? await request(h.app)
                .get(check.path)
                .set(bearer(check.actor))
                .set(check.headers ?? {})
            : check.method === "post"
              ? await request(h.app)
                  .post(check.path)
                  .set(bearer(check.actor))
                  .set(check.headers ?? {})
                  .send(check.body ?? {})
              : check.method === "patch"
                ? await request(h.app)
                    .patch(check.path)
                    .set(bearer(check.actor))
                    .set(check.headers ?? {})
                    .send(check.body ?? {})
                : await request(h.app)
                    .put(check.path)
                    .set(bearer(check.actor))
                    .set(check.headers ?? {})
                    .send(check.body ?? {});
        expect(response.status, `${check.method} ${check.path}`).toBe(403);
        expect(response.body.code, `${check.method} ${check.path}`).toBe(
          "STEP_UP_REQUIRED"
        );
      }
    } finally {
      await setStepUpFresh(h, sessions, true);
    }
  });

  it("prevents staff privilege escalation and protects SUPER_ADMIN accounts within the actor ceiling", async () => {
    const opsRole = await h.prisma.adminRole.findUniqueOrThrow({
      where: { code: "OPERATIONS_ADMIN" },
    });
    const extraPermissions = await h.prisma.adminPermission.findMany({
      where: {
        code: {
          in: ["platform.staff.manage", "platform.staff.roles.manage"],
        },
      },
      select: { id: true },
    });
    await h.prisma.adminRolePermission.createMany({
      data: extraPermissions.map((permission) => ({
        roleId: opsRole.id,
        permissionId: permission.id,
      })),
      skipDuplicates: true,
    });

    try {
      const createSuper = await request(h.app)
        .post("/api/v1/admin/staff")
        .set(bearer(admins.OPERATIONS_ADMIN))
        .send({
          email: "ab04-ops-created-super@pukurbondhu.test",
          displayName: "AB-04 Rogue Super",
          password: "Ab04RogueSuperPass123!",
          roleCode: "SUPER_ADMIN",
          reason: "Operations must not create Super Admin",
        });
      expect(createSuper.status).toBe(403);

      const assignSuper = await request(h.app)
        .patch(
          `/api/v1/admin/staff/${admins.SUPPORT_AGENT.adminAccount.id}/role`
        )
        .set(bearer(admins.OPERATIONS_ADMIN))
        .send({
          roleCode: "SUPER_ADMIN",
          reason: "Operations must not assign Super Admin",
        });
      expect(assignSuper.status).toBe(403);

      const beyondCeiling = await request(h.app)
        .patch(
          `/api/v1/admin/staff/${admins.SUPPORT_AGENT.adminAccount.id}/role`
        )
        .set(bearer(admins.OPERATIONS_ADMIN))
        .send({
          roleCode: "CONTENT_MANAGER",
          reason: "Operations must not assign permissions it lacks",
        });
      expect(beyondCeiling.status).toBe(403);
      expect(beyondCeiling.body.code).toBe("ADMIN_ROLE_PRIVILEGE_CEILING");

      const modifySuperStatus = await request(h.app)
        .patch(
          `/api/v1/admin/staff/${admins.SUPER_ADMIN.adminAccount.id}/status`
        )
        .set(bearer(admins.OPERATIONS_ADMIN))
        .send({
          status: "SUSPENDED",
          reason: "Operations must not suspend Super Admin",
        });
      expect(modifySuperStatus.status).toBe(403);

      const modifySuperRole = await request(h.app)
        .patch(
          `/api/v1/admin/staff/${admins.SUPER_ADMIN.adminAccount.id}/role`
        )
        .set(bearer(admins.OPERATIONS_ADMIN))
        .send({
          roleCode: "SUPPORT_AGENT",
          reason: "Operations must not change Super Admin role",
        });
      expect(modifySuperRole.status).toBe(403);

      const selfSuspend = await request(h.app)
        .patch(
          `/api/v1/admin/staff/${admins.SUPER_ADMIN.adminAccount.id}/status`
        )
        .set(bearer(admins.SUPER_ADMIN))
        .send({
          status: "SUSPENDED",
          reason: "Super Admin must not suspend their own account",
        });
      expect(selfSuspend.status).toBe(403);

      const temporary = await createActor(h, "SUPPORT_AGENT", "roletarget");
      await request(h.app)
        .patch(`/api/v1/admin/staff/${temporary.adminAccount.id}/role`)
        .set(bearer(admins.SUPER_ADMIN))
        .send({
          roleCode: "FINANCE_ADMIN",
          reason: "Role updates must revoke existing sessions",
        })
        .expect(200);
      const revokedSession = await request(h.app)
        .get("/api/v1/admin/auth/me")
        .set(bearer(temporary));
      expect(revokedSession.status).toBe(401);
    } finally {
      await h.prisma.adminRolePermission.deleteMany({
        where: {
          roleId: opsRole.id,
          permissionId: { in: extraPermissions.map((item) => item.id) },
        },
      });
    }
  });

  it("protects deleted users, rejects client-supplied authority, and separates mobile and admin tokens", async () => {
    const doomed = await createFarmerFarm(h, "Deletion", "+8801740400003");
    const deletionRequest = await request(h.app)
      .delete("/api/v1/account")
      .set("Authorization", `Bearer ${doomed.accessToken}`)
      .send({ reason: "AB-04 deletion workflow verification" });
    expect(deletionRequest.status).toBe(202);
    const requestId = deletionRequest.body.deletionRequestId as string;

    await request(h.app)
      .post(`/api/v1/admin/users/deletion-requests/${requestId}/decision`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ decision: "EXECUTED", reviewNote: "Execute AB-04 deletion test" })
      .expect(200);

    const archivedMembership = await h.prisma.farmMember.findFirst({
      where: { farmId: doomed.farmId, userId: doomed.userId },
    });
    expect(archivedMembership).toMatchObject({
      phone: `deleted:${doomed.userId}`,
      nameBn: "মুছে ফেলা সদস্য",
      status: "ARCHIVED",
      inviteStatus: "REVOKED",
    });

    const reactivateDeleted = await request(h.app)
      .patch(`/api/v1/admin/users/${doomed.userId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ status: "ACTIVE", reason: "Deleted users must stay immutable" });
    expect(reactivateDeleted.status).toBe(409);

    const duplicateDecision = await request(h.app)
      .post(`/api/v1/admin/users/deletion-requests/${requestId}/decision`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "REJECTED",
        reviewNote: "Terminal request must stay terminal",
      });
    expect(duplicateDecision.status).toBe(409);

    const ticketForDeletedUser = await request(h.app)
      .post("/api/v1/admin/support/tickets")
      .set(bearer(admins.SUPPORT_AGENT))
      .send({
        userId: doomed.userId,
        subject: "Deleted user ticket rejection",
        initialMessage: "This ticket must be rejected for a deleted user.",
      });
    expect(ticketForDeletedUser.status).toBe(404);

    const directDeletedUser = await h.prisma.user.create({
      data: {
        phone: "+8801740400004",
        displayNameBn: "মুছে ফেলা ব্যবহারকারী",
        displayNameEn: "AB-04 Deleted User",
        status: "DELETED",
      },
    });
    const directReactivation = await request(h.app)
      .patch(`/api/v1/admin/users/${directDeletedUser.id}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ status: "ACTIVE", reason: "Direct deleted reactivation check" });
    expect(directReactivation.status).toBe(409);

    const activeFarmer = await createFarmerFarm(h, "Claims", "+8801740400005");
    const forgedHeaders = await request(h.app)
      .get("/api/v1/admin/staff")
      .set(bearer(admins.SUPPORT_AGENT))
      .set("x-admin-role", "SUPER_ADMIN")
      .set("x-admin-permissions", "platform.staff.manage");
    expect(forgedHeaders.status).toBe(403);
    expect(forgedHeaders.body.code).toBe("ADMIN_PERMISSION_DENIED");

    const forgedBody = await request(h.app)
      .patch(`/api/v1/admin/users/${activeFarmer.userId}/status`)
      .set(bearer(admins.SUPPORT_AGENT))
      .send({
        status: "SUSPENDED",
        reason: "Client claims must not grant authority",
        permissions: ["platform.users.suspend"],
        roleCode: "SUPER_ADMIN",
      });
    expect(forgedBody.status).toBe(403);
    expect(forgedBody.body.code).toBe("ADMIN_PERMISSION_DENIED");

    const mobileOnAdmin = await request(h.app)
      .get("/api/v1/admin/dashboard/overview")
      .set("Authorization", `Bearer ${activeFarmer.accessToken}`);
    expect(mobileOnAdmin.status).toBe(401);

    const adminOnMobile = await request(h.app)
      .get("/api/v1/farms")
      .set(bearer(admins.SUPER_ADMIN));
    expect(adminOnMobile.status).toBe(401);

    const logoutActor = await createActor(h, "CONTENT_MANAGER", "logout");
    await request(h.app)
      .post("/api/v1/admin/auth/logout")
      .set(bearer(logoutActor))
      .expect(200);
    const reusedSession = await request(h.app)
      .get("/api/v1/admin/auth/me")
      .set(bearer(logoutActor));
    expect(reusedSession.status).toBe(401);
  });
});
