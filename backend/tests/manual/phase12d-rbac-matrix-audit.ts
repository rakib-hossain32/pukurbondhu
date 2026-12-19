import type { TestHarness } from "../helpers/test-harness.js";
import {
  api,
  arrayOf,
  describeResponse,
  objectOf,
  stringOf,
  type AuditRecorder,
  type HttpMethod,
} from "./phase12d-audit-helpers.js";
import {
  ALL_ROLES,
  createFarmerWithFarm,
  createFiveAdmins,
  fixturePassword,
  type AdminActor,
  type MobileFarmer,
  type RoleCode,
} from "./phase12d-audit-fixtures.js";

type RoleStatusMap = Record<RoleCode, number>;

type MatrixCase = {
  id: string;
  description: string;
  method: HttpMethod;
  path: string;
  body?: (role: RoleCode) => unknown;
  headers?: Record<string, string>;
  expected: RoleStatusMap;
  expectedCodeByRole?: Partial<Record<RoleCode, string>>;
  policyRisk?: boolean;
  note?: string;
};

function expectedFor(
  allowed: Partial<RoleStatusMap>,
  deniedStatus = 403
): RoleStatusMap {
  const result = {} as RoleStatusMap;
  for (const role of ALL_ROLES) {
    result[role] = allowed[role] ?? deniedStatus;
  }
  return result;
}

