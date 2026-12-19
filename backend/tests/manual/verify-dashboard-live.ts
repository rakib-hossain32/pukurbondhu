import { PrismaClient } from "../../generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { TOTP, Secret } from "otpauth";
import { Pool } from "pg";
import { resolveDateWindow } from "../../src/modules/admin/dashboard/validations/dashboard.validation.js";

process.loadEnvFile(".env");

const ADMIN_BASE = process.env.PB_ADMIN_BASE ?? "http://127.0.0.1:3120";

type DashboardData = {
  rangeDays: number;
  metrics: {
    registeredUsers: number;
    activeFarms: number;
    registeredPonds: number;
    activeCultureCycles: number;
    activeSubscriptions: number;
    trialSubscriptions: number;
    dailyActiveUsers: number;
    monthlyActiveUsers: number;
    newRegistrations: number;
    failedSyncCount: number;
    apiErrorRatePct: number | null;
    apiSampleCount: number;
  };
  subscription: {
    totalSubscriptions: number;
    activeMrrBdt: number;
    currency: string;
    byPlan: Record<string, number>;
    byStatus: Record<string, number>;
  };
  farmByDistrict: Array<{ district: string; count: number }>;
  userAnalytics: Array<{ date: string; registrations: number; activeSessions: number }>;
  recentFarmsTotal: number;
  activities: Array<{ id: string }>;
  health: {
    database: { status: string; latencyMs: number };
    api: { sampleCount: number; errorRatePct: number | null; avgLatencyMs: number | null };
    sync: { failedCount: number; conflictCount: number };
    backups: { status: string; lastBackupAt: string | null };
    externalProviders: {
      crashFreeSessions: { status: string };
      androidAnr: { status: string };
      cloudBackup: { status: string };
    };
  };
};

