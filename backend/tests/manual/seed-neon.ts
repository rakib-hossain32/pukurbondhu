import { PrismaClient } from '../../generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
process.loadEnvFile('.env');

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  // Dev OTP test-mode capture: the server is running with NODE_ENV=test so OTPs are
  // only delivered via in-process test sink (not available cross-process).
  // Therefore create the mobile users directly (same fields verify-otp would create).
  const farmers: Array<{ id: string; phone: string; name: string; district: string }> = [
    { id: 'c0000000-0000-4000-8000-000000000001', phone: '+8801755000001', name: 'রহমান ফিশ ফার্ম', district: 'ঢাকা' },
    { id: 'c0000000-0000-4000-8000-000000000002', phone: '+8801755000002', name: 'ব্রহ্মপুত্র হ্যাচারি', district: 'বগুড়া' },
    { id: 'c0000000-0000-4000-8000-000000000003', phone: '+8801755000003', name: 'পদ্মা ফিশারিজ', district: 'ময়মনসিংহ' },
    { id: 'c0000000-0000-4000-8000-000000000004', phone: '+8801755000004', name: 'মেঘনা হ্যাচারি', district: 'রাজশাহী' },
    { id: 'c0000000-0000-4000-8000-000000000005', phone: '+8801755000005', name: 'যমুনা মৎস্য', district: 'যশোর' },
    { id: 'c0000000-0000-4000-8000-000000000006', phone: '+8801755000006', name: 'কুমিল্লা ফিশ', district: 'কুমিল্লা' },
  ];

  for (const f of farmers) {
    await prisma.user.upsert({
      where: { id: f.id },
      update: {},
      create: { id: f.id, phone: f.phone, displayNameBn: f.name, displayNameEn: f.name, activeRole: 'OWNER', status: 'ACTIVE' },
    });
  }

  // Create farms/ponds/subscriptions via Prisma (same shapes as API)
  const farmIds: string[] = [];
  for (let i = 0; i < farmers.length; i += 1) {
    const f = farmers[i]!;
    const farmId = `d0000000-0000-4000-8000-00000000000${i + 1}`;
    farmIds.push(farmId);
    await prisma.farm.upsert({
      where: { id: farmId },
      update: {},
      create: { id: farmId, ownerUserId: f.id, nameBn: f.name, nameEn: f.name, districtBn: f.district, upazilaBn: 'সদর' },
    });
    const pondCount = (i % 3) + 1;
    for (let p = 1; p <= pondCount; p += 1) {
      const pondId = `e0000000-0000-4000-8000-${String((i + 1) * 10 + p).padStart(12, '0')}`;
      await prisma.pond.upsert({
        where: { id: pondId },
        update: {},
        create: { id: pondId, farmId, nameBn: `পুকুর ${p}`, nameEn: `Pond ${p}`, areaValue: 15 + p * 5, areaDecimal: 15 + p * 5 },
      });
    }
    await prisma.subscription.upsert({
      where: { farmId },
      update: {},
      create: { farmId },
    });
  }

  // Three paid subscriptions
  await prisma.subscription.update({ where: { farmId: farmIds[0]! }, data: { plan: 'PRO', status: 'ACTIVE', monthlyPriceBdt: 299 } });
  await prisma.subscription.update({ where: { farmId: farmIds[1]! }, data: { plan: 'PRO', status: 'ACTIVE', monthlyPriceBdt: 299 } });
  await prisma.subscription.update({ where: { farmId: farmIds[2]! }, data: { plan: 'STANDARD', status: 'ACTIVE', monthlyPriceBdt: 149 } });

  // DAU/MAU
  await prisma.user.updateMany({ where: { id: { in: farmers.slice(0, 3).map((x) => x.id) } }, data: { lastActiveAt: new Date() } });

  const stats = {
    users: await prisma.user.count(), farms: await prisma.farm.count(), ponds: await prisma.pond.count(),
    activeSubs: await prisma.subscription.count({ where: { status: 'ACTIVE' } }),
    trialSubs: await prisma.subscription.count({ where: { status: 'TRIALING' } }),
  };
  console.log('SEEDED_NEON', JSON.stringify(stats));
  await prisma.$disconnect(); await pool.end();
}
main();