export async function runRbacMatrixAudit(audit: AuditRecorder): Promise<void> {
  process.env.NODE_ENV = "test";
  const { createBackendTestHarness } = await import(
    "../helpers/test-harness.js"
  );
  const { hashPassword } = await import(
    "../../src/common/security/crypto.js"
  );
  const h = await createBackendTestHarness();

  try {
    const admins = await createFiveAdmins(h, "Phase12dRbac");
    const matrixFarmer: MobileFarmer = await createFarmerWithFarm(h, {
      phone: "+8801712000110",
      displayNameEn: "RBAC Matrix Farmer",
      farmNameEn: "RBAC Matrix Farm",
      districtBn: "ঢাকা",
      upazilaBn: "সাভার",
      withPond: true,
    });

    const seededTicket = await api(
      h.app,
      "POST",
      "/api/v1/admin/support/tickets",
      {
        token: admins.SUPPORT_AGENT.accessToken,
        body: {
          userId: matrixFarmer.userId,
          farmId: matrixFarmer.farmId,
          subject: "RBAC matrix fixture ticket",
          initialMessage: "Seeded ticket used by the role permission matrix.",
          priority: "NORMAL",
        },
      }
    );
    const matrixTicketId =
      stringOf(objectOf(objectOf(seededTicket.body).ticket).id) ?? "";

    const disposableRole = await h.prisma.adminRole.findUniqueOrThrow({
      where: { code: "CONTENT_MANAGER" },
    });
    const disposableStaff = await h.prisma.adminAccount.create({
      data: {
        email: "phase12d-matrix-disposable@pukurbondhu.test",
        displayName: "Matrix Disposable Staff",
        passwordHash: hashPassword(fixturePassword("CONTENT_MANAGER", "Phase12dRbac")),
        roleId: disposableRole.id,
      },
    });

    const all200 = expectedFor({
      SUPER_ADMIN: 200,
      OPERATIONS_ADMIN: 200,
      FINANCE_ADMIN: 200,
      SUPPORT_AGENT: 200,
      CONTENT_MANAGER: 200,
    });

    const cases: MatrixCase[] = [
      {
        id: "dashboard-overview",
        description: "GET /dashboard/overview",
        method: "GET",
        path: "/api/v1/admin/dashboard/overview?days=30&tz=Asia/Dhaka",
        expected: all200,
      },
      {
        id: "dashboard-user-analytics",
        description: "GET /dashboard/user-analytics",
        method: "GET",
        path: "/api/v1/admin/dashboard/user-analytics?days=30&tz=Asia/Dhaka",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
          SUPPORT_AGENT: 200,
        }),
      },
      {
        id: "dashboard-farm-analytics",
        description: "GET /dashboard/farm-analytics",
        method: "GET",
        path: "/api/v1/admin/dashboard/farm-analytics?days=30&tz=Asia/Dhaka",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
          FINANCE_ADMIN: 200,
          SUPPORT_AGENT: 200,
        }),
      },
      {
        id: "dashboard-subscription-analytics",
        description: "GET /dashboard/subscription-analytics",
        method: "GET",
        path: "/api/v1/admin/dashboard/subscription-analytics",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          FINANCE_ADMIN: 200,
        }),
      },
      {
        id: "dashboard-system-health",
        description: "GET /dashboard/system-health",
        method: "GET",
        path: "/api/v1/admin/dashboard/system-health",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
        }),
      },
      {
        id: "dashboard-recent-activities",
        description: "GET /dashboard/recent-activities",
        method: "GET",
        path: "/api/v1/admin/dashboard/recent-activities?limit=5",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
          FINANCE_ADMIN: 200,
        }),
      },
      {
        id: "users-list",
        description: "GET /users",
        method: "GET",
        path: "/api/v1/admin/users",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
          SUPPORT_AGENT: 200,
        }),
      },
      {
        id: "users-status-update",
        description: "PATCH /users/:id/status",
        method: "PATCH",
        path: `/api/v1/admin/users/${matrixFarmer.userId}/status`,
        body: () => ({ status: "ACTIVE", reason: "RBAC matrix status check" }),
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
        }),
      },
      {
        id: "users-deletion-requests",
        description: "GET /users/deletion-requests",
        method: "GET",
        path: "/api/v1/admin/users/deletion-requests",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
        }),
      },
      {
        id: "farms-list",
        description: "GET /farms",
        method: "GET",
        path: "/api/v1/admin/farms",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
          FINANCE_ADMIN: 200,
          SUPPORT_AGENT: 200,
        }),
      },
      {
        id: "farms-support-inspect",
        description: "GET /farms/:farmId/support-inspect (before grants)",
        method: "GET",
        path: `/api/v1/admin/farms/${matrixFarmer.farmId}/support-inspect`,
        headers: { "x-support-reason": "RBAC matrix inspection check" },
        expected: expectedFor({}),
        expectedCodeByRole: {
          SUPER_ADMIN: "SUPPORT_GRANT_REQUIRED",
          OPERATIONS_ADMIN: "SUPPORT_GRANT_REQUIRED",
          FINANCE_ADMIN: "ADMIN_PERMISSION_DENIED",
          SUPPORT_AGENT: "SUPPORT_GRANT_REQUIRED",
          CONTENT_MANAGER: "ADMIN_PERMISSION_DENIED",
        },
        note: "Every role is denied before an approved grant exists; FINANCE/CONTENT fail at the permission guard while SUPER/OPS/SUPPORT fail at the grant gate.",
      },
      {
        id: "farms-support-grant",
        description: "POST /farms/:farmId/support-access-grants",
        method: "POST",
        path: `/api/v1/admin/farms/${matrixFarmer.farmId}/support-access-grants`,
        body: () => ({
          targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
          ticketId: matrixTicketId,
          durationMinutes: 15,
          reason: "RBAC matrix support grant check",
        }),
        expected: expectedFor({
          SUPER_ADMIN: 201,
          OPERATIONS_ADMIN: 201,
        }),
      },
      {
        id: "subscriptions-list",
        description: "GET /subscriptions",
        method: "GET",
        path: "/api/v1/admin/subscriptions",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
          FINANCE_ADMIN: 200,
        }),
      },
      {
        id: "subscriptions-update",
        description: "PATCH /subscriptions/:farmId",
        method: "PATCH",
        path: `/api/v1/admin/subscriptions/${matrixFarmer.farmId}`,
        body: () => ({
          plan: "PRO",
          status: "ACTIVE",
          monthlyPriceBdt: 299,
          reason: "RBAC matrix subscription permission check",
        }),
        expected: expectedFor({
          SUPER_ADMIN: 200,
          FINANCE_ADMIN: 200,
        }),
      },
      {
        id: "content-species-list",
        description: "GET /content/species",
        method: "GET",
        path: "/api/v1/admin/content/species",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          CONTENT_MANAGER: 200,
        }),
      },
      {
        id: "content-species-upsert",
        description: "POST /content/species",
        method: "POST",
        path: "/api/v1/admin/content/species",
        body: (role) => ({
          code: `RBAC_${role}`.slice(0, 40),
          nameBn: "ম্যাট্রিক্স প্রজাতি",
          nameEn: `Matrix species ${role}`,
          scientificName: "Audit test species",
          category: "OTHER",
          advisorySource: "RBAC audit suite",
          isPublished: true,
        }),
        expected: expectedFor({
          SUPER_ADMIN: 201,
          CONTENT_MANAGER: 201,
        }),
      },
      {
        id: "content-announcement-create",
        description: "POST /content/announcements",
        method: "POST",
        path: "/api/v1/admin/content/announcements",
        body: (role) => ({
          titleBn: `আরবিএসি বিজ্ঞপ্তি ${role}`,
          titleEn: `RBAC announcement ${role}`,
          bodyBn: "নিরাপদ আরবিএসি পরীক্ষামূলক ঘোষণা।",
          bodyEn: "Safe RBAC audit announcement.",
          category: "ADVISORY",
          isPublished: true,
        }),
        expected: expectedFor({
          SUPER_ADMIN: 201,
          CONTENT_MANAGER: 201,
        }),
      },
      {
        id: "content-campaign-create",
        description: "POST /content/campaigns",
        method: "POST",
        path: "/api/v1/admin/content/campaigns",
        body: (role) => ({
          titleBn: `আরবিএসি ক্যাম্পেইন ${role}`,
          titleEn: `RBAC campaign ${role}`,
          bodyBn: "নিরাপদ আরবিএসি পরীক্ষামূলক ক্যাম্পেইন।",
          bodyEn: "Safe RBAC audit campaign.",
          targetRole: "ALL",
        }),
        expected: expectedFor({
          SUPER_ADMIN: 201,
          CONTENT_MANAGER: 201,
        }),
      },
      {
        id: "support-tickets-list",
        description: "GET /support/tickets",
        method: "GET",
        path: "/api/v1/admin/support/tickets",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
          SUPPORT_AGENT: 200,
        }),
      },
      {
        id: "support-ticket-create",
        description: "POST /support/tickets",
        method: "POST",
        path: "/api/v1/admin/support/tickets",
        body: (role) => ({
          userId: matrixFarmer.userId,
          farmId: matrixFarmer.farmId,
          subject: `RBAC matrix ticket ${role}`,
          initialMessage: `Ticket created during RBAC audit as ${role}.`,
          priority: "NORMAL",
        }),
        expected: expectedFor({
          SUPER_ADMIN: 201,
          OPERATIONS_ADMIN: 201,
          SUPPORT_AGENT: 201,
        }),
      },
      {
        id: "support-ticket-update",
        description: "PATCH /support/tickets/:ticketId",
        method: "PATCH",
        path: `/api/v1/admin/support/tickets/${matrixTicketId}`,
        body: () => ({
          priority: "NORMAL",
          reason: "RBAC matrix support ticket update check",
        }),
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
          SUPPORT_AGENT: 200,
        }),
      },
      {
        id: "support-ticket-reply",
        description: "POST /support/tickets/:ticketId/messages",
        method: "POST",
        path: `/api/v1/admin/support/tickets/${matrixTicketId}/messages`,
        body: (role) => ({
          body: `RBAC matrix reply by ${role}`,
          isInternalNote: true,
        }),
        expected: expectedFor({
          SUPER_ADMIN: 201,
          OPERATIONS_ADMIN: 201,
          SUPPORT_AGENT: 201,
        }),
      },
      {
        id: "monitoring-overview",
        description: "GET /monitoring/overview",
        method: "GET",
        path: "/api/v1/admin/monitoring/overview",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
        }),
      },
      {
        id: "config-flags-list",
        description: "GET /configuration/flags",
        method: "GET",
        path: "/api/v1/admin/configuration/flags",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
        }),
      },
      {
        id: "config-flag-upsert",
        description: "PUT /configuration/flags",
        method: "PUT",
        path: "/api/v1/admin/configuration/flags",
        body: () => ({
          key: "rbac_matrix_flag",
          name: "RBAC matrix flag",
          enabled: true,
          rolloutPercent: 10,
          reason: "RBAC matrix feature flag check",
        }),
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
        }),
      },
      {
        id: "staff-list",
        description: "GET /staff",
        method: "GET",
        path: "/api/v1/admin/staff",
        expected: expectedFor({ SUPER_ADMIN: 200 }),
      },
      {
        id: "staff-roles-list",
        description: "GET /staff/roles",
        method: "GET",
        path: "/api/v1/admin/staff/roles",
        expected: expectedFor({ SUPER_ADMIN: 200 }),
      },
      {
        id: "staff-create",
        description: "POST /staff",
        method: "POST",
        path: "/api/v1/admin/staff",
        body: () => ({
          email: "phase12d-matrix-created@pukurbondhu.test",
          displayName: "Matrix Created Staff",
          password: "MatrixCreatedPass123!",
          roleCode: "SUPPORT_AGENT",
          reason: "RBAC matrix staff creation check",
        }),
        expected: expectedFor({ SUPER_ADMIN: 201 }),
      },
      {
        id: "staff-role-update",
        description: "PATCH /staff/:adminId/role",
        method: "PATCH",
        path: `/api/v1/admin/staff/${disposableStaff.id}/role`,
        body: () => ({
          roleCode: "SUPPORT_AGENT",
          reason: "RBAC matrix staff role check",
        }),
        expected: expectedFor({ SUPER_ADMIN: 200 }),
      },
      {
        id: "staff-status-update",
        description: "PATCH /staff/:adminId/status",
        method: "PATCH",
        path: `/api/v1/admin/staff/${disposableStaff.id}/status`,
        body: () => ({
          status: "SUSPENDED",
          reason: "RBAC matrix staff suspension check",
        }),
        expected: expectedFor({ SUPER_ADMIN: 200 }),
      },
      {
        id: "audit-logs-list",
        description: "GET /audit-logs",
        method: "GET",
        path: "/api/v1/admin/audit-logs?pageSize=10",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
          FINANCE_ADMIN: 200,
        }),
      },
      {
        id: "backup-status",
        description: "GET /backup/status",
        method: "GET",
        path: "/api/v1/admin/backup/status",
        expected: expectedFor({
          SUPER_ADMIN: 200,
          OPERATIONS_ADMIN: 200,
          FINANCE_ADMIN: 200,
        }),
      },
      {
        id: "backup-trigger",
        description: "POST /backup/trigger",
        method: "POST",
        path: "/api/v1/admin/backup/trigger",
        expected: expectedFor({ SUPER_ADMIN: 200 }),
      },
    ];

    const denialAuditRows = await runCases(h, admins, cases, audit);
    await runPolicySecurityChecks(h, admins, audit, denialAuditRows);
  } finally {
    await h.cleanup();
  }
}

