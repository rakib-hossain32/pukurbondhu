import { PrismaClient } from "../../generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { Secret, TOTP } from "otpauth";
import {
  decryptMfaSecret,
  hashPassword,
} from "../../src/common/security/crypto.js";
import { Pool } from "pg";

process.loadEnvFile(".env");

const ADMIN_BASE = process.env.PB_ADMIN_BASE ?? "http://127.0.0.1:3120";
const BACKEND_BASE = process.env.PB_BACKEND_BASE ?? "http://127.0.0.1:4000/api/v1/admin";
const EMAIL = "phase12c-content@pukurbondhu.test";
const PASSWORD = "Phase12cContentPass123!";

type AdminLoginResponse = {
  ok?: boolean;
  requiresMfa?: boolean;
  challengeToken?: string;
  mfaEnrolled?: boolean;
  admin?: { roleCode?: string };
};

type AdminDashboardResponse = {
  ok?: boolean;
  admin?: { permissions?: string[] };
  data?: {
    capabilities?: Record<string, boolean>;
    recentFarms?: unknown[];
    recentFarmsTotal?: number;
    metrics?: Record<string, number>;
  };
};

type BackendLoginResponse = {
  requiresMfa?: boolean;
  challengeToken?: string;
  mfaEnrolled?: boolean;
  accessToken?: string;
};
type BackendErrorResponse = { code?: string };

