import { TOTP, Secret } from "otpauth";
import request from "supertest";
import { AdminRoleCode } from "../../generated/prisma/client.js";
import { createApp } from "../../src/app.js";
import { hashPassword } from "../../src/common/security/crypto.js";
import { createTestPostgreSqlDatabase } from "../../src/database/migrator.js";
import { seedRbacAndCatalog } from "../../src/database/seed-rbac.js";
import { setTestOtpSink } from "../../src/modules/auth/auth.routes.js";

export type TestHarness = Awaited<ReturnType<typeof createBackendTestHarness>>;

export async function createBackendTestHarness() {
  process.env.NODE_ENV = "test";
  const db = await createTestPostgreSqlDatabase();
  await seedRbacAndCatalog(db.prisma);
  const app = createApp();

  async function loginMobileUser(params: {
    phone: string;
    displayNameBn: string;
    displayNameEn: string;
    deviceId?: string;
  }) {
    let capturedOtp = "";
    setTestOtpSink((_phone, code) => {
      capturedOtp = code;
    });

    const reqOtp = await request(app)
      .post("/api/v1/auth/request-otp")
      .send({ phone: params.phone, purpose: "LOGIN" })
      .expect(200);

    setTestOtpSink(null);

    const verifyRes = await request(app)
      .post("/api/v1/auth/verify-otp")
      .send({
        challengeId: reqOtp.body.challengeId,
        phone: params.phone,
        code: capturedOtp,
        deviceId: params.deviceId ?? "pixel-test-device",
        displayNameBn: params.displayNameBn,
        displayNameEn: params.displayNameEn,
      })
      .expect(200);

    return {
      accessToken: verifyRes.body.accessToken as string,
      refreshToken: verifyRes.body.refreshToken as string,
      user: verifyRes.body.user as { id: string; phone: string },
    };
  }

  async function createAndAuthenticateAdmin(params: {
    email: string;
    displayName: string;
    password: string;
    roleCode: AdminRoleCode;
  }) {
    const role = await db.prisma.adminRole.findUniqueOrThrow({
      where: { code: params.roleCode },
    });

    const adminAccount = await db.prisma.adminAccount.create({
      data: {
        email: params.email,
        displayName: params.displayName,
        passwordHash: hashPassword(params.password),
        roleId: role.id,
      },
    });

    const loginRes = await request(app)
      .post("/api/v1/admin/auth/login")
      .send({ email: params.email, password: params.password })
      .expect(200);

    if (!loginRes.body.requiresMfa) {
      return {
        adminAccount,
        accessToken: loginRes.body.accessToken as string,
        sessionId: loginRes.body.sessionId as string,
        totpSecret: null as string | null,
      };
    }

    const challengeToken = loginRes.body.challengeToken as string;
    const enrollRes = await request(app)
      .post("/api/v1/admin/auth/mfa/enroll")
      .set("Authorization", `Bearer ${challengeToken}`)
      .expect(200);

    const secretBase32 = enrollRes.body.secretBase32 as string;
    const totp = new TOTP({
      issuer: "PukurBondhu Admin",
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: Secret.fromBase32(secretBase32),
    });

    const verifyRes = await request(app)
      .post("/api/v1/admin/auth/mfa/verify")
      .set("Authorization", `Bearer ${challengeToken}`)
      .send({ code: totp.generate() })
      .expect(200);

    return {
      adminAccount,
      accessToken: verifyRes.body.accessToken as string,
      sessionId: verifyRes.body.sessionId as string,
      totpSecret: secretBase32,
    };
  }

  return {
    app,
    prisma: db.prisma,
    pglite: db.pglite,
    appliedMigrations: db.appliedMigrations,
    cleanup: db.cleanup,
    loginMobileUser,
    createAndAuthenticateAdmin,
  };
}
