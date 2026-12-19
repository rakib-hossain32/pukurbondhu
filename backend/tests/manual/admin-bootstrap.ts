import { PrismaClient } from '../../generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { hashPassword } from '../../src/common/security/crypto.js';
process.loadEnvFile('.env');
async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  const role = await prisma.adminRole.findUniqueOrThrow({ where: { code: 'SUPER_ADMIN' } });
  const email = 'phase12c-admin@pukurbondhu.test';
  const password = 'Phase12cTempPass123!';
  await prisma.adminAccount.upsert({
    where: { email },
    update: { passwordHash: hashPassword(password), roleId: role.id, status: 'ACTIVE', failedLoginAttempts: 0, lockedUntil: null },
    create: { email, displayName: 'Phase 12C Verification Admin', passwordHash: hashPassword(password), roleId: role.id },
  });
  const stats = {
    users: await prisma.user.count(), farms: await prisma.farm.count(), ponds: await prisma.pond.count(),
    subs: await prisma.subscription.count(), admins: await prisma.adminAccount.count(),
  };
  console.log('SEEDED', JSON.stringify(stats));
  await prisma.$disconnect(); await pool.end();
}
main();