function generateTotp(secretBase32: string): string {
  return new TOTP({
    issuer: "PukurBondhu Admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  }).generate();
}

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  const role = await prisma.adminRole.findUniqueOrThrow({ where: { code: "CONTENT_MANAGER" } });

  const account = await prisma.adminAccount.upsert({
    where: { email: EMAIL },
    update: {
      passwordHash: hashPassword(PASSWORD),
      roleId: role.id,
      status: "ACTIVE",
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    create: {
      email: EMAIL,
      displayName: "Phase 12C Content Manager",
      passwordHash: hashPassword(PASSWORD),
      roleId: role.id,
    },
  });

  let failed = 0;
  const check = (label: string, ok: boolean, detail: string) => {
    if (!ok) failed += 1;
    console.log(`${ok ? "PASS" : "FAIL"} | ${label} | ${detail}`);
  };

  // 1) Next BFF login as CONTENT_MANAGER (MFA is required for every admin role)
  const login = await fetch(`${ADMIN_BASE}/api/admin/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const lj = (await login.json()) as AdminLoginResponse;
  const challengeToken = (lj as AdminLoginResponse & { challengeToken?: string }).challengeToken;
  check("BFF login CONTENT_MANAGER requires MFA challenge", login.status === 200 && lj.ok === true && lj.requiresMfa === true && Boolean(challengeToken), `http=${login.status} requiresMfa=${String(lj.requiresMfa)}`);
  let setCookie = login.headers.get("set-cookie");
  if (lj.requiresMfa === true && challengeToken) {
    let secretBase32: string;
    if (lj.mfaEnrolled === true) {
      const mfa = await prisma.adminMFA.findUnique({ where: { adminId: account.id } });
      secretBase32 = mfa ? decryptMfaSecret(mfa.secretEncrypted) : "";
    } else {
      const enroll = await fetch(`${ADMIN_BASE}/api/admin/auth/mfa/enroll`, {
        method: "POST",
        headers: { "x-mfa-challenge-token": challengeToken },
      });
      const enrollJson = (await enroll.json()) as { secretBase32?: string };
      secretBase32 = enrollJson.secretBase32 ?? "";
      check("BFF MFA enrollment returns a TOTP secret", enroll.status === 200 && Boolean(secretBase32), `http=${enroll.status}`);
    }
    const verify = await fetch(`${ADMIN_BASE}/api/admin/auth/mfa/verify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-mfa-challenge-token": challengeToken,
      },
      body: JSON.stringify({ code: generateTotp(secretBase32) }),
    });
    const verifyJson = (await verify.json()) as { ok?: boolean };
    check("BFF MFA verification establishes a session", verify.status === 200 && verifyJson.ok === true && Boolean(verify.headers.get("set-cookie")), `http=${verify.status}`);
    setCookie = verify.headers.get("set-cookie");
  }
  const cookie = setCookie ? setCookie.split(";")[0]! : "";

  // 2) Dashboard payload must skip restricted sections for CONTENT_MANAGER.
  const dash = await fetch(`${ADMIN_BASE}/api/admin/dashboard?days=30`, {
    headers: { Cookie: cookie },
  });
  const dj = (await dash.json()) as AdminDashboardResponse;
  const perms: string[] = dj.admin?.permissions ?? [];
  const recentFarms = dj.data?.recentFarms ?? [];
  const recentTotal = dj.data?.recentFarmsTotal ?? -1;
  const capabilities = dj.data?.capabilities ?? {};
  const metrics = dj.data?.metrics ?? {};
  check("Dashboard loads for CONTENT_MANAGER", dash.status === 200 && dj.ok === true, `http=${dash.status}`);
  check("No platform.farms.read permission", !perms.includes("platform.farms.read"), `permissions=${perms.join(",")}`);
  check("Recent farms omitted for restricted role", Array.isArray(dj.data?.recentFarms) && recentFarms.length === 0 && recentTotal === 0, `recentFarms=${recentFarms.length} total=${recentTotal}`);
  check("Restricted dashboard sections reported unavailable", capabilities.overview === true && capabilities.farms === false && capabilities.userAnalytics === false && capabilities.subscriptionAnalytics === false && capabilities.monitoring === false && capabilities.audit === false, `capabilities=${JSON.stringify(capabilities)}`);
  check("Role-filtered dashboard metrics are empty for CONTENT_MANAGER", Object.keys(metrics).length === 0, `metricKeys=${Object.keys(metrics).join(",")}`);

  // 3) Direct backend token: dashboard allowed, farms directory denied
  const bl = await fetch(`${BACKEND_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const blj = (await bl.json()) as BackendLoginResponse;
  let token = blj.accessToken ?? "";
  if (blj.requiresMfa === true && blj.challengeToken) {
    let secretBase32: string;
    if (blj.mfaEnrolled === true) {
      const mfa = await prisma.adminMFA.findUnique({ where: { adminId: account.id } });
      secretBase32 = mfa ? decryptMfaSecret(mfa.secretEncrypted) : "";
    } else {
      const enroll = await fetch(`${BACKEND_BASE}/auth/mfa/enroll`, {
        method: "POST",
        headers: { Authorization: `Bearer ${blj.challengeToken}` },
      });
      const enrollJson = (await enroll.json()) as { secretBase32?: string };
      secretBase32 = enrollJson.secretBase32 ?? "";
    }
    const verify = await fetch(`${BACKEND_BASE}/auth/mfa/verify`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${blj.challengeToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ code: generateTotp(secretBase32) }),
    });
    const verifyJson = (await verify.json()) as BackendLoginResponse;
    token = verifyJson.accessToken ?? "";
    check("Backend MFA verification returns an admin access token", verify.status === 200 && Boolean(token), `http=${verify.status}`);
  }
  const farms = await fetch(`${BACKEND_BASE}/farms`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const farmsJson = (await farms.json()) as BackendErrorResponse;
  check("Backend denies /admin/farms for CONTENT_MANAGER", farms.status === 403 && farmsJson.code === "ADMIN_PERMISSION_DENIED", `http=${farms.status} code=${farmsJson.code}`);
  const overview = await fetch(`${BACKEND_BASE}/dashboard/overview?days=30&tz=Asia/Dhaka`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const overviewJson = (await overview.json()) as { metrics?: Record<string, number> };
  check("Backend allows /admin/dashboard/overview with empty role-filtered metrics", overview.status === 200 && Object.keys(overviewJson.metrics ?? {}).length === 0, `http=${overview.status} metricKeys=${Object.keys(overviewJson.metrics ?? {}).join(",")}`);

  console.log(`\nRESULT: ${failed === 0 ? "ALL PASS" : `${failed} FAILED`}`);
  await prisma.$disconnect();
  await pool.end();
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("VERIFY_ERROR", err);
  process.exit(1);
});
