/**
 * Local Phase 12C verification harness.
 * Boots the real Express app on an in-memory PGlite PostgreSQL instance,
 * seeds realistic data through the public mobile API, and prints an admin
 * session token so the Next.js admin console can be driven end-to-end.
 *
 * Usage: npx tsx tests/manual/dashboard-e2e-harness.ts
 */
// NODE_ENV is set by the caller (e.g. NODE_ENV=test) before module evaluation.
import { TOTP, Secret } from "otpauth";
import { createApp } from "../../src/app.js";
import { hashPassword } from "../../src/common/security/crypto.js";
import { createTestPostgreSqlDatabase } from "../../src/database/migrator.js";
import { seedRbacAndCatalog } from "../../src/database/seed-rbac.js";
import { setTestOtpSink } from "../../src/modules/auth/auth.routes.js";
import { logger } from "../../src/common/logging/logger.js";

function silenceHttpLogs(): void {
  const loggerAny = logger as unknown as { info: (...args: unknown[]) => void };
  loggerAny.info = () => undefined;
}

type HarnessJson = {
  challengeId?: string;
  accessToken?: string;
  sessionId?: string;
  challengeToken?: string;
  secretBase32?: string;
  user?: { id: string };
  farm?: { id: string };
};

async function postJson(
  base: string,
  path: string,
  body: unknown,
  token?: string
): Promise<{ status: number; json: HarnessJson }> {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as HarnessJson;
  return { status: res.status, json };
}

