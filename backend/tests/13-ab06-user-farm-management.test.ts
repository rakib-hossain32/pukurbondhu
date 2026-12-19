import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AdminRoleCode } from "../generated/prisma/client.js";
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

function bearer(actor: AdminActor): { Authorization: string } {
  return { Authorization: `Bearer ${actor.accessToken}` };
}

async function createActor(
  h: TestHarness,
  roleCode: AdminRoleCode,
  suffix: string
): Promise<AdminActor> {
  return h.createAndAuthenticateAdmin({
    email: `ab06-${suffix}-${roleCode.toLowerCase()}@pukurbondhu.test`,
    displayName: `AB-06 ${roleCode} ${suffix}`,
    password: `Ab06${suffix}${roleCode}Pass123!`,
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

async function createFarmer(
  h: TestHarness,
  suffix: string,
  phone: string
): Promise<FarmerFixture> {
  const mobile = await h.loginMobileUser({
    phone,
    displayNameBn: `AB-06 Farmer ${suffix}`,
    displayNameEn: `AB-06 Farmer ${suffix}`,
  });
  const farmRes = await request(h.app)
    .post("/api/v1/farms")
    .set("Authorization", `Bearer ${mobile.accessToken}`)
    .send({
      nameBn: `AB-06 Farm ${suffix}`,
      nameEn: `AB-06 Farm ${suffix}`,
      districtBn: "Dhaka",
      upazilaBn: "Savar",
      addressBn: `${suffix} test address`,
    });
  if (farmRes.status !== 201) {
    throw new Error(`Failed to create AB-06 farm: ${farmRes.status}`);
  }
  return {
    userId: mobile.user.id,
    accessToken: mobile.accessToken,
    farmId: farmRes.body.farm.id as string,
    phone,
  };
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

describe("AB-06 Production-grade user and farm management APIs", () => {
  let h: TestHarness;
  let admins: RoleMap;
  let baseFarmer: FarmerFixture;
  let otherFarmer: FarmerFixture;
  let memberMobileId: string;
  const memberPhone = "+8801750600003";

  beforeAll(async () => {
    h = await createBackendTestHarness();
    admins = await createRoleMap(h);
    baseFarmer = await createFarmer(h, "Base", "+8801750600001");
    otherFarmer = await createFarmer(h, "Other", "+8801750600002");

    const memberMobile = await h.loginMobileUser({
      phone: memberPhone,
      displayNameBn: "AB-06 Farm Member",
      displayNameEn: "AB-06 Farm Member",
      deviceId: "ab06-member-device",
    });
    memberMobileId = memberMobile.user.id;
    await h.prisma.farmMember.create({
      data: {
        farmId: baseFarmer.farmId,
        userId: memberMobileId,
        nameBn: "AB-06 Farm Member",
        phone: memberPhone,
        role: "MANAGER",
        inviteStatus: "ACCEPTED",
        status: "ACTIVE",
      },
    });
  });

  afterAll(async () => {
    await h.cleanup();
  });

  it("enforces a deny-by-default allow and deny matrix on the new user and farm endpoints", async () => {
    const cases: Array<{
      path: string;
      allowed: AdminRoleCode[];
    }> = [
      {
        path: `/api/v1/admin/users/${baseFarmer.userId}`,
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN", "SUPPORT_AGENT"],
      },
      {
        path: `/api/v1/admin/users/${baseFarmer.userId}/sessions`,
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN"],
      },
      {
        path: `/api/v1/admin/users/${baseFarmer.userId}/activity`,
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN"],
      },
      {
        path: `/api/v1/admin/farms/${baseFarmer.farmId}`,
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN", "FINANCE_ADMIN"],
      },
      {
        path: `/api/v1/admin/farms/${baseFarmer.farmId}/members`,
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN"],
      },
      {
        path: `/api/v1/admin/farms/${baseFarmer.farmId}/activity`,
        allowed: ["SUPER_ADMIN", "OPERATIONS_ADMIN"],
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
  });

  it("filters user and farm detail fields and never returns raw phone numbers", async () => {
    const opsUserDetail = await request(h.app)
      .get(`/api/v1/admin/users/${baseFarmer.userId}`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(200);
    const opsUser = opsUserDetail.body.user as Record<string, unknown>;
    expect(opsUser.maskedPhone).toContain("*");
    expect(opsUser).not.toHaveProperty("phone");
    expect(opsUser).toHaveProperty("suspendedReason");
    expect(opsUser).toHaveProperty("latestDeletionRequest");
    expect(opsUser.farms).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: baseFarmer.farmId,
          relationship: "OWNER",
          role: "OWNER",
        }),
      ])
    );
    expect(JSON.stringify(opsUserDetail.body)).not.toContain(baseFarmer.phone);

    const supportUserDetail = await request(h.app)
      .get(`/api/v1/admin/users/${baseFarmer.userId}`)
      .set(bearer(admins.SUPPORT_AGENT))
      .expect(200);
    const supportUser = supportUserDetail.body.user as Record<string, unknown>;
    expect(supportUser).not.toHaveProperty("suspendedReason");
    expect(supportUser).not.toHaveProperty("latestDeletionRequest");
    expect(supportUser.farms).toBeDefined();
    expect(JSON.stringify(supportUserDetail.body)).not.toContain(baseFarmer.phone);

    const opsFarmDetail = await request(h.app)
      .get(`/api/v1/admin/farms/${baseFarmer.farmId}`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(200);
    const opsFarm = opsFarmDetail.body.farm as Record<string, unknown>;
    expect(opsFarm).not.toHaveProperty("coordinates");
    expect(opsFarm.owner).toMatchObject({ status: "ACTIVE" });
    expect((opsFarm.owner as { maskedPhone: string }).maskedPhone).toContain("*");
    expect(opsFarm.subscription).toEqual({ plan: "TRIAL", status: "TRIALING" });
    expect(opsFarm.counts).toEqual({ ponds: 0, cultureCycles: 0, members: 2 });
    expect(JSON.stringify(opsFarmDetail.body)).not.toContain(baseFarmer.phone);
    expect(JSON.stringify(opsFarmDetail.body)).not.toContain(memberPhone);

    const financeFarmDetail = await request(h.app)
      .get(`/api/v1/admin/farms/${baseFarmer.farmId}`)
      .set(bearer(admins.FINANCE_ADMIN))
      .expect(200);
    const financeFarm = financeFarmDetail.body.farm as Record<string, unknown>;
    expect(financeFarm).not.toHaveProperty("owner");
    expect(financeFarm).not.toHaveProperty("addressBn");
    expect(financeFarm).not.toHaveProperty("ownerUserId", undefined);
    expect(financeFarm.ownerUserId).toBe(baseFarmer.userId);
    expect(financeFarm.subscription).toEqual({ plan: "TRIAL", status: "TRIALING" });

    const members = await request(h.app)
      .get(`/api/v1/admin/farms/${baseFarmer.farmId}/members`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(200);
    expect(members.body.owner.maskedPhone).toContain("*");
    expect(members.body.members).toHaveLength(2);
    const ownerMembership = (
      members.body.members as Array<Record<string, unknown>>
    ).find((item) => item.role === "OWNER");
    const managerMembership = (
      members.body.members as Array<Record<string, unknown>>
    ).find((item) => item.role === "MANAGER");
    expect(ownerMembership?.isOwner).toBe(true);
    expect(managerMembership?.isOwner).toBe(false);
    expect(managerMembership?.maskedPhone).toContain("*");
    expect(JSON.stringify(members.body)).not.toContain(baseFarmer.phone);
    expect(JSON.stringify(members.body)).not.toContain(memberPhone);
  });

  it("records append-only user verification with step-up, audit and deleted user guards", async () => {
    const verifyFarmer = await createFarmer(
      h,
      "Verify",
      "+8801750600011"
    );
    const opsAccountBefore = await h.prisma.adminAccount.findUniqueOrThrow({
      where: { id: admins.OPERATIONS_ADMIN.adminAccount.id },
      select: { roleId: true },
    });

    await setStepUpFresh(h, [admins.OPERATIONS_ADMIN.sessionId], false);
    const staleStepUp = await request(h.app)
      .post(`/api/v1/admin/users/${verifyFarmer.userId}/verification`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "VERIFIED",
        evidenceReference: "AB06-KYC-001",
        reason: "NID and farm ownership evidence checked",
      });
    expect(staleStepUp.status).toBe(403);
    expect(staleStepUp.body.code).toBe("STEP_UP_REQUIRED");
    await setStepUpFresh(h, [admins.OPERATIONS_ADMIN.sessionId], true);

    const supportAttempt = await request(h.app)
      .post(`/api/v1/admin/users/${verifyFarmer.userId}/verification`)
      .set(bearer(admins.SUPPORT_AGENT))
      .send({
        decision: "VERIFIED",
        evidenceReference: "AB06-KYC-002",
        reason: "Support must not record verification",
      });
    expect(supportAttempt.status).toBe(403);

    const verified = await request(h.app)
      .post(`/api/v1/admin/users/${verifyFarmer.userId}/verification`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "VERIFIED",
        evidenceReference: "AB06-KYC-003",
        reason: "Manual credential review completed",
        roleCode: "SUPER_ADMIN",
        permissions: ["platform.staff.manage"],
      })
      .expect(201);
    expect(verified.body.verification).toMatchObject({
      targetType: "USER",
      targetId: verifyFarmer.userId,
      decision: "VERIFIED",
      verifiedBy: {
        id: admins.OPERATIONS_ADMIN.adminAccount.id,
        roleCode: "OPERATIONS_ADMIN",
      },
    });

    const opsAccountAfter = await h.prisma.adminAccount.findUniqueOrThrow({
      where: { id: admins.OPERATIONS_ADMIN.adminAccount.id },
      select: { roleId: true },
    });
    expect(opsAccountAfter.roleId).toBe(opsAccountBefore.roleId);

    const verificationRecord =
      await h.prisma.platformVerificationRecord.findUniqueOrThrow({
        where: { id: verified.body.verification.id as string },
      });
    expect(verificationRecord.targetType).toBe("USER");
    expect(verificationRecord.decision).toBe("VERIFIED");

    const verificationAudit = await h.prisma.adminAuditLog.findFirst({
      where: {
        action: "USER_VERIFICATION_RECORDED",
        targetType: "user",
        targetId: verifyFarmer.userId,
      },
    });
    expect(verificationAudit).not.toBeNull();

    const detail = await request(h.app)
      .get(`/api/v1/admin/users/${verifyFarmer.userId}`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(200);
    expect(detail.body.user.verification.decision).toBe("VERIFIED");

    await expect(
      h.pglite.query(
        `UPDATE "platform_verification_records" SET "decision" = 'REJECTED' WHERE "id" = $1`,
        [verificationRecord.id]
      )
    ).rejects.toThrow(/append-only/i);
    await expect(
      h.pglite.query(
        `DELETE FROM "platform_verification_records" WHERE "id" = $1`,
        [verificationRecord.id]
      )
    ).rejects.toThrow(/append-only/i);

    const invalid = await request(h.app)
      .post(`/api/v1/admin/users/${verifyFarmer.userId}/verification`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ decision: "VERIFIED", evidenceReference: "x", reason: "no" });
    expect(invalid.status).toBe(422);
    expect(invalid.body.code).toBe("VALIDATION_ERROR");

    await request(h.app)
      .post(`/api/v1/admin/users/${randomUUID()}/verification`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "VERIFIED",
        evidenceReference: "AB06-KYC-004",
        reason: "Missing user must return not found",
      })
      .expect(404);

    const badId = await request(h.app)
      .get("/api/v1/admin/users/not-a-uuid")
      .set(bearer(admins.OPERATIONS_ADMIN));
    expect(badId.status).toBe(422);
  });

  it("lists and revokes user sessions with ownership checks, step-up and repeat protection", async () => {
    const sessionFarmer = await createFarmer(
      h,
      "Sessions",
      "+8801750600012"
    );
    const secondLogin = await h.loginMobileUser({
      phone: sessionFarmer.phone,
      displayNameBn: "AB-06 Farmer Sessions",
      displayNameEn: "AB-06 Farmer Sessions",
      deviceId: "ab06-second-device",
    });
    expect(secondLogin.user.id).toBe(sessionFarmer.userId);

    const listed = await request(h.app)
      .get(`/api/v1/admin/users/${sessionFarmer.userId}/sessions`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(200);
    expect(listed.body.sessions).toHaveLength(2);
    expect(listed.body.sessions.every((item: { status: string }) => item.status === "ACTIVE")).toBe(true);
    expect(JSON.stringify(listed.body)).not.toContain("refreshTokenHash");
    expect(JSON.stringify(listed.body)).not.toContain("refreshToken");

    await request(h.app)
      .get(`/api/v1/admin/users/${sessionFarmer.userId}/sessions`)
      .set(bearer(admins.SUPPORT_AGENT))
      .expect(403);

    const firstSession = await h.prisma.userSession.findFirstOrThrow({
      where: {
        userId: sessionFarmer.userId,
        deviceId: "pixel-test-device",
      },
      select: { id: true },
    });

    await setStepUpFresh(h, [admins.OPERATIONS_ADMIN.sessionId], false);
    const staleStepUp = await request(h.app)
      .post(`/api/v1/admin/users/${sessionFarmer.userId}/sessions/revoke`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ sessionId: firstSession.id, reason: "Stale step-up rejection" });
    expect(staleStepUp.status).toBe(403);
    expect(staleStepUp.body.code).toBe("STEP_UP_REQUIRED");
    await setStepUpFresh(h, [admins.OPERATIONS_ADMIN.sessionId], true);

    const revokedOne = await request(h.app)
      .post(`/api/v1/admin/users/${sessionFarmer.userId}/sessions/revoke`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        sessionId: firstSession.id,
        reason: "Farmer reported a lost device",
      })
      .expect(200);
    expect(revokedOne.body.revocation).toEqual({
      revokedCount: 1,
      scope: "SINGLE",
      sessionId: firstSession.id,
    });

    const revokedToken = await request(h.app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${sessionFarmer.accessToken}`);
    expect(revokedToken.status).toBe(401);
    expect(revokedToken.body.code).toBe("SESSION_REVOKED");

    await request(h.app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${secondLogin.accessToken}`)
      .expect(200);

    const repeatSingle = await request(h.app)
      .post(`/api/v1/admin/users/${sessionFarmer.userId}/sessions/revoke`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ sessionId: firstSession.id, reason: "Repeat revoke attempt" });
    expect(repeatSingle.status).toBe(409);

    const otherSession = await h.prisma.userSession.findFirstOrThrow({
      where: { userId: otherFarmer.userId, revokedAt: null },
      select: { id: true },
    });
    const crossUser = await request(h.app)
      .post(`/api/v1/admin/users/${sessionFarmer.userId}/sessions/revoke`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ sessionId: otherSession.id, reason: "Cross-user session IDOR" });
    expect(crossUser.status).toBe(404);

    const revokeAll = await request(h.app)
      .post(`/api/v1/admin/users/${sessionFarmer.userId}/sessions/revoke`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ reason: "Revoke every active farmer session" })
      .expect(200);
    expect(revokeAll.body.revocation).toEqual({
      revokedCount: 1,
      scope: "ALL_ACTIVE",
      sessionId: null,
    });

    const secondRevoked = await request(h.app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${secondLogin.accessToken}`);
    expect(secondRevoked.status).toBe(401);
    expect(secondRevoked.body.code).toBe("SESSION_REVOKED");

    const auditCountBefore = await h.prisma.adminAuditLog.count({
      where: {
        action: "USER_SESSIONS_REVOKED",
        targetId: sessionFarmer.userId,
      },
    });
    const repeatAll = await request(h.app)
      .post(`/api/v1/admin/users/${sessionFarmer.userId}/sessions/revoke`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ reason: "Repeat revoke every active session" })
      .expect(200);
    expect(repeatAll.body.revocation.revokedCount).toBe(0);
    const auditCountAfter = await h.prisma.adminAuditLog.count({
      where: {
        action: "USER_SESSIONS_REVOKED",
        targetId: sessionFarmer.userId,
      },
    });
    expect(auditCountAfter).toBe(auditCountBefore);

    await request(h.app)
      .get(`/api/v1/admin/users/${randomUUID()}/sessions`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(404);
  });

  it("protects suspension and restoration transitions, revokes sessions and avoids duplicate audit", async () => {
    const statusFarmer = await createFarmer(
      h,
      "Status",
      "+8801750600013"
    );

    await request(h.app)
      .patch(`/api/v1/admin/users/${statusFarmer.userId}/status`)
      .set(bearer(admins.SUPPORT_AGENT))
      .send({ status: "SUSPENDED", reason: "Support cannot suspend users" })
      .expect(403);

    const invalidStatus = await request(h.app)
      .patch(`/api/v1/admin/users/${statusFarmer.userId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ status: "DELETED", reason: "Direct deletion is not supported" });
    expect(invalidStatus.status).toBe(422);

    const suspended = await request(h.app)
      .patch(`/api/v1/admin/users/${statusFarmer.userId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        status: "SUSPENDED",
        reason: "Repeated policy violation confirmed",
        roleCode: "SUPER_ADMIN",
      })
      .expect(200);
    expect(suspended.body.user.status).toBe("SUSPENDED");
    expect(suspended.body.user).not.toHaveProperty("phone");

    const activeSessionsAfterSuspend = await h.prisma.userSession.count({
      where: { userId: statusFarmer.userId, revokedAt: null },
    });
    expect(activeSessionsAfterSuspend).toBe(0);

    const suspendedMobile = await request(h.app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${statusFarmer.accessToken}`);
    expect(suspendedMobile.status).toBe(403);
    expect(suspendedMobile.body.code).toBe("ACCOUNT_INACTIVE");

    const suspendAuditBefore = await h.prisma.adminAuditLog.count({
      where: { action: "USER_SUSPENDED", targetId: statusFarmer.userId },
    });
    expect(suspendAuditBefore).toBe(1);

    await request(h.app)
      .patch(`/api/v1/admin/users/${statusFarmer.userId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        status: "SUSPENDED",
        reason: "Idempotent repeated suspension request",
      })
      .expect(200);
    const suspendAuditAfter = await h.prisma.adminAuditLog.count({
      where: { action: "USER_SUSPENDED", targetId: statusFarmer.userId },
    });
    expect(suspendAuditAfter).toBe(suspendAuditBefore);

    const restored = await request(h.app)
      .patch(`/api/v1/admin/users/${statusFarmer.userId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        status: "ACTIVE",
        reason: "Appeal accepted and account restored",
      })
      .expect(200);
    expect(restored.body.user.status).toBe("ACTIVE");

    const reactivateAuditBefore = await h.prisma.adminAuditLog.count({
      where: { action: "USER_REACTIVATED", targetId: statusFarmer.userId },
    });
    expect(reactivateAuditBefore).toBe(1);
    await request(h.app)
      .patch(`/api/v1/admin/users/${statusFarmer.userId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        status: "ACTIVE",
        reason: "Idempotent repeated restoration request",
      })
      .expect(200);
    const reactivateAuditAfter = await h.prisma.adminAuditLog.count({
      where: { action: "USER_REACTIVATED", targetId: statusFarmer.userId },
    });
    expect(reactivateAuditAfter).toBe(reactivateAuditBefore);

    const stillRevokedToken = await request(h.app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${statusFarmer.accessToken}`);
    expect(stillRevokedToken.status).toBe(401);
    expect(stillRevokedToken.body.code).toBe("SESSION_REVOKED");

    await request(h.app)
      .patch(`/api/v1/admin/users/${randomUUID()}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ status: "SUSPENDED", reason: "Missing user check" })
      .expect(404);
  });

  it("executes account deletion transactionally across user, sessions, memberships, farms and subscriptions", async () => {
    const deleteFarmer = await createFarmer(
      h,
      "Delete",
      "+8801750600014"
    );
    const farmBefore = await h.prisma.farm.findUniqueOrThrow({
      where: { id: deleteFarmer.farmId },
    });
    const subscriptionBefore = await h.prisma.subscription.findUniqueOrThrow({
      where: { farmId: deleteFarmer.farmId },
    });
    const pendingInvite = await h.prisma.farmMember.create({
      data: {
        farmId: otherFarmer.farmId,
        userId: null,
        nameBn: "AB-06 Pending Invite",
        phone: deleteFarmer.phone,
        role: "WORKER",
        inviteStatus: "PENDING",
        status: "ACTIVE",
      },
    });
    const otpChallenge = await h.prisma.otpChallenge.create({
      data: {
        phone: deleteFarmer.phone,
        codeHash: "ab06-otp-hash",
        purpose: "LOGIN",
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    });

    const deletionRequest = await request(h.app)
      .delete("/api/v1/account")
      .set("Authorization", `Bearer ${deleteFarmer.accessToken}`)
      .send({ reason: "AB-06 full lifecycle deletion verification" })
      .expect(202);
    const requestId = deletionRequest.body.deletionRequestId as string;

    const pendingUser = await h.prisma.user.findUniqueOrThrow({
      where: { id: deleteFarmer.userId },
    });
    expect(pendingUser.status).toBe("DELETION_PENDING");
    expect(
      await h.prisma.userSession.count({
        where: { userId: deleteFarmer.userId, revokedAt: null },
      })
    ).toBe(0);

    const blockedActive = await request(h.app)
      .patch(`/api/v1/admin/users/${deleteFarmer.userId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ status: "ACTIVE", reason: "Cannot bypass deletion workflow" });
    expect(blockedActive.status).toBe(409);

    const blockedSuspend = await request(h.app)
      .patch(`/api/v1/admin/users/${deleteFarmer.userId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ status: "SUSPENDED", reason: "Cannot bypass deletion workflow" });
    expect(blockedSuspend.status).toBe(409);

    const blockedVerify = await request(h.app)
      .post(`/api/v1/admin/users/${deleteFarmer.userId}/verification`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "VERIFIED",
        evidenceReference: "AB06-DEL-KYC",
        reason: "Pending deletion user must not be verified",
      });
    expect(blockedVerify.status).toBe(409);

    const approved = await request(h.app)
      .post(`/api/v1/admin/users/deletion-requests/${requestId}/decision`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "APPROVED",
        reviewNote: "Retention review approved for execution",
      })
      .expect(200);
    expect(approved.body.deletionRequest.status).toBe("APPROVED");

    const repeatedApproval = await request(h.app)
      .post(`/api/v1/admin/users/deletion-requests/${requestId}/decision`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "APPROVED",
        reviewNote: "Repeated approval must be rejected",
      });
    expect(repeatedApproval.status).toBe(409);

    const redactedPhone = "+8801712345678";
    const executed = await request(h.app)
      .post(`/api/v1/admin/users/deletion-requests/${requestId}/decision`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "EXECUTED",
        reviewNote: `Execute after retention check; contact ${redactedPhone}`,
      })
      .expect(200);
    expect(executed.body.deletionRequest.status).toBe("EXECUTED");
    expect(executed.body.deletionRequest.executedAt).toBeTruthy();
    expect(executed.body.deletionRequest.reviewedByAdminId).toBe(
      admins.OPERATIONS_ADMIN.adminAccount.id
    );

    const deletedUser = await h.prisma.user.findUniqueOrThrow({
      where: { id: deleteFarmer.userId },
    });
    expect(deletedUser.status).toBe("DELETED");
    expect(deletedUser.phone).toBe(`deleted:${deleteFarmer.userId}`);
    expect(deletedUser.displayNameEn).toBe("Deleted User");
    expect(deletedUser.suspendedReason).toBeNull();

    const archivedFarm = await h.prisma.farm.findUniqueOrThrow({
      where: { id: deleteFarmer.farmId },
    });
    expect(archivedFarm.status).toBe("ARCHIVED");
    expect(archivedFarm.version).toBe(farmBefore.version + 1);

    const canceledSubscription = await h.prisma.subscription.findUniqueOrThrow({
      where: { id: subscriptionBefore.id },
    });
    expect(canceledSubscription.status).toBe("CANCELED");
    expect(canceledSubscription.autoRenew).toBe(false);
    const cancelEvent = await h.prisma.subscriptionEvent.findFirst({
      where: {
        subscriptionId: subscriptionBefore.id,
        eventType: "SUBSCRIPTION_CANCELED",
      },
    });
    expect(cancelEvent).not.toBeNull();
    expect(cancelEvent?.toStatus).toBe("CANCELED");
    expect(cancelEvent?.reason).toContain(requestId);

    const ownerMembership = await h.prisma.farmMember.findFirstOrThrow({
      where: {
        farmId: deleteFarmer.farmId,
        userId: deleteFarmer.userId,
      },
    });
    expect(ownerMembership).toMatchObject({
      phone: `deleted:${deleteFarmer.userId}`,
      status: "ARCHIVED",
      inviteStatus: "REVOKED",
    });

    const anonymizedInvite = await h.prisma.farmMember.findUniqueOrThrow({
      where: { id: pendingInvite.id },
    });
    expect(anonymizedInvite.phone).toBe(`deleted:${deleteFarmer.userId}`);
    expect(anonymizedInvite.status).toBe("ARCHIVED");
    expect(anonymizedInvite.inviteStatus).toBe("REVOKED");

    const anonymizedOtp = await h.prisma.otpChallenge.findUniqueOrThrow({
      where: { id: otpChallenge.id },
    });
    expect(anonymizedOtp.phone).toBe(`deleted:${deleteFarmer.userId}`);

    expect(
      await h.prisma.userSession.count({
        where: { userId: deleteFarmer.userId, revokedAt: null },
      })
    ).toBe(0);

    const decisionAuditCount = await h.prisma.adminAuditLog.count({
      where: {
        action: "USER_DELETION_REQUEST_DECISION",
        targetId: requestId,
      },
    });
    expect(decisionAuditCount).toBe(2);
    expect(
      await h.prisma.adminAuditLog.count({
        where: {
          action: "FARM_STATUS_UPDATED",
          targetType: "farm",
          targetId: deleteFarmer.farmId,
        },
      })
    ).toBe(1);
    expect(
      await h.prisma.adminAuditLog.count({
        where: {
          action: "SUBSCRIPTION_CANCELED",
          targetType: "subscription",
          targetId: subscriptionBefore.id,
        },
      })
    ).toBe(1);

    const repeatedExecution = await request(h.app)
      .post(`/api/v1/admin/users/deletion-requests/${requestId}/decision`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "EXECUTED",
        reviewNote: "Repeated deletion execution must not run again",
      });
    expect(repeatedExecution.status).toBe(409);
    expect(
      await h.prisma.adminAuditLog.count({
        where: {
          action: "USER_DELETION_REQUEST_DECISION",
          targetId: requestId,
        },
      })
    ).toBe(decisionAuditCount);

    const deletedReactivation = await request(h.app)
      .patch(`/api/v1/admin/users/${deleteFarmer.userId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ status: "ACTIVE", reason: "Deleted users cannot be restored" });
    expect(deletedReactivation.status).toBe(409);

    const deletedVerification = await request(h.app)
      .post(`/api/v1/admin/users/${deleteFarmer.userId}/verification`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "VERIFIED",
        evidenceReference: "AB06-DELETED-KYC",
        reason: "Deleted user verification must be rejected",
      });
    expect(deletedVerification.status).toBe(409);

    const deletedSessionRevocation = await request(h.app)
      .post(`/api/v1/admin/users/${deleteFarmer.userId}/sessions/revoke`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ reason: "Deleted user sessions must not be modified" });
    expect(deletedSessionRevocation.status).toBe(409);

    const opsActivity = await request(h.app)
      .get(`/api/v1/admin/users/${deleteFarmer.userId}/activity?pageSize=50`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(200);
    const decisionActivity = (
      opsActivity.body.activities as Array<Record<string, unknown>>
    ).find((item) => item.action === "USER_DELETION_REQUEST_DECISION");
    expect(decisionActivity).toBeDefined();
    expect(String(decisionActivity?.reason)).toContain("[REDACTED_PHONE]");
    expect(String(decisionActivity?.reason)).not.toContain(redactedPhone);
    expect(decisionActivity).not.toHaveProperty("beforeJson");

    const superActivity = await request(h.app)
      .get(`/api/v1/admin/users/${deleteFarmer.userId}/activity?pageSize=50`)
      .set(bearer(admins.SUPER_ADMIN))
      .expect(200);
    const superDecisionActivity = (
      superActivity.body.activities as Array<Record<string, unknown>>
    ).find((item) => item.action === "USER_DELETION_REQUEST_DECISION");
    expect(superDecisionActivity).toHaveProperty("beforeJson");
    expect(superDecisionActivity).toHaveProperty("afterJson");

    const postDeleteVerifyFarm = await request(h.app)
      .post(`/api/v1/admin/farms/${deleteFarmer.farmId}/verification`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "VERIFIED",
        evidenceReference: "AB06-FARM-AFTER-DELETE",
        reason: "Verification record can be recorded for audit history",
      });
    expect(postDeleteVerifyFarm.status).toBe(201);
    const deletedOwnerReactivation = await request(h.app)
      .patch(`/api/v1/admin/farms/${deleteFarmer.farmId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        status: "ACTIVE",
        reason: "Deleted owner farm must never reactivate",
      });
    expect(deletedOwnerReactivation.status).toBe(409);
  });

  it("restores a user account when a pending deletion request is rejected", async () => {
    const rejectFarmer = await createFarmer(
      h,
      "Reject",
      "+8801750600015"
    );
    const deletionRequest = await request(h.app)
      .delete("/api/v1/account")
      .set("Authorization", `Bearer ${rejectFarmer.accessToken}`)
      .send({ reason: "AB-06 rejected deletion validation" })
      .expect(202);
    const requestId = deletionRequest.body.deletionRequestId as string;

    const rejected = await request(h.app)
      .post(`/api/v1/admin/users/deletion-requests/${requestId}/decision`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "REJECTED",
        reviewNote: "User confirmed the account should remain active",
      })
      .expect(200);
    expect(rejected.body.deletionRequest.status).toBe("REJECTED");

    const restoredUser = await h.prisma.user.findUniqueOrThrow({
      where: { id: rejectFarmer.userId },
    });
    expect(restoredUser.status).toBe("ACTIVE");

    const repeatedReject = await request(h.app)
      .post(`/api/v1/admin/users/deletion-requests/${requestId}/decision`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "REJECTED",
        reviewNote: "Terminal rejection cannot repeat",
      });
    expect(repeatedReject.status).toBe(409);

    const relogin = await h.loginMobileUser({
      phone: rejectFarmer.phone,
      displayNameBn: "AB-06 Farmer Reject",
      displayNameEn: "AB-06 Farmer Reject",
      deviceId: "ab06-relogin-device",
    });
    await request(h.app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${relogin.accessToken}`)
      .expect(200);
  });

  it("gates farm verification, status transitions and unified activity with audit and redaction", async () => {
    const lifecycle = await createFarmer(
      h,
      "Lifecycle",
      "+8801750600016"
    );
    const farmBefore = await h.prisma.farm.findUniqueOrThrow({
      where: { id: lifecycle.farmId },
    });

    const archived = await request(h.app)
      .patch(`/api/v1/admin/farms/${lifecycle.farmId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        status: "ARCHIVED",
        reason: "Seasonal closure pending owner verification",
      })
      .expect(200);
    expect(archived.body.farm.status).toBe("ARCHIVED");
    expect(archived.body.farm.version).toBe(farmBefore.version + 1);

    const repeatArchive = await request(h.app)
      .patch(`/api/v1/admin/farms/${lifecycle.farmId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        status: "ARCHIVED",
        reason: "Repeated archival should be idempotent",
      })
      .expect(200);
    expect(repeatArchive.body.farm.version).toBe(farmBefore.version + 1);
    expect(
      await h.prisma.adminAuditLog.count({
        where: {
          action: "FARM_STATUS_UPDATED",
          targetId: lifecycle.farmId,
        },
      })
    ).toBe(1);

    const reactivateWithoutVerification = await request(h.app)
      .patch(`/api/v1/admin/farms/${lifecycle.farmId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        status: "ACTIVE",
        reason: "Reactivation without verified evidence must fail",
      });
    expect(reactivateWithoutVerification.status).toBe(409);

    await setStepUpFresh(h, [admins.OPERATIONS_ADMIN.sessionId], false);
    const staleVerify = await request(h.app)
      .post(`/api/v1/admin/farms/${lifecycle.farmId}/verification`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "VERIFIED",
        evidenceReference: "AB06-FARM-VERIFY-001",
        reason: "Step-up must be fresh before verification",
      });
    expect(staleVerify.status).toBe(403);
    expect(staleVerify.body.code).toBe("STEP_UP_REQUIRED");
    await setStepUpFresh(h, [admins.OPERATIONS_ADMIN.sessionId], true);

    await request(h.app)
      .post(`/api/v1/admin/farms/${lifecycle.farmId}/verification`)
      .set(bearer(admins.FINANCE_ADMIN))
      .send({
        decision: "VERIFIED",
        evidenceReference: "AB06-FARM-VERIFY-DENIED",
        reason: "Finance must not verify farms",
      })
      .expect(403);
    await request(h.app)
      .post(`/api/v1/admin/farms/${lifecycle.farmId}/verification`)
      .set(bearer(admins.CONTENT_MANAGER))
      .send({
        decision: "VERIFIED",
        evidenceReference: "AB06-FARM-VERIFY-DENIED-2",
        reason: "Content manager must not verify farms",
      })
      .expect(403);

    const verified = await request(h.app)
      .post(`/api/v1/admin/farms/${lifecycle.farmId}/verification`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        decision: "VERIFIED",
        evidenceReference: "AB06-FARM-VERIFY-002",
        reason: "Lease and pond boundary evidence reviewed",
        status: "ACTIVE",
        ownerUserId: randomUUID(),
      })
      .expect(201);
    expect(verified.body.verification).toMatchObject({
      targetType: "FARM",
      targetId: lifecycle.farmId,
      decision: "VERIFIED",
    });
    const farmAfterVerify = await h.prisma.farm.findUniqueOrThrow({
      where: { id: lifecycle.farmId },
    });
    expect(farmAfterVerify.ownerUserId).toBe(lifecycle.userId);
    expect(farmAfterVerify.status).toBe("ARCHIVED");

    const reactivated = await request(h.app)
      .patch(`/api/v1/admin/farms/${lifecycle.farmId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({
        status: "ACTIVE",
        reason: "Verified farm restored to active operations",
      })
      .expect(200);
    expect(reactivated.body.farm.status).toBe("ACTIVE");
    expect(reactivated.body.farm.version).toBe(farmBefore.version + 2);
    expect(
      await h.prisma.adminAuditLog.count({
        where: {
          action: "FARM_STATUS_UPDATED",
          targetId: lifecycle.farmId,
        },
      })
    ).toBe(2);
    expect(
      await h.prisma.adminAuditLog.count({
        where: {
          action: "FARM_VERIFICATION_RECORDED",
          targetId: lifecycle.farmId,
        },
      })
    ).toBe(1);

    const invalidStatus = await request(h.app)
      .patch(`/api/v1/admin/farms/${lifecycle.farmId}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ status: "DELETED", reason: "No invented farm status is allowed" });
    expect(invalidStatus.status).toBe(422);

    await request(h.app)
      .patch(`/api/v1/admin/farms/${randomUUID()}/status`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .send({ status: "ARCHIVED", reason: "Missing farm must be not found" })
      .expect(404);
    const badFarmId = await request(h.app)
      .get("/api/v1/admin/farms/not-a-uuid/members")
      .set(bearer(admins.OPERATIONS_ADMIN));
    expect(badFarmId.status).toBe(422);

    await request(h.app)
      .get(`/api/v1/admin/farms/${randomUUID()}/members`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(404);

    const supportInspectWithoutGrant = await request(h.app)
      .get(`/api/v1/admin/farms/${lifecycle.farmId}/support-inspect`)
      .set(bearer(admins.SUPPORT_AGENT))
      .set("x-support-reason", "AB-06 support grant enforcement check");
    expect(supportInspectWithoutGrant.status).toBe(403);

    await h.prisma.auditEvent.create({
      data: {
        farmId: lifecycle.farmId,
        entityType: "FARM",
        entityId: lifecycle.farmId,
        actionBn: "AB-06 sensitive activity test",
        actorUserId: lifecycle.userId,
        actorNameBn: "Lifecycle Farmer",
        reasonBn: `Contact ${lifecycle.phone} token=abc123`,
        previousJson: {
          phone: lifecycle.phone,
          note: "token=abc123",
        },
        nextJson: {
          phone: lifecycle.phone,
          note: "secret=xyz789",
        },
        requestId: randomUUID(),
      },
    });

    const opsActivity = await request(h.app)
      .get(`/api/v1/admin/farms/${lifecycle.farmId}/activity?pageSize=50`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(200);
    const opsActivities = opsActivity.body.activities as Array<
      Record<string, unknown>
    >;
    expect(opsActivities.length).toBeGreaterThanOrEqual(3);
    expect(new Set(opsActivities.map((item) => item.source))).toEqual(
      new Set(["ADMIN_AUDIT", "FARM_AUDIT"])
    );
    for (const activity of opsActivities) {
      expect(activity).not.toHaveProperty("beforeJson");
      expect(activity).not.toHaveProperty("afterJson");
    }
    expect(JSON.stringify(opsActivity.body)).not.toContain(lifecycle.phone);
    expect(JSON.stringify(opsActivity.body)).not.toContain("abc123");
    const times = opsActivities.map((item) =>
      new Date(String(item.createdAt)).getTime()
    );
    expect(times).toEqual([...times].sort((left, right) => right - left));

    const superActivity = await request(h.app)
      .get(`/api/v1/admin/farms/${lifecycle.farmId}/activity?pageSize=50`)
      .set(bearer(admins.SUPER_ADMIN))
      .expect(200);
    const sensitiveActivity = (
      superActivity.body.activities as Array<Record<string, unknown>>
    ).find((item) => item.action === "AB-06 sensitive activity test");
    expect(sensitiveActivity).toBeDefined();
    expect(sensitiveActivity).toHaveProperty("beforeJson");
    expect(sensitiveActivity).toHaveProperty("afterJson");
    expect(JSON.stringify(sensitiveActivity)).not.toContain(lifecycle.phone);
    expect(JSON.stringify(sensitiveActivity)).not.toContain("abc123");
    expect(JSON.stringify(sensitiveActivity)).not.toContain("xyz789");

    const otherFarmActivity = await request(h.app)
      .get(`/api/v1/admin/farms/${otherFarmer.farmId}/activity?pageSize=50`)
      .set(bearer(admins.OPERATIONS_ADMIN))
      .expect(200);
    expect(JSON.stringify(otherFarmActivity.body)).not.toContain(
      lifecycle.farmId
    );
  });
});
