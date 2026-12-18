import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../../generated/prisma/client.js";
import { env } from "../config/env.js";
let activePrismaClient = null;
let pgPool = null;
export function setPrismaClient(client) {
    activePrismaClient = client;
}
export function getPrisma() {
    if (activePrismaClient) {
        return activePrismaClient;
    }
    if (!env.databaseUrl) {
        throw new Error("DATABASE_URL is not configured. Provide PostgreSQL connection string or initialize test PGlite client.");
    }
    pgPool = new Pool({ connectionString: env.databaseUrl });
    const adapter = new PrismaPg(pgPool);
    activePrismaClient = new PrismaClient({ adapter });
    return activePrismaClient;
}
export async function closePrisma() {
    if (activePrismaClient) {
        await activePrismaClient.$disconnect();
        activePrismaClient = null;
    }
    if (pgPool) {
        await pgPool.end();
        pgPool = null;
    }
}
//# sourceMappingURL=prisma-client.js.map