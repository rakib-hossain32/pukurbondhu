import request from "supertest";
import { SignJWT } from "jose";
import { Secret, TOTP } from "otpauth";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type AdminRoleCode } from "../generated/prisma/client.js";
import {
  hashOpaqueToken,
  hashPassword,
  normalizeRecoveryCode,
} from "../src/common/security/crypto.js";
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

function invalidTotpFor(secretBase32: string): string {
  const current = Number(totpFor(secretBase32));
  return String((current + 111111) % 1000000).padStart(6, "0");
}

describe("AB-03 Admin authentication negative and lifecycle tests", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createBackendTestHarness();
  });

  afterAll(async () => {
    await h.cleanup();
  });

  async function createAdmin(
    email: string,
    password: string,
    roleCode: AdminRoleCode
  ) {
    const role = await h.prisma.adminRole.findUniqueOrThrow({
      where: { code: roleCode },
    });
    return h.prisma.adminAccount.create({
      data: {
        email,
        displayName: `AB-03 ${roleCode}`,
        passwordHash: hashPassword(password),
        roleId: role.id,
      },
    });
  }

  it("locks out after five bad passwords and resets the lockout after expiry", async () => {
    const email = "ab03-lockout@pukurbondhu.test";
    const password = "Ab03Lockout123!";
    const account = await createAdmin(email, password, "OPERATIONS_ADMIN");

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const res = await request(h.app)
        .post("/api/v1/admin/auth/login")
        .send({ email, password: "WrongPassword123!" });
      expect(res.status).toBe(401);
      expect(res.body.code).toBe("ADMIN_BAD_CREDENTIALS");
    }

    let stored = await h.prisma.adminAccount.findUniqueOrThrow({
      where: { id: account.id },
    });
    expect(stored.failedLoginAttempts).toBe(5);
    expect(stored.lockedUntil).not.toBeNull();

    const locked = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email, password });
    expect(locked.status).toBe(403);
    expect(locked.body.code).toBe("ADMIN_LOCKED");

    await h.prisma.adminAccount.update({
      where: { id: account.id },
      data: { lockedUntil: new Date(Date.now() - 1_000) },
    });

    const afterExpiryWrong = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email, password: "WrongPassword123!" });
    expect(afterExpiryWrong.status).toBe(401);

    stored = await h.prisma.adminAccount.findUniqueOrThrow({
      where: { id: account.id },
    });
    expect(stored.lockedUntil).toBeNull();
    expect(stored.failedLoginAttempts).toBe(1);

    const success = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email, password })
      .expect(200);
    expect(success.body.requiresMfa).toBe(true);
    expect(success.body.accessToken).toBeUndefined();

    stored = await h.prisma.adminAccount.findUniqueOrThrow({
      where: { id: account.id },
    });
    expect(stored.failedLoginAttempts).toBe(0);
    expect(stored.lockedUntil).toBeNull();
  });

  it("revokes an MFA challenge after five invalid verification codes", async () => {
    const email = "ab03-mfa-lockout@pukurbondhu.test";
    const password = "Ab03MfaLockout123!";
    await createAdmin(email, password, "CONTENT_MANAGER");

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
    const invalidCode = invalidTotpFor(secret);

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const res = await request(h.app)
        .post("/api/v1/admin/auth/mfa/verify")
        .set("Authorization", `Bearer ${challenge}`)
        .send({ code: invalidCode });
      expect(res.status).toBe(401);
      expect(res.body.code).toBe("MFA_INVALID_CODE");
    }

    const fifth = await request(h.app)
      .post("/api/v1/admin/auth/mfa/verify")
      .set("Authorization", `Bearer ${challenge}`)
      .send({ code: invalidCode });
    expect(fifth.status).toBe(429);
    expect(fifth.body.code).toBe("MFA_ATTEMPTS_EXCEEDED");

    const session = await h.prisma.adminSession.findFirstOrThrow({
      where: { tokenHash: hashOpaqueToken(challenge) },
    });
    expect(session.revokedAt).not.toBeNull();

    const afterLockout = await request(h.app)
      .post("/api/v1/admin/auth/mfa/verify")
      .set("Authorization", `Bearer ${challenge}`)
      .send({ code: totpFor(secret) });
    expect(afterLockout.status).toBe(401);
  });

  it("revokes an authenticated session after five invalid step-up codes", async () => {
    const email = "ab03-stepup-lockout@pukurbondhu.test";
    const password = "Ab03StepupLockout123!";
    const actor = await h.createAndAuthenticateAdmin({
      email,
      displayName: "AB-03 Step-up Lockout",
      password,
      roleCode: "SUPER_ADMIN",
    });
    const invalidCode = invalidTotpFor(actor.totpSecret ?? "");

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const res = await request(h.app)
        .post("/api/v1/admin/auth/step-up")
        .set("Authorization", `Bearer ${actor.accessToken}`)
        .send({ code: invalidCode });
      expect(res.status).toBe(401);
      expect(res.body.code).toBe("MFA_INVALID_CODE");
    }

    const fifth = await request(h.app)
      .post("/api/v1/admin/auth/step-up")
      .set("Authorization", `Bearer ${actor.accessToken}`)
      .send({ code: invalidCode });
    expect(fifth.status).toBe(429);
    expect(fifth.body.code).toBe("MFA_ATTEMPTS_EXCEEDED");

    const afterLockout = await request(h.app)
      .get("/api/v1/admin/auth/me")
      .set("Authorization", `Bearer ${actor.accessToken}`);
    expect(afterLockout.status).toBe(401);
  });

  it("requires fresh step-up for password changes, rejects wrong/reused passwords, and revokes all sessions", async () => {
    const email = "ab03-password-change@pukurbondhu.test";
    const password = "Ab03PasswordChange123!";
    const nextPassword = "Ab03PasswordChangeNew123!";
    const actor = await h.createAndAuthenticateAdmin({
      email,
      displayName: "AB-03 Password Change",
      password,
      roleCode: "OPERATIONS_ADMIN",
    });

    const secondLogin = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email, password })
      .expect(200);
    const secondVerify = await request(h.app)
      .post("/api/v1/admin/auth/mfa/verify")
      .set("Authorization", `Bearer ${secondLogin.body.challengeToken as string}`)
      .send({ code: totpFor(actor.totpSecret ?? "") })
      .expect(200);
    const secondToken = secondVerify.body.accessToken as string;

    await h.prisma.adminSession.update({
      where: { id: actor.sessionId },
      data: { stepUpVerifiedAt: new Date(Date.now() - 11 * 60 * 1000) },
    });

    const staleChange = await request(h.app)
      .post("/api/v1/admin/auth/password/change")
      .set("Authorization", `Bearer ${actor.accessToken}`)
      .send({ currentPassword: password, newPassword: nextPassword });
    expect(staleChange.status).toBe(403);
    expect(staleChange.body.code).toBe("STEP_UP_REQUIRED");

    await request(h.app)
      .post("/api/v1/admin/auth/step-up")
      .set("Authorization", `Bearer ${actor.accessToken}`)
      .send({ code: totpFor(actor.totpSecret ?? "") })
      .expect(200);

    const wrongCurrent = await request(h.app)
      .post("/api/v1/admin/auth/password/change")
      .set("Authorization", `Bearer ${actor.accessToken}`)
      .send({ currentPassword: "WrongCurrent123!", newPassword: nextPassword });
    expect(wrongCurrent.status).toBe(401);
    expect(wrongCurrent.body.code).toBe("ADMIN_BAD_CREDENTIALS");

    const reused = await request(h.app)
      .post("/api/v1/admin/auth/password/change")
      .set("Authorization", `Bearer ${actor.accessToken}`)
      .send({ currentPassword: password, newPassword: password });
    expect(reused.status).toBe(422);
    expect(reused.body.code).toBe("VALIDATION_ERROR");

    const changed = await request(h.app)
      .post("/api/v1/admin/auth/password/change")
      .set("Authorization", `Bearer ${actor.accessToken}`)
      .send({ currentPassword: password, newPassword: nextPassword });
    expect(changed.status).toBe(200);

    for (const token of [actor.accessToken, secondToken]) {
      const me = await request(h.app)
        .get("/api/v1/admin/auth/me")
        .set("Authorization", `Bearer ${token}`);
      expect(me.status).toBe(401);
    }

    const oldPassword = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email, password });
    expect(oldPassword.status).toBe(401);

    const newPassword = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email, password: nextPassword })
      .expect(200);
    expect(newPassword.body.requiresMfa).toBe(true);
  });

  it("encrypts TOTP secrets, hashes recovery codes, enforces issuer, and keeps secrets out of audit logs", async () => {
    const email = "ab03-storage@pukurbondhu.test";
    const password = "Ab03Storage123!";
    const account = await createAdmin(email, password, "FINANCE_ADMIN");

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

    const mfa = await h.prisma.adminMFA.findUniqueOrThrow({
      where: { adminId: account.id },
    });
    expect(mfa.isEnabled).toBe(false);
    expect(mfa.secretEncrypted).not.toContain(secret);
    expect(mfa.secretEncrypted.split(".")).toHaveLength(3);
    expect(mfa.recoveryCodeHashes).toHaveLength(8);
    recoveryCodes.forEach((code) => {
      expect(mfa.recoveryCodeHashes).toContain(
        hashOpaqueToken(normalizeRecoveryCode(code))
      );
      expect(mfa.recoveryCodeHashes).not.toContain(code);
    });

    const verify = await request(h.app)
      .post("/api/v1/admin/auth/mfa/verify")
      .set("Authorization", `Bearer ${challenge}`)
      .send({ code: totpFor(secret) })
      .expect(200);
    const accessToken = verify.body.accessToken as string;

    const wrongIssuer = await new SignJWT({
      sessionId: verify.body.sessionId,
      roleCode: "FINANCE_ADMIN",
      mfaVerified: true,
      tokenType: "admin_access",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(account.id)
      .setIssuer("not-pukurbondhu")
      .setAudience("pukurbondhu-admin")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode(env.adminJwtSecret));
    const issuerRes = await request(h.app)
      .get("/api/v1/admin/auth/me")
      .set("Authorization", `Bearer ${wrongIssuer}`);
    expect(issuerRes.status).toBe(401);

    const auditRows = await h.prisma.adminAuditLog.findMany({
      where: { adminId: account.id },
    });
    expect(auditRows.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(auditRows);
    expect(serialized).not.toContain(password);
    expect(serialized).not.toContain(secret);
    expect(serialized).not.toContain(challenge);
    expect(serialized).not.toContain(accessToken);
    recoveryCodes.forEach((code) => {
      expect(serialized).not.toContain(code);
    });
  });
});