async function main() {
  silenceHttpLogs();

  const db = await createTestPostgreSqlDatabase();
  await seedRbacAndCatalog(db.prisma);
  const app = createApp();

  const server = await new Promise<import("node:http").Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const base = `http://127.0.0.1:${port}`;

  // --- Seed mobile users and activity through the real API ------------------
  type Seeded = { phone: string; accessToken: string; userId: string };
  const farmers: Seeded[] = [];
  for (let i = 1; i <= 6; i += 1) {
    const phone = `+88017330000${String(i).padStart(2, "0")}`;
    let capturedOtp = "";
    setTestOtpSink((_phone, code) => {
      capturedOtp = code;
    });
    const otp = await postJson(base, "/api/v1/auth/request-otp", {
      phone,
      purpose: "LOGIN",
    });
    if (otp.status !== 200) {
      throw new Error(`request-otp failed: ${JSON.stringify(otp.json)}`);
    }
    setTestOtpSink(null);
    const verify = await postJson(base, "/api/v1/auth/verify-otp", {
      challengeId: otp.json.challengeId,
      phone,
      code: capturedOtp,
      deviceId: `harness-device-${i}`,
      displayNameBn: `খামারি ${i}`,
      displayNameEn: `Farmer ${i}`,
    });
    if (verify.status !== 200) throw new Error(`verify-otp failed: ${JSON.stringify(verify.json)}`);
    farmers.push({
      phone,
      accessToken: verify.json.accessToken!,
      userId: verify.json.user!.id,
    });
  }

  const farmIds: string[] = [];
  const districts = ["ঢাকা", "বগুড়া", "ময়মনসিংহ", "রাজশাহী", "যশোর", "কুমিল্লা"];
  for (let i = 0; i < farmers.length; i += 1) {
    const farmer = farmers[i]!;
    const farm = await postJson(
      base,
      "/api/v1/farms",
      {
        nameBn: `টেস্ট খামার ${i + 1}`,
        nameEn: `Test Farm ${i + 1}`,
        districtBn: districts[i]!,
        upazilaBn: "সদর",
      },
      farmer.accessToken
    );
    if (farm.status !== 201) throw new Error(`farm create failed: ${JSON.stringify(farm.json)}`);
    const farmId = farm.json.farm!.id;
    farmIds.push(farmId);

    const pondCount = (i % 3) + 1;
    for (let p = 1; p <= pondCount; p += 1) {
      const pond = await postJson(
        base,
        `/api/v1/farms/${farmId}/ponds`,
        {
          nameBn: `পুকুর ${p}`,
          nameEn: `Pond ${p}`,
          areaValue: 10 + p * 5,
          areaUnit: "DECIMAL",
        },
        farmer.accessToken
      );
      if (pond.status !== 201) throw new Error(`pond create failed: ${JSON.stringify(pond.json)}`);
    }
  }

  // Upgrade three subscriptions to ACTIVE PAID so MRR is non-zero
  const plans: Array<{ index: number; plan: string; price: number }> = [
    { index: 0, plan: "PRO", price: 299 },
    { index: 1, plan: "PRO", price: 299 },
    { index: 2, plan: "STANDARD", price: 149 },
  ];
  for (const plan of plans) {
    await db.prisma.subscription.update({
      where: { farmId: farmIds[plan.index]! },
      data: { plan: plan.plan as never, status: "ACTIVE", monthlyPriceBdt: plan.price },
    });
  }

  // Daily activity activity: set lastActiveAt for two users (DAU/MAU)
  await db.prisma.user.updateMany({
    where: { id: { in: [farmers[0]!.userId, farmers[1]!.userId, farmers[2]!.userId] } },
    data: { lastActiveAt: new Date() },
  });

  // --- Create SUPER_ADMIN with MFA enrolled so the Next.js login flow works ---
  const role = await db.prisma.adminRole.findUniqueOrThrow({ where: { code: "SUPER_ADMIN" } });
  const adminEmail = "ops-admin@pukurbondhu.app";
  const adminPassword = "HarnessPassword123!";
  const adminAccount = await db.prisma.adminAccount.create({
    data: {
      email: adminEmail,
      displayName: "Harness Super Admin",
      passwordHash: hashPassword(adminPassword),
      roleId: role.id,
    },
  });

  const login = await postJson(base, "/api/v1/admin/auth/login", {
    email: adminEmail,
    password: adminPassword,
  });
  const challenge = login.json.challengeToken as string;
  const enroll = await postJson(
    base,
    "/api/v1/admin/auth/mfa/enroll",
    {},
    challenge
  );
  const totp = new TOTP({
    issuer: "PukurBondhu Admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(enroll.json.secretBase32 as string),
  });
  const verify = await postJson(
    base,
    "/api/v1/admin/auth/mfa/verify",
    { code: totp.generate() },
    challenge
  );
  if (verify.status !== 200) throw new Error(`MFA verify failed: ${JSON.stringify(verify.json)}`);

  // Plain session cookie expected by the Next.js server route (write via helper shape)
  const sessionCookieValue = encodeURIComponent(
    JSON.stringify({
      accessToken: verify.json.accessToken,
      sessionId: verify.json.sessionId,
      expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString(),
    })
  );

  const summary = {
    base,
    adminEmail,
    adminPassword,
    adminId: adminAccount.id,
    sessionCookie: `pb_admin_session=${sessionCookieValue}`,
    seeded: {
      farmers: farmers.length,
      farms: farmIds.length,
      ponds: await db.prisma.pond.count(),
      activeSubscriptions: await db.prisma.subscription.count({ where: { status: "ACTIVE" } }),
      trialSubscriptions: await db.prisma.subscription.count({ where: { status: "TRIALING" } }),
      activeMrr: (await db.prisma.subscription.findMany({ where: { status: "ACTIVE" } })).reduce(
        (sum: number, s: { monthlyPriceBdt: unknown }) => sum + Number(s.monthlyPriceBdt),
        0
      ),
    },
  };

  process.stdout.write(`HARNESS_READY ${JSON.stringify(summary)}\n`);

  // Keep running until stdin closes or process is killed
  const shutdown = async () => {
    server.close();
    await db.cleanup();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
  process.stdin.on("end", () => void shutdown());
  process.stdin.resume();
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
