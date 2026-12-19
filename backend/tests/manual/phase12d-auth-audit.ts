import { hashPassword } from "../../src/common/security/crypto.js";
import type { TestHarness } from "../helpers/test-harness.js";
import {
  api,
  currentTotp,
  describeResponse,
  objectOf,
  stringOf,
  type ApiResult,
  type AuditRecorder,
} from "./phase12d-audit-helpers.js";
import type { FiveAdmins, MobileFarmer } from "./phase12d-audit-fixtures.js";

function tokenOf(response: ApiResult): string {
  return stringOf(objectOf(response.body).accessToken) ?? "";
}

function sessionIdOf(response: ApiResult): string {
  return stringOf(objectOf(response.body).sessionId) ?? "";
}

function errorCode(response: ApiResult): string {
  return stringOf(objectOf(response.body).code) ?? "";
}

export async function runAuthAudit(params: {
  h: TestHarness;
  admins: FiveAdmins;
  farmerA: MobileFarmer;
  audit: AuditRecorder;
}): Promise<void> {
  const { h, admins, farmerA, audit } = params;
  const section = "1. Authentication";

  // AUTH-01/02: password login issues an MFA challenge for privileged roles, not an access token.
  const superLogin = await api(h.app, "POST", "/api/v1/admin/auth/login", {
    body: {
      email: admins.SUPER_ADMIN.adminAccount.email,
      password: admins.SUPER_ADMIN.password,
    },
  });
  const superLoginBody = objectOf(superLogin.body);
  const challengeToken = stringOf(superLoginBody.challengeToken) ?? "";
  audit.check({
    id: "AUTH-01",
    section,
    name: "SUPER_ADMIN login requires MFA challenge",
    expected: "HTTP 200 requiresMfa=true challengeToken issued, accessToken omitted",
    actual: `${describeResponse(superLogin)} requiresMfa=${String(superLoginBody.requiresMfa)} challengeTokenPresent=${Boolean(challengeToken)} accessTokenPresent=${"accessToken" in superLoginBody}`,
    pass:
      superLogin.status === 200 &&
      superLoginBody.requiresMfa === true &&
      challengeToken.length > 0 &&
      !("accessToken" in superLoginBody),
  });

  const challengeMe = await api(h.app, "GET", "/api/v1/admin/auth/me", {
    token: challengeToken,
  });
  const challengeDashboard = await api(
    h.app,
    "GET",
    "/api/v1/admin/dashboard/overview",
    { token: challengeToken }
  );
  audit.check({
    id: "AUTH-02",
    section,
    name: "MFA challenge token is rejected by protected admin endpoints",
    expected: "HTTP 403 MFA_VERIFICATION_REQUIRED on /auth/me and /dashboard/overview",
    actual: `/auth/me=${describeResponse(challengeMe)}; /dashboard/overview=${describeResponse(challengeDashboard)}`,
    pass:
      challengeMe.status === 403 &&
      errorCode(challengeMe) === "MFA_VERIFICATION_REQUIRED" &&
      challengeDashboard.status === 403 &&
      errorCode(challengeDashboard) === "MFA_VERIFICATION_REQUIRED",
  });

  const superCode =
    admins.SUPER_ADMIN.totpSecret !== null
      ? currentTotp(admins.SUPER_ADMIN.totpSecret)
      : "000000";
  const superVerify = await api(h.app, "POST", "/api/v1/admin/auth/mfa/verify", {
    token: challengeToken,
    body: { code: superCode },
  });
  const freshSuperToken = tokenOf(superVerify);
  const freshSuperMe = await api(h.app, "GET", "/api/v1/admin/auth/me", {
    token: freshSuperToken,
  });
  audit.check({
    id: "AUTH-03",
    section,
    name: "Valid TOTP completes MFA challenge and issues an access token",
    expected: "HTTP 200 verify, then HTTP 200 /auth/me with SUPER_ADMIN session",
    actual: `${describeResponse(superVerify)} accessTokenPresent=${Boolean(freshSuperToken)}; /auth/me=${describeResponse(freshSuperMe)}`,
    pass:
      superVerify.status === 200 &&
      freshSuperToken.length > 0 &&
      freshSuperMe.status === 200 &&
      stringOf(objectOf(objectOf(freshSuperMe.body).admin).roleCode) ===
        "SUPER_ADMIN",
  });

  // AUTH-04/05: invalid credential behavior must not disclose whether an email exists.
  const unknownLogin = await api(h.app, "POST", "/api/v1/admin/auth/login", {
    body: {
      email: "unknown-phase12d@pukurbondhu.test",
      password: "WrongKnownPassword123!",
    },
  });
  audit.check({
    id: "AUTH-04",
    section,
    name: "Unknown administrator email is rejected",
    expected: "HTTP 401 ADMIN_BAD_CREDENTIALS and no credential echo",
    actual: `${describeResponse(unknownLogin)} passwordEchoed=${JSON.stringify(unknownLogin.body).includes("WrongKnownPassword123!")}`,
    pass:
      unknownLogin.status === 401 &&
      errorCode(unknownLogin) === "ADMIN_BAD_CREDENTIALS" &&
      !JSON.stringify(unknownLogin.body).includes("WrongKnownPassword123!"),
  });

  const wrongPassword = await api(h.app, "POST", "/api/v1/admin/auth/login", {
    body: {
      email: admins.CONTENT_MANAGER.adminAccount.email,
      password: "DefinitelyWrongPassword123!",
    },
  });
  audit.check({
    id: "AUTH-05",
    section,
    name: "Wrong password for existing administrator is rejected",
    expected: "HTTP 401 ADMIN_BAD_CREDENTIALS",
    actual: describeResponse(wrongPassword),
    pass:
      wrongPassword.status === 401 &&
      errorCode(wrongPassword) === "ADMIN_BAD_CREDENTIALS",
  });

  const supportRole = await h.prisma.adminRole.findUniqueOrThrow({
    where: { code: "SUPPORT_AGENT" },
  });
  const inactivePassword = "InactiveAdminPass123!";
  await h.prisma.adminAccount.create({
    data: {
      email: "phase12d-inactive-admin@pukurbondhu.test",
      displayName: "Inactive Audit Admin",
      passwordHash: hashPassword(inactivePassword),
      roleId: supportRole.id,
      status: "SUSPENDED",
    },
  });
  const inactiveLogin = await api(h.app, "POST", "/api/v1/admin/auth/login", {
    body: {
      email: "phase12d-inactive-admin@pukurbondhu.test",
      password: inactivePassword,
    },
  });
  audit.check({
    id: "AUTH-06",
    section,
    name: "Suspended administrator account cannot authenticate",
    expected: "HTTP 403 ADMIN_ACCOUNT_INACTIVE",
    actual: describeResponse(inactiveLogin),
    pass:
      inactiveLogin.status === 403 &&
      errorCode(inactiveLogin) === "ADMIN_ACCOUNT_INACTIVE",
  });

  // AUTH-07: five failed passwords lock the account for 15 minutes.
  const lockoutPassword = "LockoutAdminPass123!";
  const lockoutAdmin = await h.prisma.adminAccount.create({
    data: {
      email: "phase12d-lockout-admin@pukurbondhu.test",
      displayName: "Lockout Audit Admin",
      passwordHash: hashPassword(lockoutPassword),
      roleId: supportRole.id,
    },
  });
  const badStatuses: number[] = [];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const bad = await api(h.app, "POST", "/api/v1/admin/auth/login", {
      body: {
        email: lockoutAdmin.email,
        password: "WrongLockoutPassword123!",
      },
    });
    badStatuses.push(bad.status);
  }
  const lockedLogin = await api(h.app, "POST", "/api/v1/admin/auth/login", {
    body: { email: lockoutAdmin.email, password: lockoutPassword },
  });
  const storedLockoutAdmin = await h.prisma.adminAccount.findUniqueOrThrow({
    where: { id: lockoutAdmin.id },
  });
  audit.check({
    id: "AUTH-07",
    section,
    name: "Repeated failed passwords trigger temporary admin lockout",
    expected: "5 x HTTP 401, then HTTP 403 ADMIN_LOCKED with future lockedUntil",
    actual: `badStatuses=[${badStatuses.join(",")}]; final=${describeResponse(lockedLogin)}; failedAttempts=${storedLockoutAdmin.failedLoginAttempts}`,
    pass:
      badStatuses.every((status) => status === 401) &&
      lockedLogin.status === 403 &&
      errorCode(lockedLogin) === "ADMIN_LOCKED" &&
      storedLockoutAdmin.lockedUntil !== null &&
      storedLockoutAdmin.lockedUntil > new Date(),
    evidence: {
      failedLoginAttempts: storedLockoutAdmin.failedLoginAttempts,
      lockedUntil: storedLockoutAdmin.lockedUntil?.toISOString() ?? null,
      passwordHashPrefix: storedLockoutAdmin.passwordHash.slice(0, 7),
    },
  });

  // AUTH-08: expired server-side session rejects even a validly signed JWT.
  const contentLoginA = await api(h.app, "POST", "/api/v1/admin/auth/login", {
    body: {
      email: admins.CONTENT_MANAGER.adminAccount.email,
      password: admins.CONTENT_MANAGER.password,
    },
  });
  const contentTokenA = tokenOf(contentLoginA);
  const contentSessionA = sessionIdOf(contentLoginA);
  if (contentSessionA) {
    await h.prisma.adminSession.update({
      where: { id: contentSessionA },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
  }
  const expiredMe = await api(h.app, "GET", "/api/v1/admin/auth/me", {
    token: contentTokenA,
  });
  audit.check({
    id: "AUTH-08",
    section,
    name: "Expired admin session is rejected",
    expected: "HTTP 401 ADMIN_SESSION_REVOKED after session expiry",
    actual: describeResponse(expiredMe),
    pass:
      expiredMe.status === 401 &&
      errorCode(expiredMe) === "ADMIN_SESSION_REVOKED",
  });

  // AUTH-09: logout revokes session immediately and old token cannot be reused.
  const contentLoginB = await api(h.app, "POST", "/api/v1/admin/auth/login", {
    body: {
      email: admins.CONTENT_MANAGER.adminAccount.email,
      password: admins.CONTENT_MANAGER.password,
    },
  });
  const contentTokenB = tokenOf(contentLoginB);
  const contentSessionB = sessionIdOf(contentLoginB);
  const logoutRes = await api(h.app, "POST", "/api/v1/admin/auth/logout", {
    token: contentTokenB,
  });
  const reuseAfterLogout = await api(h.app, "GET", "/api/v1/admin/auth/me", {
    token: contentTokenB,
  });
  const storedContentSession = contentSessionB
    ? await h.prisma.adminSession.findUnique({ where: { id: contentSessionB } })
    : null;
  audit.check({
    id: "AUTH-09",
    section,
    name: "Logout revokes session and blocks token reuse",
    expected: "logout HTTP 200, session revokedAt set, reused token HTTP 401",
    actual: `logout=${describeResponse(logoutRes)}; reuse=${describeResponse(reuseAfterLogout)}`,
    pass:
      logoutRes.status === 200 &&
      storedContentSession?.revokedAt !== null &&
      storedContentSession?.revokedAt !== undefined &&
      reuseAfterLogout.status === 401,
  });

  // AUTH-10: admins may revoke their own session; only admin.staff.manage may revoke another admin's session.
  const supportLoginC = await api(h.app, "POST", "/api/v1/admin/auth/login", {
    body: {
      email: admins.SUPPORT_AGENT.adminAccount.email,
      password: admins.SUPPORT_AGENT.password,
    },
  });
  const supportTokenC = tokenOf(supportLoginC);
  const supportSessionC = sessionIdOf(supportLoginC);
  const crossRevoke = await api(
    h.app,
    "DELETE",
    `/api/v1/admin/auth/sessions/${admins.SUPER_ADMIN.sessionId}`,
    { token: supportTokenC }
  );
  const adminCrossRevoke = await api(
    h.app,
    "DELETE",
    `/api/v1/admin/auth/sessions/${supportSessionC}`,
    { token: admins.SUPER_ADMIN.accessToken }
  );
  const revokedSupportMe = await api(h.app, "GET", "/api/v1/admin/auth/me", {
    token: supportTokenC,
  });
  audit.check({
    id: "AUTH-10",
    section,
    name: "Cross-admin session revocation requires admin.staff.manage",
    expected: "SUPPORT revoke other session -> 403; SUPER revoke support session -> 200; revoked token -> 401",
    actual: `supportAttempt=${describeResponse(crossRevoke)}; superRevoke=${describeResponse(adminCrossRevoke)}; revokedMe=${describeResponse(revokedSupportMe)}`,
    pass:
      crossRevoke.status === 403 &&
      adminCrossRevoke.status === 200 &&
      revokedSupportMe.status === 401,
  });

  // AUTH-11/12: MFA endpoints must only accept an unexpired, unrevoked admin_mfa_challenge token.
  const probeOne = await h.createAndAuthenticateAdmin({
    email: "phase12d-mfa-access-probe@pukurbondhu.test",
    displayName: "MFA Access Probe",
    password: "MfaAccessProbePass123!",
    roleCode: "SUPPORT_AGENT",
  });
  const enrollWithAccessToken = await api(
    h.app,
    "POST",
    "/api/v1/admin/auth/mfa/enroll",
    { token: probeOne.accessToken }
  );
  const probeSecret = stringOf(
    objectOf(enrollWithAccessToken.body).secretBase32
  );
  audit.check({
    id: "AUTH-11",
    section,
    name: "MFA enrollment rejects non-challenge access tokens",
    expected: "HTTP 401/403 for admin_access token on /auth/mfa/enroll",
    actual: `${describeResponse(enrollWithAccessToken)} secretIssued=${Boolean(probeSecret)}`,
    pass:
      enrollWithAccessToken.status === 401 ||
      enrollWithAccessToken.status === 403,
    severity: "High",
    evidence: {
      status: enrollWithAccessToken.status,
      secretIssued: Boolean(probeSecret),
      accountRole: "SUPPORT_AGENT",
    },
  });

  if (probeSecret) {
    const verifyWithAccessToken = await api(
      h.app,
      "POST",
      "/api/v1/admin/auth/mfa/verify",
      {
        token: probeOne.accessToken,
        body: { code: currentTotp(probeSecret) },
      }
    );
    audit.check({
      id: "AUTH-12",
      section,
      name: "MFA verification rejects non-challenge access tokens",
      expected: "HTTP 401/403 for admin_access token on /auth/mfa/verify",
      actual: `${describeResponse(verifyWithAccessToken)} accessTokenIssued=${Boolean(tokenOf(verifyWithAccessToken))}`,
      pass:
        verifyWithAccessToken.status === 401 ||
        verifyWithAccessToken.status === 403,
      severity: "High",
      evidence: {
        status: verifyWithAccessToken.status,
        accessTokenIssued: Boolean(tokenOf(verifyWithAccessToken)),
      },
    });
  }

  const revokedProbe = await h.createAndAuthenticateAdmin({
    email: "phase12d-mfa-revoked-probe@pukurbondhu.test",
    displayName: "MFA Revoked Probe",
    password: "MfaRevokedProbePass123!",
    roleCode: "SUPPORT_AGENT",
  });
  const revokedProbeLogout = await api(
    h.app,
    "POST",
    "/api/v1/admin/auth/logout",
    { token: revokedProbe.accessToken }
  );
  const enrollAfterRevoke = await api(
    h.app,
    "POST",
    "/api/v1/admin/auth/mfa/enroll",
    { token: revokedProbe.accessToken }
  );
  audit.check({
    id: "AUTH-13",
    section,
    name: "MFA enrollment rejects tokens from revoked sessions",
    expected: "logout HTTP 200, then /auth/mfa/enroll HTTP 401",
    actual: `logout=${describeResponse(revokedProbeLogout)}; enrollAfterRevoke=${describeResponse(enrollAfterRevoke)}`,
    pass:
      revokedProbeLogout.status === 200 && enrollAfterRevoke.status === 401,
    severity: "High",
    evidence: {
      enrollAfterRevokeStatus: enrollAfterRevoke.status,
      secretIssued:
        stringOf(objectOf(enrollAfterRevoke.body).secretBase32) !== null,
    },
  });

  // AUTH-14: cross-domain token isolation.
  const mobileOnAdmin = await api(
    h.app,
    "GET",
    "/api/v1/admin/dashboard/overview",
    { token: farmerA.accessToken }
  );
  const adminOnMobile = await api(h.app, "GET", "/api/v1/farms", {
    token: admins.SUPER_ADMIN.accessToken,
  });
  const noToken = await api(h.app, "GET", "/api/v1/admin/dashboard/overview");
  const tamperedToken = await api(
    h.app,
    "GET",
    "/api/v1/admin/dashboard/overview",
    { token: `${admins.SUPER_ADMIN.accessToken.slice(0, -3)}bad` }
  );
  audit.check({
    id: "AUTH-14",
    section,
    name: "Cross-domain and invalid bearer tokens are rejected",
    expected: "mobile->admin 401, admin->mobile 401, missing 401, tampered 401",
    actual: `mobileOnAdmin=${mobileOnAdmin.status}; adminOnMobile=${adminOnMobile.status}; missing=${noToken.status}; tampered=${tamperedToken.status}`,
    pass:
      mobileOnAdmin.status === 401 &&
      adminOnMobile.status === 401 &&
      noToken.status === 401 &&
      tamperedToken.status === 401,
  });

  audit.check({
    id: "AUTH-15",
    section,
    name: "Admin passwords are stored as salted scrypt hashes",
    expected: "passwordHash starts with scrypt$ and never equals plaintext",
    actual: `${storedLockoutAdmin.passwordHash.slice(0, 7)}... length=${storedLockoutAdmin.passwordHash.length}`,
    pass:
      storedLockoutAdmin.passwordHash.startsWith("scrypt$") &&
      storedLockoutAdmin.passwordHash !== lockoutPassword,
  });
}