async function runCases(
  h: TestHarness,
  admins: Record<RoleCode, AdminActor>,
  cases: MatrixCase[],
  audit: AuditRecorder
): Promise<number> {
  for (const matrixCase of cases) {
    for (const role of ALL_ROLES) {
      await h.prisma.adminSession.update({
        where: { id: admins[role].sessionId },
        data: { stepUpVerifiedAt: new Date() },
      });
      const response = await api(h.app, matrixCase.method, matrixCase.path, {
        token: admins[role].accessToken,
        body: matrixCase.body ? matrixCase.body(role) : undefined,
        headers: matrixCase.headers,
      });
      const expectedStatus = matrixCase.expected[role];
      const expectedCode = matrixCase.expectedCodeByRole?.[role] ?? null;
      const actualCode = stringOf(objectOf(response.body).code);
      const pass =
        response.status === expectedStatus &&
        (expectedCode === null || actualCode === expectedCode);
      audit.check({
        id: `RBAC-${matrixCase.id}-${role}`,
        section: "2. Role-based permissions",
        name: `${matrixCase.description} as ${role}`,
        expected: expectedCode
          ? `HTTP ${expectedStatus} ${expectedCode}`
          : `HTTP ${expectedStatus}`,
        actual: describeResponse(response),
        pass,
        severity: pass ? undefined : "High",
        evidence: {
          role,
          endpoint: `${matrixCase.method} ${matrixCase.path}`,
          expectedStatus,
          actualStatus: response.status,
          expectedCode,
          errorCode: actualCode,
          policyRisk: matrixCase.policyRisk ?? false,
          note: matrixCase.note ?? null,
        },
      });
    }
  }

  const expectedPermissionDenials = cases.reduce((count, matrixCase) => {
    return (
      count +
      ALL_ROLES.filter((role) => {
        if (matrixCase.expected[role] !== 403) return false;
        const expectedCode = matrixCase.expectedCodeByRole?.[role];
        if (expectedCode !== undefined && expectedCode !== "ADMIN_PERMISSION_DENIED") {
          return false;
        }
        return true;
      }).length
    );
  }, 0);
  const auditDeniedCount = await h.prisma.adminAuditLog.count({
    where: {
      action: "PERMISSION_ESCALATION_ATTEMPT",
      result: "DENIED",
    },
  });
  audit.check({
    id: "RBAC-AUDIT-01",
    section: "2. Role-based permissions",
    name: "Every permission-guard denial writes a PERMISSION_ESCALATION_ATTEMPT audit row",
    expected: `>= ${expectedPermissionDenials} DENIED audit rows for forbidden role/endpoint attempts`,
    actual: `${auditDeniedCount} DENIED rows recorded`,
    pass: auditDeniedCount >= expectedPermissionDenials,
    evidence: { expectedPermissionDenials, auditDeniedCount },
  });
  return auditDeniedCount;
}

