import { PrismaClient } from '../../generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
process.loadEnvFile('.env');
async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  console.log(JSON.stringify({
    users: await prisma.user.count(),
    farms: await prisma.farm.count(),
    ponds: await prisma.pond.count(),
    cycles: await prisma.cultureCycle.count(),
    subs: await prisma.subscription.count(),
    adminSessions: await prisma.adminSession.count(),
    auditLogs: await prisma.adminAuditLog.count(),
    apiMetrics: await prisma.apiRequestMetricLog.count(),
  }));
  await prisma.$disconnect(); await pool.end();
}
main();
