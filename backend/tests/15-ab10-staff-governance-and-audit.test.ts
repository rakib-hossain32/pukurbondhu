import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AdminRoleCode } from "../generated/prisma/client.js";
import { writeAdminAuditLog } from "../src/common/audit/admin-audit-writer.js";
import { ADMIN_PERMISSIONS } from "../src/database/seed-rbac.js";
import { AdminAuditRepository } from "../src/database/repositories/admin-audit.repository.js";
import { AdminStaffService } from "../src/modules/admin/staff/services/staff.service.js";
import type { AuthenticatedAdminUser } from "../src/types/express.js";
import { createBackendTestHarness, type TestHarness } from "./helpers/test-harness.js";

type AdminActor = Awaited<
  ReturnType<TestHarness["createAndAuthenticateAdmin"]>
>;

function bearer(actor: AdminActor): { Authorization: string } {
  return { Authorization: `Bearer ${actor.accessToken}` };
}

async function setStepUpFresh(
  h: TestHarness,
  sessionIds: readonly string[],
  fresh = true
): Promise<void> {
  await h.prisma.adminSession.updateMany({
    where: { id: { in: [...sessionIds] } },
    data: {
      stepUpVerifiedAt: fresh
        ? new Date()
        : new Date(Date.now() - 11 * 60 * 1000),
    },
  });
}