async function runPolicySecurityChecks(
  h: TestHarness,
  admins: Record<RoleCode, AdminActor>,
  audit: AuditRecorder,
  _denialAuditRows: number
): Promise<void> {
  const section = "2. Role-based permissions";
  const contentFinance = await api(
    h.app,
    "GET",
    "/api/v1/admin/dashboard/subscription-analytics",
    { token: admins.CONTENT_MANAGER.accessToken }
  );
  const supportFinance = await api(
    h.app,
    "GET",
    "/api/v1/admin/dashboard/subscription-analytics",
    { token: admins.SUPPORT_AGENT.accessToken }
  );
  const contentFinanceBody = objectOf(contentFinance.body);
  audit.check({
    id: "RBAC-POLICY-01",
    section,
    name: "CONTENT_MANAGER cannot obtain financial subscription analytics",
    expected: "HTTP 403; content role must not receive MRR, plan or status mix",
    actual: `${describeResponse(contentFinance)} activeMrrBdt=${String(contentFinanceBody.activeMrrBdt)} currency=${String(contentFinanceBody.currency)} byPlan=${JSON.stringify(contentFinanceBody.byPlan ?? null)}`,
    pass: contentFinance.status === 403,
    severity: "High",
    evidence: {
      status: contentFinance.status,
      activeMrrBdt: contentFinanceBody.activeMrrBdt ?? null,
      currency: contentFinanceBody.currency ?? null,
      byPlan: contentFinanceBody.byPlan ?? null,
      byStatus: contentFinanceBody.byStatus ?? null,
    },
  });

  const supportFinanceBody = objectOf(supportFinance.body);
  audit.check({
    id: "RBAC-POLICY-02",
    section,
    name: "SUPPORT_AGENT cannot obtain financial subscription analytics",
    expected: "HTTP 403; support role must not receive MRR, plan or status mix",
    actual: `${describeResponse(supportFinance)} activeMrrBdt=${String(supportFinanceBody.activeMrrBdt)} currency=${String(supportFinanceBody.currency)} byPlan=${JSON.stringify(supportFinanceBody.byPlan ?? null)}`,
    pass: supportFinance.status === 403,
    severity: "High",
    evidence: {
      status: supportFinance.status,
      activeMrrBdt: supportFinanceBody.activeMrrBdt ?? null,
      currency: supportFinanceBody.currency ?? null,
      byPlan: supportFinanceBody.byPlan ?? null,
      byStatus: supportFinanceBody.byStatus ?? null,
    },
  });

  const contentHealth = await api(
    h.app,
    "GET",
    "/api/v1/admin/dashboard/system-health",
    { token: admins.CONTENT_MANAGER.accessToken }
  );
  const contentHealthBody = objectOf(contentHealth.body);
  audit.check({
    id: "RBAC-POLICY-03",
    section,
    name: "CONTENT_MANAGER cannot obtain system health without monitoring permission",
    expected: "HTTP 403; content role lacks platform.monitoring.read",
    actual: `${describeResponse(contentHealth)} database=${String(objectOf(contentHealthBody.database).status)} backups=${String(objectOf(contentHealthBody.backups).status)}`,
    pass: contentHealth.status === 403,
    severity: "Medium",
    evidence: {
      status: contentHealth.status,
      database: objectOf(contentHealthBody.database) ?? null,
      sync: objectOf(contentHealthBody.sync) ?? null,
      backups: objectOf(contentHealthBody.backups) ?? null,
    },
  });

  const contentActivities = await api(
    h.app,
    "GET",
    "/api/v1/admin/dashboard/recent-activities?limit=50",
    { token: admins.CONTENT_MANAGER.accessToken }
  );
  const activities = arrayOf(objectOf(contentActivities.body).activities).map(
    objectOf
  );
  const activityActions = new Set(
    activities.map((item) => stringOf(item.action) ?? "")
  );
  const includesBeforeAfter = activities.some(
    (item) => "beforeJson" in item || "afterJson" in item
  );
  const staffCreatedRow = activities.find(
    (item) => item.action === "ADMIN_STAFF_CREATED"
  );
  audit.check({
    id: "RBAC-POLICY-04",
    section,
    name: "Dashboard recent activities does not bypass platform.audit.read for CONTENT_MANAGER",
    expected: "HTTP 403; audit feed requires platform.audit.read and must not expose admin-account details",
    actual: `${describeResponse(contentActivities)} activities=${activities.length} includesBeforeAfter=${includesBeforeAfter} staffCreatedVisible=${Boolean(staffCreatedRow)}`,
    pass: contentActivities.status === 403,
    severity: "High",
    evidence: {
      status: contentActivities.status,
      activityCount: activities.length,
      sampleActions: Array.from(activityActions).slice(0, 12),
      includesBeforeAfter,
      staffCreatedVisible: Boolean(staffCreatedRow),
    },
  });

  const staffRoles = await api(h.app, "GET", "/api/v1/admin/staff/roles", {
    token: admins.SUPER_ADMIN.accessToken,
  });
  const roleRows = arrayOf(objectOf(staffRoles.body).roles).map(objectOf);
  const mfaByRole: Record<string, unknown> = {};
  for (const role of roleRows) {
    mfaByRole[stringOf(role.code) ?? "unknown"] = role.requiresMfa ?? null;
  }
  const allRolesRequireMfa =
    roleRows.length === 5 &&
    roleRows.every((role) => role.requiresMfa === true);
  audit.check({
    id: "RBAC-POLICY-05",
    section,
    name: "MFA is mandatory for every administrative role",
    expected: "All five administrative roles have requiresMfa=true",
    actual: `${describeResponse(staffRoles)} roles=${roleRows.length} mfa=${JSON.stringify(mfaByRole)}`,
    pass: staffRoles.status === 200 && allRolesRequireMfa,
    severity: "Medium",
    evidence: { mfaByRole },
  });

  const [contentOverview, supportOverview, financeOverview] = await Promise.all([
    api(
      h.app,
      "GET",
      "/api/v1/admin/dashboard/overview?days=30&tz=Asia/Dhaka",
      { token: admins.CONTENT_MANAGER.accessToken }
    ),
    api(
      h.app,
      "GET",
      "/api/v1/admin/dashboard/overview?days=30&tz=Asia/Dhaka",
      { token: admins.SUPPORT_AGENT.accessToken }
    ),
    api(
      h.app,
      "GET",
      "/api/v1/admin/dashboard/overview?days=30&tz=Asia/Dhaka",
      { token: admins.FINANCE_ADMIN.accessToken }
    ),
  ]);
  const contentMetrics = objectOf(objectOf(contentOverview.body).metrics);
  const supportMetrics = objectOf(objectOf(supportOverview.body).metrics);
  const financeMetrics = objectOf(objectOf(financeOverview.body).metrics);
  const contentMetricsFiltered =
    contentOverview.status === 200 && Object.keys(contentMetrics).length === 0;
  const supportMetricsFiltered =
    supportOverview.status === 200 &&
    "registeredUsers" in supportMetrics &&
    "activeFarms" in supportMetrics &&
    !("activeSubscriptions" in supportMetrics) &&
    !("trialSubscriptions" in supportMetrics) &&
    !("apiSampleCount" in supportMetrics);
  const financeMetricsFiltered =
    financeOverview.status === 200 &&
    "activeFarms" in financeMetrics &&
    "activeSubscriptions" in financeMetrics &&
    !("registeredUsers" in financeMetrics) &&
    !("dailyActiveUsers" in financeMetrics) &&
    !("apiSampleCount" in financeMetrics);
  audit.check({
    id: "RBAC-POLICY-06",
    section,
    name: "Dashboard overview metrics are filtered by role permissions",
    expected:
      "CONTENT receives no metrics; SUPPORT receives users+farms without subscription/monitoring fields; FINANCE receives farms+subscriptions without user/monitoring fields",
    actual: `contentStatus=${contentOverview.status} contentKeys=${JSON.stringify(Object.keys(contentMetrics))} supportKeys=${JSON.stringify(Object.keys(supportMetrics))} financeKeys=${JSON.stringify(Object.keys(financeMetrics))}`,
    pass: contentMetricsFiltered && supportMetricsFiltered && financeMetricsFiltered,
    severity: "High",
    evidence: {
      contentMetrics: Object.keys(contentMetrics),
      supportMetrics: Object.keys(supportMetrics),
      financeMetrics: Object.keys(financeMetrics),
    },
  });
}
