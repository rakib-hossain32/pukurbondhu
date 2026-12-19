import { PrismaClient } from "../../generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "../../src/common/security/crypto.js";
import { Pool } from "pg";

process.loadEnvFile(".env");

const ADMIN_BASE = process.env.PB_ADMIN_BASE ?? "http://127.0.0.1:3120";
const BACKEND_BASE = process.env.PB_BACKEND_BASE ?? "http://127.0.0.1:4000/api/v1/admin";
const EMAIL = "phase12c-content@pukurbondhu.test";
const PASSWORD = "Phase12cContentPass123!";

type AdminLoginResponse = {
  ok?: boolean;
  requiresMfa?: boolean;
  admin?: { roleCode?: string };
};

type AdminDashboardResponse = {
  ok?: boolean;
  admin?: { permissions?: string[] };
  data?: {
    recentFarms?: unknown[];
    recentFarmsTotal?: number;
    metrics?: { registeredUsers?: number };
  };
};

type BackendLoginResponse = { accessToken?: string };
type BackendErrorResponse = { code?: string };

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  const role = await prisma.adminRole.findUniqueOrThrow({ where: { code: "CONTENT_MANAGER" } });

  await prisma.adminAccount.upsert({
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
  const setCookie = login.headers.get("set-cookie");
  const cookie = setCookie ? setCookie.split(";")[0]! : "";

  // 2) Dashboard payload must skip farm registry (no admin.farms.read)
  const dash = await fetch(`${ADMIN_BASE}/api/admin/dashboard?days=30`, {
    headers: { Cookie: cookie },
  });
  const dj = (await dash.json()) as AdminDashboardResponse;
  const perms: string[] = dj.admin?.permissions ?? [];
  const recentFarms = dj.data?.recentFarms ?? [];
  const recentTotal = dj.data?.recentFarmsTotal ?? -1;
  check("Dashboard loads for CONTENT_MANAGER", dash.status === 200 && dj.ok === true, `http=${dash.status}`);
  check("No admin.farms.read permission", !perms.includes("admin.farms.read"), `permissions=${perms.join(",")}`);
  check("Recent farms omitted for restricted role", Array.isArray(dj.data?.recentFarms) && recentFarms.length === 0 && recentTotal === 0, `recentFarms=${recentFarms.length} total=${recentTotal}`);
  check("Dashboard metrics still populated", (dj.data?.metrics?.registeredUsers ?? 0) > 0, `registeredUsers=${dj.data?.metrics?.registeredUsers}`);

  // 3) Direct backend token: dashboard allowed, farms directory denied
  const bl = await fetch(`${BACKEND_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const blj = (await bl.json()) as BackendLoginResponse;
  const token = blj.accessToken as string;
  const farms = await fetch(`${BACKEND_BASE}/farms`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const farmsJson = (await farms.json()) as BackendErrorResponse;
  check("Backend denies /admin/farms for CONTENT_MANAGER", farms.status === 403 && farmsJson.code === "ADMIN_PERMISSION_DENIED", `http=${farms.status} code=${farmsJson.code}`);
  const overview = await fetch(`${BACKEND_BASE}/dashboard/overview?days=30&tz=Asia/Dhaka`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  check("Backend allows /admin/dashboard/overview", overview.status === 200, `http=${overview.status}`);

  console.log(`\nRESULT: ${failed === 0 ? "ALL PASS" : `${failed} FAILED`}`);
  await prisma.$disconnect();
  await pool.end();
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("VERIFY_ERROR", err);
  process.exit(1);
});