function need(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

async function adminCookie(): Promise<string> {
  const login = await fetch(`${ADMIN_BASE}/api/admin/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: need("PB_ADMIN_EMAIL"),
      password: need("PB_ADMIN_PASSWORD"),
    }),
  });
  const loginJson = (await login.json()) as {
    ok?: boolean;
    requiresMfa?: boolean;
    challengeToken?: string;
  };
  if (!login.ok || !loginJson.ok) {
    throw new Error(`Admin login failed: HTTP ${login.status}`);
  }
  if (!loginJson.requiresMfa) {
    const cookie = login.headers.get("set-cookie");
    if (!cookie) throw new Error("Login succeeded without a session cookie.");
    return cookie.split(";")[0]!;
  }
  const totp = new TOTP({
    issuer: "PukurBondhu Admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(need("PB_ADMIN_TOTP_SECRET")),
  });
  const verify = await fetch(`${ADMIN_BASE}/api/admin/auth/mfa/verify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-mfa-challenge-token": loginJson.challengeToken ?? "",
    },
    body: JSON.stringify({ code: totp.generate() }),
  });
  const verifyJson = (await verify.json()) as { ok?: boolean };
  if (!verify.ok || !verifyJson.ok) {
    throw new Error(`Admin MFA verify failed: HTTP ${verify.status}`);
  }
  const cookie = verify.headers.get("set-cookie");
  if (!cookie) throw new Error("MFA verify succeeded without a session cookie.");
  return cookie.split(";")[0]!;
}

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  const cookie = await adminCookie();

  const getDashboard = async (days: number) => {
    const res = await fetch(`${ADMIN_BASE}/api/admin/dashboard?days=${days}`, {
      headers: { Cookie: cookie },
    });
    const json = (await res.json()) as { ok?: boolean; data?: DashboardData };
    if (res.status !== 200 || !json.ok || !json.data) {
      throw new Error(`Dashboard ${days}d failed: HTTP ${res.status} ${JSON.stringify(json)}`);
    }
    return json.data;
  };

  const d30 = await getDashboard(30);
  const d7 = await getDashboard(7);
  const d90 = await getDashboard(90);

  const now = Date.now();
  const dayAgo = new Date(now - 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);
  const win30 = resolveDateWindow({ days: 30, tz: "Asia/Dhaka" });
  const win7 = resolveDateWindow({ days: 7, tz: "Asia/Dhaka" });

  const activeSubs = await prisma.subscription.findMany({
    where: { status: "ACTIVE" },
    select: { monthlyPriceBdt: true },
  });
  const activeMrrBdt = Number(
    activeSubs.reduce((sum, s) => sum + Number(s.monthlyPriceBdt), 0).toFixed(2)
  );

  const db = {
    registeredUsers: await prisma.user.count({ where: { status: { not: "DELETED" } } }),
    activeFarms: await prisma.farm.count({ where: { status: "ACTIVE" } }),
    registeredPonds: await prisma.pond.count({ where: { status: "ACTIVE" } }),
    activeCultureCycles: await prisma.cultureCycle.count({ where: { status: "ACTIVE" } }),
    activeSubscriptions: await prisma.subscription.count({ where: { status: "ACTIVE" } }),
    trialSubscriptions: await prisma.subscription.count({ where: { status: "TRIALING" } }),
    dailyActiveUsers: await prisma.user.count({
      where: { status: "ACTIVE", lastActiveAt: { gte: dayAgo } },
    }),
    monthlyActiveUsers: await prisma.user.count({
      where: { status: "ACTIVE", lastActiveAt: { gte: thirtyDaysAgo } },
    }),
    newRegistrations: await prisma.user.count({
      where: { createdAt: { gte: win30.from, lte: win30.to } },
    }),
  };

  const rows: Array<[string, unknown, unknown, boolean]> = [
    ["Registered Users", d30.metrics.registeredUsers, db.registeredUsers, d30.metrics.registeredUsers === db.registeredUsers],
    ["Active Users (24h)", d30.metrics.dailyActiveUsers, db.dailyActiveUsers, d30.metrics.dailyActiveUsers === db.dailyActiveUsers],
    ["Active Farms", d30.metrics.activeFarms, db.activeFarms, d30.metrics.activeFarms === db.activeFarms],
    ["Total Ponds", d30.metrics.registeredPonds, db.registeredPonds, d30.metrics.registeredPonds === db.registeredPonds],
    ["Active Subscriptions", d30.metrics.activeSubscriptions, db.activeSubscriptions, d30.metrics.activeSubscriptions === db.activeSubscriptions],
    ["New Registrations (30d)", d30.metrics.newRegistrations, db.newRegistrations, d30.metrics.newRegistrations === db.newRegistrations],
    ["Monthly Active Users", d30.metrics.monthlyActiveUsers, db.monthlyActiveUsers, d30.metrics.monthlyActiveUsers === db.monthlyActiveUsers],
    ["Monthly Recurring Revenue", d30.subscription.activeMrrBdt, activeMrrBdt, d30.subscription.activeMrrBdt === activeMrrBdt],
    ["Active Culture Cycles", d30.metrics.activeCultureCycles, db.activeCultureCycles, d30.metrics.activeCultureCycles === db.activeCultureCycles],
    ["Trial Subscriptions", d30.metrics.trialSubscriptions, db.trialSubscriptions, d30.metrics.trialSubscriptions === db.trialSubscriptions],
  ];

  console.log("=== KPI CROSS-CHECK (dashboard 30d vs direct DB) ===");
  let failed = 0;
  for (const [label, apiValue, dbValue, ok] of rows) {
    if (!ok) failed += 1;
    console.log(`${ok ? "PASS" : "FAIL"} | ${label} | api=${apiValue} | db=${dbValue}`);
  }

  const subPlan = await prisma.subscription.groupBy({ by: ["plan"], _count: { _all: true } });
  const subStatus = await prisma.subscription.groupBy({ by: ["status"], _count: { _all: true } });
  const byPlanDb = Object.fromEntries(subPlan.map((r) => [r.plan, r._count._all]));
  const byStatusDb = Object.fromEntries(subStatus.map((r) => [r.status, r._count._all]));
  const stable = (o: Record<string, number>) =>
    JSON.stringify(Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b))));
  const planOk = stable(d30.subscription.byPlan) === stable(byPlanDb);
  const statusOk = stable(d30.subscription.byStatus) === stable(byStatusDb);
  if (!planOk) failed += 1;
  if (!statusOk) failed += 1;
  console.log(`${planOk ? "PASS" : "FAIL"} | Subscription byPlan | api=${JSON.stringify(d30.subscription.byPlan)} | db=${JSON.stringify(byPlanDb)}`);
  console.log(`${statusOk ? "PASS" : "FAIL"} | Subscription byStatus | api=${JSON.stringify(d30.subscription.byStatus)} | db=${JSON.stringify(byStatusDb)}`);

  const districtRows = await prisma.farm.groupBy({
    by: ["districtBn"],
    where: { status: "ACTIVE" },
    _count: { _all: true },
  });
  const byDistrictDb = districtRows
    .map((r) => ({ district: r.districtBn, count: r._count._all }))
    .sort((a, b) => a.district.localeCompare(b.district));
  const byDistrictApi = [...d30.farmByDistrict].sort((a, b) => a.district.localeCompare(b.district));
  const districtOk = JSON.stringify(byDistrictApi) === JSON.stringify(byDistrictDb);
  if (!districtOk) failed += 1;
  console.log(`${districtOk ? "PASS" : "FAIL"} | Farm byDistrict | api=${JSON.stringify(byDistrictApi)} | db=${JSON.stringify(byDistrictDb)}`);

  const farmTotalDb = await prisma.farm.count();
  const farmTotalOk = d30.recentFarmsTotal === farmTotalDb;
  if (!farmTotalOk) failed += 1;
  console.log(`${farmTotalOk ? "PASS" : "FAIL"} | Recent farms total | api=${d30.recentFarmsTotal} | db=${farmTotalDb}`);

  const healthFail = await prisma.syncOperation.count({ where: { status: "FAILED" } });
  const healthConflict = await prisma.syncOperation.count({ where: { status: "CONFLICT" } });
  const syncOk = d30.health.sync.failedCount === healthFail && d30.health.sync.conflictCount === healthConflict;
  if (!syncOk) failed += 1;
  console.log(`${syncOk ? "PASS" : "FAIL"} | Sync failed/conflict | api=${d30.health.sync.failedCount}/${d30.health.sync.conflictCount} | db=${healthFail}/${healthConflict}`);

  const latestAudit = await prisma.adminAuditLog.findFirst({ orderBy: { createdAt: "desc" } });
  const activityOk = d30.activities.length > 0 && d30.activities[0]?.id === latestAudit?.id;
  if (!activityOk) failed += 1;
  console.log(`${activityOk ? "PASS" : "FAIL"} | Recent activities newest id | api=${d30.activities[0]?.id} | db=${latestAudit?.id}`);

  const healthFieldOk =
    d30.health.database.status === "HEALTHY" &&
    d30.health.api.sampleCount > 0 &&
    d30.health.externalProviders.crashFreeSessions.status === "NOT_CONFIGURED" &&
    d30.health.externalProviders.androidAnr.status === "NOT_CONFIGURED";
  if (!healthFieldOk) failed += 1;
  console.log(`${healthFieldOk ? "PASS" : "FAIL"} | System health live fields | db=${d30.health.database.status} apiSamples=${d30.health.api.sampleCount} errorRate=${d30.health.api.errorRatePct} avgLatency=${d30.health.api.avgLatencyMs}ms`);

  const rangeOk =
    d7.rangeDays === 7 &&
    d90.rangeDays === 90 &&
    d30.rangeDays === 30 &&
    d7.metrics.registeredUsers === d30.metrics.registeredUsers &&
    d7.metrics.activeFarms === d30.metrics.activeFarms;
  if (!rangeOk) failed += 1;
  console.log(`${rangeOk ? "PASS" : "FAIL"} | Date range filter (7/30/90) | rangeDays=${d7.rangeDays}/${d30.rangeDays}/${d90.rangeDays}`);

  const win7Regs = await prisma.user.count({
    where: { createdAt: { gte: win7.from, lte: win7.to } },
  });
  const rangeCountOk = d7.metrics.newRegistrations === win7Regs;
  if (!rangeCountOk) failed += 1;
  console.log(`${rangeCountOk ? "PASS" : "FAIL"} | New registrations in 7d window | api=${d7.metrics.newRegistrations} | db=${win7Regs}`);

  const series7Ok = d7.userAnalytics.every((p) => {
    const t = Date.parse(`${p.date}T00:00:00Z`);
    return t >= Date.parse(`${win7.from.toISOString().slice(0, 10)}T00:00:00Z`) && t <= Date.parse(`${win7.to.toISOString().slice(0, 10)}T00:00:00Z`) + 24 * 60 * 60 * 1000;
  });
  if (!series7Ok) failed += 1;
  console.log(`${series7Ok ? "PASS" : "FAIL"} | 7d userAnalytics series inside window | points=${d7.userAnalytics.length}`);

  console.log(`\nRESULT: ${failed === 0 ? "ALL PASS" : `${failed} FAILED`}`);
  await prisma.$disconnect();
  await pool.end();
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("VERIFY_ERROR", err);
  process.exit(1);
});