describe("AB-10 staff governance and audit logging", () => {
  let h: TestHarness;
  let superAdmin: AdminActor;

  beforeAll(async () => {
    h = await createBackendTestHarness();
    superAdmin = await h.createAndAuthenticateAdmin({
      email: "ab10-super@pukurbondhu.test",
      displayName: "AB-10 Super Admin",
      password: "Ab10SuperPassword123!",
      roleCode: "SUPER_ADMIN",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await h.cleanup();
  });

  it("exposes the permission catalog and safe staff detail without credential fields", async () => {
    expect(ADMIN_PERMISSIONS).toHaveLength(51);
    expect(
      ADMIN_PERMISSIONS.some(
        (permission) => permission.code === "platform.staff.security_events.read"
      )
    ).toBe(true);

    const permissionsRes = await request(h.app)
      .get("/api/v1/admin/staff/permissions")
      .set(bearer(superAdmin))
      .expect(200);
    expect(permissionsRes.body.permissions).toHaveLength(51);
    expect(
      permissionsRes.body.permissions.some(
        (permission: { code: string }) =>
          permission.code === "platform.staff.security_events.read"
      )
    ).toBe(true);

    const email = `ab10-detail-${randomUUID().slice(0, 8)}@pukurbondhu.test`;
    const created = await request(h.app)
      .post("/api/v1/admin/staff")
      .set(bearer(superAdmin))
      .send({
        email,
        displayName: "AB-10 Detail Target",
        password: "Ab10DetailPassword123!",
        roleCode: "SUPPORT_AGENT",
        reason: "AB-10 staff detail fixture",
      })
      .expect(201);
    const targetId = created.body.adminAccount.id as string;

    const detail = await request(h.app)
      .get(`/api/v1/admin/staff/${targetId}`)
      .set(bearer(superAdmin))
      .expect(200);
    expect(detail.body.adminAccount).toMatchObject({
      id: targetId,
      email,
      displayName: "AB-10 Detail Target",
      status: "ACTIVE",
      role: {
        code: "SUPPORT_AGENT",
        requiresMfa: true,
      },
      activeSessionCount: 0,
    });
    expect(detail.body.adminAccount.role.permissions).toContain(
      "platform.support.tickets.read"
    );
    expect(detail.body.adminAccount.mfa).toBeNull();
    const serialized = JSON.stringify(detail.body);
    expect(serialized).not.toContain("passwordHash");
    expect(serialized).not.toContain("secretEncrypted");
    expect(serialized).not.toContain("recoveryCodeHashes");

    await request(h.app)
      .get("/api/v1/admin/staff/not-a-uuid")
      .set(bearer(superAdmin))
      .expect(422);
    await request(h.app)
      .get(`/api/v1/admin/staff/${randomUUID()}`)
      .set(bearer(superAdmin))
      .expect(404);
  });

  it("suspends and restores staff with transactional session revocation and correlated audit", async () => {
    await setStepUpFresh(h, [superAdmin.sessionId]);
    const targetPassword = "Ab10TargetPassword123!";
    const target = await h.createAndAuthenticateAdmin({
      email: `ab10-lifecycle-${randomUUID().slice(0, 8)}@pukurbondhu.test`,
      displayName: "AB-10 Lifecycle Target",
      password: targetPassword,
      roleCode: "SUPPORT_AGENT",
    });

    const suspendRequestId = `ab10-suspend-${randomUUID()}`;
    const suspended = await request(h.app)
      .patch(`/api/v1/admin/staff/${target.adminAccount.id}/status`)
      .set(bearer(superAdmin))
      .set("x-request-id", suspendRequestId)
      .send({
        status: "SUSPENDED",
        reason: "AB-10 suspension lifecycle verification",
      })
      .expect(200);
    expect(suspended.body.adminAccount.status).toBe("SUSPENDED");

    const revoked = await request(h.app)
      .get("/api/v1/admin/auth/me")
      .set(bearer(target));
    expect(revoked.status).toBe(401);
    expect(revoked.body.code).toBe("ADMIN_SESSION_REVOKED");

    const suspendAudit = await h.prisma.adminAuditLog.findFirstOrThrow({
      where: {
        action: "ADMIN_STAFF_STATUS_UPDATED",
        targetType: "admin_account",
        targetId: target.adminAccount.id,
        requestId: suspendRequestId,
      },
    });
    expect(suspendAudit.adminId).toBe(superAdmin.adminAccount.id);
    expect(suspendAudit.beforeJson).toEqual({ status: "ACTIVE" });
    expect(suspendAudit.afterJson).toEqual({ status: "SUSPENDED" });

    const restoreRequestId = `ab10-restore-${randomUUID()}`;
    const restored = await request(h.app)
      .patch(`/api/v1/admin/staff/${target.adminAccount.id}/status`)
      .set(bearer(superAdmin))
      .set("x-request-id", restoreRequestId)
      .send({
        status: "ACTIVE",
        reason: "AB-10 restoration lifecycle verification",
      })
      .expect(200);
    expect(restored.body.adminAccount.status).toBe("ACTIVE");

    const restoreAudit = await h.prisma.adminAuditLog.findFirstOrThrow({
      where: {
        action: "ADMIN_STAFF_STATUS_UPDATED",
        targetId: target.adminAccount.id,
        requestId: restoreRequestId,
      },
    });
    expect(restoreAudit.beforeJson).toEqual({ status: "SUSPENDED" });
    expect(restoreAudit.afterJson).toEqual({ status: "ACTIVE" });

    const loginAfterRestore = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({
        email: target.adminAccount.email,
        password: targetPassword,
      })
      .expect(200);
    expect(loginAfterRestore.body.requiresMfa).toBe(true);
  });

  it("blocks self privilege changes and protects the last active SUPER_ADMIN", async () => {
    await setStepUpFresh(h, [superAdmin.sessionId]);

    const selfRole = await request(h.app)
      .patch(`/api/v1/admin/staff/${superAdmin.adminAccount.id}/role`)
      .set(bearer(superAdmin))
      .send({
        roleCode: "OPERATIONS_ADMIN",
        reason: "Self demotion must be rejected",
      });
    expect(selfRole.status).toBe(403);
    expect(selfRole.body.code).toBe("SELF_PRIVILEGE_CHANGE_FORBIDDEN");

    const selfPermissions = await request(h.app)
      .patch("/api/v1/admin/staff/roles/SUPER_ADMIN/permissions")
      .set(bearer(superAdmin))
      .send({
        permissionCodes: ["platform.dashboard.read"],
        reason: "Self role permission change must be rejected",
      });
    expect(selfPermissions.status).toBe(403);
    expect(selfPermissions.body.code).toBe("SELF_PRIVILEGE_CHANGE_FORBIDDEN");

    const fakeSuperActor: AuthenticatedAdminUser = {
      id: randomUUID(),
      email: "ab10-fake-super@pukurbondhu.test",
      displayName: "AB-10 Fake Super",
      roleId: superAdmin.adminAccount.roleId,
      roleCode: AdminRoleCode.SUPER_ADMIN,
      requiresMfa: true,
      mfaVerified: true,
      mfaVerifiedAt: new Date(),
      stepUpVerifiedAt: new Date(),
      sessionId: randomUUID(),
      permissions: new Set(ADMIN_PERMISSIONS.map((permission) => permission.code)),
    };
    const service = new AdminStaffService();
    await expect(
      service.updateStaffStatus(
        superAdmin.adminAccount.id,
        { status: "SUSPENDED", reason: "Last SUPER_ADMIN must not be suspended" },
        fakeSuperActor,
        { requestId: `ab10-last-super-${randomUUID()}`, ip: "127.0.0.1" }
      )
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "LAST_SUPER_ADMIN_PROTECTED",
    });
    await expect(
      service.updateStaffRole(
        superAdmin.adminAccount.id,
        { roleCode: "OPERATIONS_ADMIN", reason: "Last SUPER_ADMIN must not be demoted" },
        fakeSuperActor,
        { requestId: `ab10-last-super-role-${randomUUID()}`, ip: "127.0.0.1" }
      )
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "LAST_SUPER_ADMIN_PROTECTED",
    });
  });

  it("governs role permissions with ceiling checks, session revocation and audit", async () => {
    await setStepUpFresh(h, [superAdmin.sessionId]);
    const opsActor = await h.createAndAuthenticateAdmin({
      email: `ab10-ops-perm-${randomUUID().slice(0, 8)}@pukurbondhu.test`,
      displayName: "AB-10 Ops Permission Target",
      password: "Ab10OpsPermission123!",
      roleCode: "OPERATIONS_ADMIN",
    });
    const opsRole = await h.prisma.adminRole.findUniqueOrThrow({
      where: { code: "OPERATIONS_ADMIN" },
      include: { permissions: { include: { permission: true } } },
    });
    const originalCodes = opsRole.permissions
      .map((rolePermission) => rolePermission.permission.code)
      .sort((left, right) => left.localeCompare(right));
    const nextCodes = originalCodes.filter(
      (code) => code !== "platform.support.tickets.notes"
    );

    try {
      const updateRequestId = `ab10-role-permissions-${randomUUID()}`;
      const updated = await request(h.app)
        .patch("/api/v1/admin/staff/roles/OPERATIONS_ADMIN/permissions")
        .set(bearer(superAdmin))
        .set("x-request-id", updateRequestId)
        .send({
          permissionCodes: nextCodes,
          reason: "AB-10 permission governance verification",
        })
        .expect(200);
      expect(updated.body.role.permissions).not.toContain(
        "platform.support.tickets.notes"
      );

      const revoked = await request(h.app)
        .get("/api/v1/admin/auth/me")
        .set(bearer(opsActor));
      expect(revoked.status).toBe(401);

      const audit = await h.prisma.adminAuditLog.findFirstOrThrow({
        where: {
          action: "ADMIN_ROLE_PERMISSIONS_UPDATED",
          targetType: "admin_role",
          targetId: "OPERATIONS_ADMIN",
          requestId: updateRequestId,
        },
      });
      expect(audit.beforeJson).toEqual({ permissionCodes: originalCodes });
      expect(audit.afterJson).toEqual({ permissionCodes: nextCodes });
    } finally {
      await request(h.app)
        .patch("/api/v1/admin/staff/roles/OPERATIONS_ADMIN/permissions")
        .set(bearer(superAdmin))
        .send({
          permissionCodes: originalCodes,
          reason: "AB-10 restore operations role permissions",
        })
        .expect(200);
    }

    const unknownPermission = await request(h.app)
      .patch("/api/v1/admin/staff/roles/SUPPORT_AGENT/permissions")
      .set(bearer(superAdmin))
      .send({
        permissionCodes: ["platform.does.not.exist"],
        reason: "Unknown permission code must be rejected",
      });
    expect(unknownPermission.status).toBe(422);
    expect(unknownPermission.body.code).toBe("VALIDATION_ERROR");

    const rolesManagePermission = await h.prisma.adminPermission.findUniqueOrThrow({
      where: { code: "platform.staff.roles.manage" },
    });
    const supportRole = await h.prisma.adminRole.findUniqueOrThrow({
      where: { code: "SUPPORT_AGENT" },
      include: { permissions: { include: { permission: true } } },
    });
    const supportCodes = supportRole.permissions
      .map((rolePermission) => rolePermission.permission.code)
      .sort((left, right) => left.localeCompare(right));

    try {
      await h.prisma.adminRolePermission.create({
        data: { roleId: opsRole.id, permissionId: rolesManagePermission.id },
      });
      const opsGovernor = await h.createAndAuthenticateAdmin({
        email: `ab10-ops-governor-${randomUUID().slice(0, 8)}@pukurbondhu.test`,
        displayName: "AB-10 Ops Governor",
        password: "Ab10OpsGovernor123!",
        roleCode: "OPERATIONS_ADMIN",
      });
      await setStepUpFresh(h, [opsGovernor.sessionId]);

      const beyondCeiling = await request(h.app)
        .patch("/api/v1/admin/staff/roles/SUPPORT_AGENT/permissions")
        .set(bearer(opsGovernor))
        .send({
          permissionCodes: [...supportCodes, "platform.billing.read"],
          reason: "Permission governance must respect actor ceiling",
        });
      expect(beyondCeiling.status).toBe(403);
      expect(beyondCeiling.body.code).toBe("ADMIN_ROLE_PRIVILEGE_CEILING");

      const protectedSuperRole = await request(h.app)
        .patch("/api/v1/admin/staff/roles/SUPER_ADMIN/permissions")
        .set(bearer(opsGovernor))
        .send({
          permissionCodes: ["platform.dashboard.read"],
          reason: "SUPER_ADMIN role permissions must remain protected",
        });
      expect(protectedSuperRole.status).toBe(403);
      expect(protectedSuperRole.body.code).toBe("SUPER_ADMIN_ROLE_PROTECTED");
    } finally {
      await h.prisma.adminRolePermission.deleteMany({
        where: {
          roleId: opsRole.id,
          permissionId: rolesManagePermission.id,
        },
      });
    }
  });

  it("exposes security events only to authorized readers and omits details without audit detail permission", async () => {
    const supportActor = await h.createAndAuthenticateAdmin({
      email: `ab10-security-support-${randomUUID().slice(0, 8)}@pukurbondhu.test`,
      displayName: "AB-10 Security Support",
      password: "Ab10SecuritySupport123!",
      roleCode: "SUPPORT_AGENT",
    });
    const deniedRequestId = `ab10-denied-${randomUUID()}`;
    await request(h.app)
      .get("/api/v1/admin/staff")
      .set(bearer(supportActor))
      .set("x-request-id", deniedRequestId)
      .expect(403);

    const deniedEvents = await request(h.app)
      .get(
        `/api/v1/admin/staff/security-events?result=DENIED&requestId=${encodeURIComponent(deniedRequestId)}&pageSize=10`
      )
      .set(bearer(superAdmin))
      .expect(200);
    expect(deniedEvents.body.events).toHaveLength(1);
    expect(deniedEvents.body.events[0]).toMatchObject({
      action: "PERMISSION_ESCALATION_ATTEMPT",
      result: "DENIED",
      requestId: deniedRequestId,
      admin: {
        id: supportActor.adminAccount.id,
        role: { code: "SUPPORT_AGENT" },
      },
    });
    expect(deniedEvents.body.events[0]).toHaveProperty("beforeJson");
    expect(deniedEvents.body.events[0]).toHaveProperty("afterJson");

    await request(h.app)
      .get("/api/v1/admin/staff/security-events")
      .set(bearer(supportActor))
      .expect(403);
    await request(h.app)
      .get("/api/v1/admin/staff/security-events?action=NOT_A_SECURITY_ACTION")
      .set(bearer(superAdmin))
      .expect(422);

    const securityReadPermission = await h.prisma.adminPermission.findUniqueOrThrow({
      where: { code: "platform.staff.security_events.read" },
    });
    const opsRole = await h.prisma.adminRole.findUniqueOrThrow({
      where: { code: "OPERATIONS_ADMIN" },
    });
    try {
      await h.prisma.adminRolePermission.create({
        data: {
          roleId: opsRole.id,
          permissionId: securityReadPermission.id,
        },
      });
      const opsViewer = await h.createAndAuthenticateAdmin({
        email: `ab10-security-ops-${randomUUID().slice(0, 8)}@pukurbondhu.test`,
        displayName: "AB-10 Security Ops Viewer",
        password: "Ab10SecurityOps123!",
        roleCode: "OPERATIONS_ADMIN",
      });
      const opsEvents = await request(h.app)
        .get(
          `/api/v1/admin/staff/security-events?requestId=${encodeURIComponent(deniedRequestId)}`
        )
        .set(bearer(opsViewer))
        .expect(200);
      expect(opsEvents.body.events).toHaveLength(1);
      expect(opsEvents.body.events[0]).not.toHaveProperty("beforeJson");
      expect(opsEvents.body.events[0]).not.toHaveProperty("afterJson");
    } finally {
      await h.prisma.adminRolePermission.deleteMany({
        where: {
          roleId: opsRole.id,
          permissionId: securityReadPermission.id,
        },
      });
    }
  });

  it("redacts audit payloads and reasons at write/read time and supports correlation filters", async () => {
    const requestId = `ab10-audit-${randomUUID()}`;
    const targetId = randomUUID();
    const phone = "+8801712345678";
    const email = "ab10-sensitive@example.com";

    await writeAdminAuditLog({
      adminId: superAdmin.adminAccount.id,
      action: "AB10_REDACTION_TEST",
      targetType: "security_test",
      targetId,
      reason: `Investigated ${phone} ${email} token=raw-token-value`,
      requestId,
      ip: "::ffff:127.0.0.1",
      before: {
        password: "PlainPassword123!",
        nested: {
          token: "raw-token-value",
          phone,
          safe: "visible",
          note: "Bearer raw-jwt-token",
        },
      },
      after: {
        secret: "s3cr3t-value",
        maskedList: [{ mobile: "+8801811111111" }],
      },
    });

    const stored = await h.prisma.adminAuditLog.findFirstOrThrow({
      where: { action: "AB10_REDACTION_TEST", requestId },
    });
    expect(stored.reason).toContain("[REDACTED_PHONE]");
    expect(stored.reason).toContain("[REDACTED_EMAIL]");
    expect(stored.reason).not.toContain(phone);
    expect(stored.reason).not.toContain(email);
    expect(stored.reason).not.toContain("raw-token-value");
    expect(stored.ipHash).toHaveLength(32);
    expect(stored.ipHash).not.toContain("127.0.0.1");

    const query = new URLSearchParams({
      adminId: superAdmin.adminAccount.id,
      targetId,
      requestId,
      reason: "Investigated",
      result: "SUCCESS",
      pageSize: "10",
    });
    const response = await request(h.app)
      .get(`/api/v1/admin/audit-logs?${query.toString()}`)
      .set(bearer(superAdmin))
      .expect(200);
    expect(response.body.logs).toHaveLength(1);
    const log = response.body.logs[0] as Record<string, unknown>;
    expect(log.action).toBe("AB10_REDACTION_TEST");
    expect(log.admin).toMatchObject({
      id: superAdmin.adminAccount.id,
      role: { code: "SUPER_ADMIN" },
    });
    expect(String(log.reason)).toContain("[REDACTED_PHONE]");
    expect(log.beforeJson).toMatchObject({
      password: "[REDACTED]",
      nested: {
        token: "[REDACTED]",
        note: "[REDACTED_TOKEN]",
        safe: "visible",
      },
    });
    expect(String((log.beforeJson as { nested: { phone: string } }).nested.phone)).toContain("***");
    expect(log.afterJson).toMatchObject({ secret: "[REDACTED]" });
    const serialized = JSON.stringify(response.body);
    expect(serialized).not.toContain("PlainPassword123!");
    expect(serialized).not.toContain("raw-token-value");
    expect(serialized).not.toContain("raw-jwt-token");
    expect(serialized).not.toContain(phone);
    expect(serialized).not.toContain("+8801811111111");
    expect(serialized).not.toContain("::ffff:127.0.0.1");

    const from = new Date(stored.createdAt.getTime() - 1000).toISOString();
    const to = new Date(stored.createdAt.getTime() + 1000).toISOString();
    const rangeQuery = new URLSearchParams({ requestId, from, to });
    const ranged = await request(h.app)
      .get(`/api/v1/admin/audit-logs?${rangeQuery.toString()}`)
      .set(bearer(superAdmin))
      .expect(200);
    expect(ranged.body.logs).toHaveLength(1);

    const invalidRange = new URLSearchParams({ from: to, to: from });
    await request(h.app)
      .get(`/api/v1/admin/audit-logs?${invalidRange.toString()}`)
      .set(bearer(superAdmin))
      .expect(422);
    await request(h.app)
      .get("/api/v1/admin/audit-logs?adminId=not-a-uuid")
      .set(bearer(superAdmin))
      .expect(422);

    const legacyRequestId = `ab10-legacy-${randomUUID()}`;
    await h.prisma.adminAuditLog.create({
      data: {
        adminId: superAdmin.adminAccount.id,
        action: "AB10_LEGACY_RAW",
        targetType: "security_test",
        targetId: "legacy-target",
        reason: `Legacy unredacted phone ${phone}`,
        requestId: legacyRequestId,
        ipHash: "legacy-ip-hash",
        beforeJson: { token: "raw-legacy-token" },
        afterJson: { password: "raw-legacy-password" },
      },
    });
    const legacyRes = await request(h.app)
      .get(
        `/api/v1/admin/audit-logs?action=AB10_LEGACY_RAW&requestId=${encodeURIComponent(legacyRequestId)}`
      )
      .set(bearer(superAdmin))
      .expect(200);
    expect(legacyRes.body.logs).toHaveLength(1);
    expect(legacyRes.body.logs[0].reason).toContain("[REDACTED_PHONE]");
    expect(legacyRes.body.logs[0].beforeJson).toEqual({ token: "[REDACTED]" });
    expect(legacyRes.body.logs[0].afterJson).toEqual({ password: "[REDACTED]" });
  });

  it("rolls back staff mutations when audit persistence fails", async () => {
    await setStepUpFresh(h, [superAdmin.sessionId]);
    const target = await h.createAndAuthenticateAdmin({
      email: `ab10-audit-failure-target-${randomUUID().slice(0, 8)}@pukurbondhu.test`,
      displayName: "AB-10 Audit Failure Target",
      password: "Ab10AuditFailureTarget123!",
      roleCode: "SUPPORT_AGENT",
    });
    const failingEmail = `ab10-audit-failure-${randomUUID().slice(0, 8)}@pukurbondhu.test`;

    const auditSpy = vi
      .spyOn(AdminAuditRepository.prototype, "createEntry")
      .mockRejectedValue(new Error("simulated audit storage outage"));
    try {
      const createRes = await request(h.app)
        .post("/api/v1/admin/staff")
        .set(bearer(superAdmin))
        .send({
          email: failingEmail,
          displayName: "AB-10 Audit Failure Create",
          password: "Ab10AuditFailurePassword123!",
          roleCode: "SUPPORT_AGENT",
          reason: "Audit failure must roll back staff creation",
        });
      expect(createRes.status).toBe(500);
      expect(createRes.body.code).toBe("AUDIT_WRITE_FAILED");
      expect(
        await h.prisma.adminAccount.findUnique({ where: { email: failingEmail } })
      ).toBeNull();

      const statusRes = await request(h.app)
        .patch(`/api/v1/admin/staff/${target.adminAccount.id}/status`)
        .set(bearer(superAdmin))
        .send({
          status: "SUSPENDED",
          reason: "Audit failure must roll back staff suspension",
        });
      expect(statusRes.status).toBe(500);
      expect(statusRes.body.code).toBe("AUDIT_WRITE_FAILED");

      const targetAfter = await h.prisma.adminAccount.findUniqueOrThrow({
        where: { id: target.adminAccount.id },
      });
      expect(targetAfter.status).toBe("ACTIVE");
      const activeSessions = await h.prisma.adminSession.count({
        where: {
          adminId: target.adminAccount.id,
          revokedAt: null,
        },
      });
      expect(activeSessions).toBeGreaterThan(0);
    } finally {
      auditSpy.mockRestore();
    }
  });

  it("keeps the audit ledger append-only at the database level", async () => {
    const row = await h.prisma.adminAuditLog.findFirstOrThrow();
    await expect(
      h.pglite.query(
        `UPDATE "admin_audit_logs" SET "reason" = 'tampered' WHERE "id" = $1`,
        [row.id]
      )
    ).rejects.toThrow(/append-only/i);
    await expect(
      h.pglite.query(`DELETE FROM "admin_audit_logs" WHERE "id" = $1`, [row.id])
    ).rejects.toThrow(/append-only/i);
  });
});
