import request from "supertest";
import { SignJWT } from "jose";
import { Secret, TOTP } from "otpauth";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AdminRoleCode } from "../generated/prisma/client.js";
import { hashOpaqueToken, hashPassword } from "../src/common/security/crypto.js";
import { env } from "../src/config/env.js";
import { createBackendTestHarness, type TestHarness } from "./helpers/test-harness.js";

function totpFor(secretBase32: string): string {
  return new TOTP({
    issuer: "PukurBondhu Admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  }).generate();
}

describe("AB-03 Admin authentication hardening", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createBackendTestHarness();
  });

  afterAll(async () => {
    await h.cleanup();
  });

  async function createAdminAndChallenge(params: {
    email: string;
    password: string;
    roleCode: AdminRoleCode;
  }) {
    const role = await h.prisma.adminRole.findUniqueOrThrow({
      where: { code: params.roleCode },
    });
    const account = await h.prisma.adminAccount.create({
      data: {
        email: params.email,
        displayName: "AB-03 Tester",
        passwordHash: hashPassword(params.password),
        roleId: role.id,
      },
    });
    const login = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email: params.email, password: params.password })
      .expect(200);
    return {
      account,
      challengeToken: login.body.challengeToken as string,
      sessionId: login.body.sessionId as string,
    };
  }

  async function enrollAndVerify(
    email: string,
    password: string
  ): Promise<{
    accessToken: string;
    sessionId: string;
    secret: string;
    recoveryCodes: string[];
  }> {
    const login = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email, password })
      .expect(200);
    const challenge = login.body.challengeToken as string;
    const enroll = await request(h.app)
      .post("/api/v1/admin/auth/mfa/enroll")
      .set("Authorization", `Bearer ${challenge}`)
      .expect(200);
    const secret = enroll.body.secretBase32 as string;
    const recoveryCodes = enroll.body.recoveryCodes as string[];
    const verify = await request(h.app)
      .post("/api/v1/admin/auth/mfa/verify")
      .set("Authorization", `Bearer ${challenge}`)
      .send({ code: totpFor(secret) })
      .expect(200);
    return {
      accessToken: verify.body.accessToken as string,
      sessionId: verify.body.sessionId as string,
      secret,
      recoveryCodes,
    };
  }

  it("rejects admin_access, mobile, and forged tokens on MFA enroll and verify", async () => {
    const password = "Ab03Password123!";
    const admin = await h.createAndAuthenticateAdmin({
      email: "ab03-token-types@pukurbondhu.test",
      displayName: "AB-03 Token Types",
      password,
      roleCode: "SUPER_ADMIN",
    });
    const mobile = await h.loginMobileUser({
      phone: "+8801799000001",
      displayNameBn: "মোবাইল ব্যবহারকারী",
      displayNameEn: "Mobile User",
    });

    for (const token of [admin.accessToken, mobile.accessToken]) {
      const enroll = await request(h.app)
        .post("/api/v1/admin/auth/mfa/enroll")
        .set("Authorization", `Bearer ${token}`);
      expect([401, 403]).toContain(enroll.status);
      expect(enroll.body.secretBase32).toBeUndefined();

      const verify = await request(h.app)
        .post("/api/v1/admin/auth/mfa/verify")
        .set("Authorization", `Bearer ${token}`)
        .send({ code: "123456" });
      expect([401, 403]).toContain(verify.status);
      expect(verify.body.accessToken).toBeUndefined();
    }

    const forged = await new SignJWT({
      sessionId: admin.sessionId,
      roleCode: "SUPER_ADMIN",
      mfaVerified: false,
      tokenType: "admin_mfa_challenge",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(admin.adminAccount.id)
      .setIssuer("pukurbondhu-api")
      .setAudience("pukurbondhu-admin")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode(env.mobileJwtSecret));
    const forgedRes = await request(h.app)
      .post("/api/v1/admin/auth/mfa/enroll")
      .set("Authorization", `Bearer ${forged}`);
    expect(forgedRes.status).toBe(401);
  });

  it("binds challenge to its session and rejects wrong-session token substitution", async () => {
    const password = "Ab03Binding123!";
    const role = await h.prisma.adminRole.findUniqueOrThrow({
      where: { code: "OPERATIONS_ADMIN" },
    });
    const account = await h.prisma.adminAccount.create({
      data: {
        email: "ab03-binding@pukurbondhu.test",
        displayName: "AB-03 Binding",
        passwordHash: hashPassword(password),
        roleId: role.id,
      },
    });
    const loginA = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email: "ab03-binding@pukurbondhu.test", password })
      .expect(200);
    const loginB = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email: "ab03-binding@pukurbondhu.test", password })
      .expect(200);
    expect(loginA.body.challengeToken).not.toBe(loginB.body.challengeToken);

    const sessionA = await h.prisma.adminSession.findFirstOrThrow({
      where: { tokenHash: hashOpaqueToken(loginA.body.challengeToken as string) },
    });
    const sessionB = await h.prisma.adminSession.findFirstOrThrow({
      where: { tokenHash: hashOpaqueToken(loginB.body.challengeToken as string) },
    });
    expect(sessionA.tokenHash).toBe(hashOpaqueToken(loginA.body.challengeToken as string));
    expect(sessionA.tokenHash).not.toBe(hashOpaqueToken(loginB.body.challengeToken as string));

    // Valid signature and valid token type, but the sessionId claim points at a
    // different session than the one whose tokenHash binds the presented token.
    const otherRole = await h.prisma.adminRole.findUniqueOrThrow({
      where: { code: "SUPPORT_AGENT" },
    });
    const otherAccount = await h.prisma.adminAccount.create({
      data: {
        email: "ab03-binding-other@pukurbondhu.test",
        displayName: "AB-03 Binding Other",
        passwordHash: hashPassword(password),
        roleId: otherRole.id,
      },
    });

    // Valid challenge token for session A, but the token is signed for a
    // different admin account than the session owner.
    const wrongAccount = await new SignJWT({
      sessionId: sessionA.id,
      roleCode: otherRole.code,
      mfaVerified: false,
      tokenType: "admin_mfa_challenge",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(otherAccount.id)
      .setIssuer("pukurbondhu-api")
      .setAudience("pukurbondhu-admin")
      .setIssuedAt()
      .setExpirationTime("5m")
      .setJti("swapped-challenge-not-bound")
      .sign(new TextEncoder().encode(env.adminJwtSecret));
    const wrongAccountRes = await request(h.app)
      .post("/api/v1/admin/auth/mfa/enroll")
      .set("Authorization", `Bearer ${wrongAccount}`);
    expect(wrongAccountRes.status).toBe(401);

    // Valid signature, token type and admin account, but the sessionId claim
    // points at session B while the presented token hash is not bound to B.
    const swapped = await new SignJWT({
      sessionId: sessionB.id,
      roleCode: "OPERATIONS_ADMIN",
      mfaVerified: false,
      tokenType: "admin_mfa_challenge",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(account.id)
      .setIssuer("pukurbondhu-api")
      .setAudience("pukurbondhu-admin")
      .setIssuedAt()
      .setExpirationTime("5m")
      .setJti("swapped-challenge-not-bound")
      .sign(new TextEncoder().encode(env.adminJwtSecret));
    const mismatch = await request(h.app)
      .post("/api/v1/admin/auth/mfa/enroll")
      .set("Authorization", `Bearer ${swapped}`);
    expect(mismatch.status).toBe(401);
  });

  it("consumes MFA challenges and recovery codes exactly once", async () => {
    const password = "Ab03Replay123!";
    const role = await h.prisma.adminRole.findUniqueOrThrow({
      where: { code: "FINANCE_ADMIN" },
    });
    await h.prisma.adminAccount.create({
      data: {
        email: "ab03-replay@pukurbondhu.test",
        displayName: "AB-03 Replay",
        passwordHash: hashPassword(password),
        roleId: role.id,
      },
    });
    const login = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email: "ab03-replay@pukurbondhu.test", password })
      .expect(200);
    const challenge = login.body.challengeToken as string;
    const enroll = await request(h.app)
      .post("/api/v1/admin/auth/mfa/enroll")
      .set("Authorization", `Bearer ${challenge}`)
      .expect(200);
    const recoveryCode = enroll.body.recoveryCodes[0] as string;

    const firstVerify = await request(h.app)
      .post("/api/v1/admin/auth/mfa/verify")
      .set("Authorization", `Bearer ${challenge}`)
      .send({ code: recoveryCode })
      .expect(200);
    expect(firstVerify.body.accessToken).toBeTruthy();

    const replay = await request(h.app)
      .post("/api/v1/admin/auth/mfa/verify")
      .set("Authorization", `Bearer ${challenge}`)
      .send({ code: recoveryCode });
    expect(replay.status).toBe(401);

    const secondLogin = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email: "ab03-replay@pukurbondhu.test", password })
      .expect(200);
    const reusedRecovery = await request(h.app)
      .post("/api/v1/admin/auth/mfa/verify")
      .set("Authorization", `Bearer ${secondLogin.body.challengeToken as string}`)
      .send({ code: recoveryCode });
    expect(reusedRecovery.status).toBe(401);
  });

  it("rejects revoked and expired sessions during MFA enrollment and verification", async () => {
    const password = "Ab03Session123!";
    const first = await createAdminAndChallenge({
      email: "ab03-session-revoked@pukurbondhu.test",
      password,
      roleCode: "SUPPORT_AGENT",
    });
    await request(h.app)
      .post("/api/v1/admin/auth/logout")
      .set("Authorization", `Bearer ${first.challengeToken}`);
    // Logout only accepts access tokens, so revoke directly through a real access session too.
    const enrolled = await enrollAndVerify(
      "ab03-session-revoked@pukurbondhu.test",
      password
    );
    // The new login's challenge token was already consumed by enrollAndVerify; create a fresh session.
    await h.prisma.adminSession.update({
      where: { id: enrolled.sessionId },
      data: { revokedAt: new Date(), revocationReason: "AB-03 test revoke" },
    });
    const postRevokeMe = await request(h.app)
      .get("/api/v1/admin/auth/me")
      .set("Authorization", `Bearer ${enrolled.accessToken}`);
    expect(postRevokeMe.status).toBe(401);

    const expired = await createAdminAndChallenge({
      email: "ab03-session-expired@pukurbondhu.test",
      password: "Ab03Expired123!",
      roleCode: "CONTENT_MANAGER",
    });
    const expiredSession = await h.prisma.adminSession.findFirstOrThrow({
      where: { tokenHash: hashOpaqueToken(expired.challengeToken) },
    });
    await h.prisma.adminSession.update({
      where: { id: expiredSession.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const enrollExpired = await request(h.app)
      .post("/api/v1/admin/auth/mfa/enroll")
      .set("Authorization", `Bearer ${expired.challengeToken}`);
    expect(enrollExpired.status).toBe(401);

    // Verification must also reject a challenge session that was revoked after
    // enrollment or expired after enrollment.
    const verifyRevoked = await createAdminAndChallenge({
      email: "ab03-verify-revoked@pukurbondhu.test",
      password,
      roleCode: "OPERATIONS_ADMIN",
    });
    await request(h.app)
      .post("/api/v1/admin/auth/mfa/enroll")
      .set("Authorization", `Bearer ${verifyRevoked.challengeToken}`)
      .expect(200);
    const verifyRevokedSession = await h.prisma.adminSession.findFirstOrThrow({
      where: { tokenHash: hashOpaqueToken(verifyRevoked.challengeToken) },
    });
    await h.prisma.adminSession.update({
      where: { id: verifyRevokedSession.id },
      data: { revokedAt: new Date(), revocationReason: "AB-03 verify revoke" },
    });
    const revokedVerify = await request(h.app)
      .post("/api/v1/admin/auth/mfa/verify")
      .set("Authorization", `Bearer ${verifyRevoked.challengeToken}`)
      .send({ code: "123456" });
    expect(revokedVerify.status).toBe(401);

    const verifyExpired = await createAdminAndChallenge({
      email: "ab03-verify-expired@pukurbondhu.test",
      password,
      roleCode: "OPERATIONS_ADMIN",
    });
    await request(h.app)
      .post("/api/v1/admin/auth/mfa/enroll")
      .set("Authorization", `Bearer ${verifyExpired.challengeToken}`)
      .expect(200);
    const verifyExpiredSession = await h.prisma.adminSession.findFirstOrThrow({
      where: { tokenHash: hashOpaqueToken(verifyExpired.challengeToken) },
    });
    await h.prisma.adminSession.update({
      where: { id: verifyExpiredSession.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expiredVerify = await request(h.app)
      .post("/api/v1/admin/auth/mfa/verify")
      .set("Authorization", `Bearer ${verifyExpired.challengeToken}`)
      .send({ code: "123456" });
    expect(expiredVerify.status).toBe(401);
  });

  it("requires MFA for all five roles at login", async () => {
    const roles: AdminRoleCode[] = [
      "SUPER_ADMIN",
      "OPERATIONS_ADMIN",
      "SUPPORT_AGENT",
      "CONTENT_MANAGER",
      "FINANCE_ADMIN",
    ];
    const roleRows = await h.prisma.adminRole.findMany();
    expect(roleRows).toHaveLength(5);
    expect(roleRows.every((role) => role.requiresMfa)).toBe(true);

    for (const [index, roleCode] of roles.entries()) {
      const email = `ab03-role-${index}@pukurbondhu.test`;
      const role = roleRows.find((item) => item.code === roleCode)!;
      await h.prisma.adminAccount.create({
        data: {
          email,
          displayName: `AB-03 ${roleCode}`,
          passwordHash: hashPassword("Ab03RolePass123!"),
          roleId: role.id,
        },
      });
      const login = await request(h.app)
        .post("/api/v1/admin/auth/login")
        .send({ email, password: "Ab03RolePass123!" })
        .expect(200);
      expect(login.body.requiresMfa).toBe(true);
      expect(login.body.accessToken).toBeUndefined();
      expect(login.body.challengeToken).toBeTruthy();
    }
  });

  it("requires step-up, supports password change revocation, and enforces JWT claims", async () => {
    const password = "Ab03StepUp123!";
    const email = "ab03-step-up@pukurbondhu.test";
    const actor = await h.createAndAuthenticateAdmin({
      email,
      displayName: "AB-03 Step Up",
      password,
      roleCode: "SUPER_ADMIN",
    });

    await h.prisma.adminSession.update({
      where: { id: actor.sessionId },
      data: { stepUpVerifiedAt: new Date(Date.now() - 11 * 60 * 1000) },
    });
    const beforeStepUp = await request(h.app)
      .post("/api/v1/admin/backup/trigger")
      .set("Authorization", `Bearer ${actor.accessToken}`);
    expect(beforeStepUp.status).toBe(403);
    expect(beforeStepUp.body.code).toBe("STEP_UP_REQUIRED");

    const badStepUp = await request(h.app)
      .post("/api/v1/admin/auth/step-up")
      .set("Authorization", `Bearer ${actor.accessToken}`)
      .send({ code: "000000" });
    expect(badStepUp.status).toBe(401);

    const goodStepUp = await request(h.app)
      .post("/api/v1/admin/auth/step-up")
      .set("Authorization", `Bearer ${actor.accessToken}`)
      .send({ code: totpFor(actor.totpSecret ?? "") });
    expect(goodStepUp.status).toBe(200);
    expect(goodStepUp.body.verified).toBe(true);
    expect(goodStepUp.body.otp).toBeUndefined();

    const afterStepUp = await request(h.app)
      .get("/api/v1/admin/auth/me")
      .set("Authorization", `Bearer ${actor.accessToken}`)
      .expect(200);
    expect(afterStepUp.body.admin.stepUpVerifiedAt).toBeTruthy();

    const change = await request(h.app)
      .post("/api/v1/admin/auth/password/change")
      .set("Authorization", `Bearer ${actor.accessToken}`)
      .send({
        currentPassword: password,
        newPassword: "Ab03StepUpNewPass123!",
      });
    expect(change.status).toBe(200);

    const oldToken = await request(h.app)
      .get("/api/v1/admin/auth/me")
      .set("Authorization", `Bearer ${actor.accessToken}`);
    expect(oldToken.status).toBe(401);

    const oldPasswordLogin = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email, password });
    expect(oldPasswordLogin.status).toBe(401);

    // JWT algorithm is pinned to HS256.
    const wrongAlg = await new SignJWT({
      sessionId: actor.sessionId,
      roleCode: "SUPER_ADMIN",
      mfaVerified: true,
      tokenType: "admin_access",
    })
      .setProtectedHeader({ alg: "HS384" })
      .setSubject(actor.adminAccount.id)
      .setIssuer("pukurbondhu-api")
      .setAudience("pukurbondhu-admin")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode(env.adminJwtSecret));
    const wrongAlgRes = await request(h.app)
      .get("/api/v1/admin/auth/me")
      .set("Authorization", `Bearer ${wrongAlg}`);
    expect(wrongAlgRes.status).toBe(401);

    const wrongAudience = await new SignJWT({
      sessionId: actor.sessionId,
      roleCode: "SUPER_ADMIN",
      mfaVerified: true,
      tokenType: "admin_access",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(actor.adminAccount.id)
      .setIssuer("pukurbondhu-api")
      .setAudience("pukurbondhu-mobile")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode(env.adminJwtSecret));
    const wrongAudienceRes = await request(h.app)
      .get("/api/v1/admin/auth/me")
      .set("Authorization", `Bearer ${wrongAudience}`);
    expect(wrongAudienceRes.status).toBe(401);
  });
});
