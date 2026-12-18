import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "../src/common/security/crypto.js";
import { createBackendTestHarness, type TestHarness } from "./helpers/test-harness.js";

describe("Admin Authentication, Mandatory MFA, Lockout & Session Isolation", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createBackendTestHarness();
  });

  afterAll(async () => {
    await h.cleanup();
  });

  it("rejects cross-domain Mobile tokens on Admin APIs and Admin tokens on Mobile APIs", async () => {
    const mobile = await h.loginMobileUser({
      phone: "+8801712000001",
      displayNameBn: "মোবাইল ব্যবহারকারী",
      displayNameEn: "Mobile User",
    });

    const superAdmin = await h.createAndAuthenticateAdmin({
      email: "super@pukurbondhu.test",
      displayName: "Super Admin",
      password: "SuperPassword123!",
      roleCode: "SUPER_ADMIN",
    });

    await request(h.app)
      .get("/api/v1/admin/dashboard/overview")
      .set("Authorization", `Bearer ${mobile.accessToken}`)
      .expect(401);

    await request(h.app)
      .get("/api/v1/farms")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(401);
  });

  it("blocks privileged SUPER_ADMIN challenge tokens before MFA completion & enforces brute-force lockout", async () => {
    const role = await h.prisma.adminRole.findUniqueOrThrow({
      where: { code: "OPERATIONS_ADMIN" },
    });

    await h.prisma.adminAccount.create({
      data: {
        email: "ops-mfa@pukurbondhu.test",
        displayName: "Ops MFA User",
        passwordHash: hashPassword("OpsSecretPassword123!"),
        roleId: role.id,
      },
    });

    const loginRes = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email: "ops-mfa@pukurbondhu.test", password: "OpsSecretPassword123!" })
      .expect(200);

    expect(loginRes.body.requiresMfa).toBe(true);
    expect(loginRes.body.challengeToken).toBeTruthy();

    // Challenge token cannot access protected dashboard endpoints
    await request(h.app)
      .get("/api/v1/admin/dashboard/overview")
      .set("Authorization", `Bearer ${loginRes.body.challengeToken}`)
      .expect(403);

    // Trigger 5 bad password attempts -> 403 ADMIN_LOCKED on 6th
    for (let i = 0; i < 5; i++) {
      await request(h.app)
        .post("/api/v1/admin/auth/login")
        .send({ email: "ops-mfa@pukurbondhu.test", password: "WrongPassword999!" })
        .expect(401);
    }

    const lockedRes = await request(h.app)
      .post("/api/v1/admin/auth/login")
      .send({ email: "ops-mfa@pukurbondhu.test", password: "OpsSecretPassword123!" })
      .expect(403);
    expect(lockedRes.body.code).toBe("ADMIN_LOCKED");
  });

  it("lists and revokes admin sessions cleanly so revoked tokens fail immediately", async () => {
    const finance = await h.createAndAuthenticateAdmin({
      email: "finance@pukurbondhu.test",
      displayName: "Finance Admin",
      password: "FinancePassword123!",
      roleCode: "FINANCE_ADMIN",
    });

    const sessionsRes = await request(h.app)
      .get("/api/v1/admin/auth/sessions")
      .set("Authorization", `Bearer ${finance.accessToken}`)
      .expect(200);
    expect(sessionsRes.body.sessions.length).toBeGreaterThanOrEqual(1);

    await request(h.app)
      .delete(`/api/v1/admin/auth/sessions/${finance.sessionId}`)
      .set("Authorization", `Bearer ${finance.accessToken}`)
      .expect(200);

    await request(h.app)
      .get("/api/v1/admin/auth/me")
      .set("Authorization", `Bearer ${finance.accessToken}`)
      .expect(401);
  });
});
