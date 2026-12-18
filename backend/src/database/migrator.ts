import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";
import { PrismaClient } from "../../generated/prisma/client.js";
import { setPrismaClient } from "./prisma-client.js";

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(CURRENT_DIR, "../../prisma/migrations");

function stripBom(content: string): string {
  return content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
}

/**
 * Applies all ordered Prisma SQL migration files onto an isolated PostgreSQL instance
 * (`@electric-sql/pglite`) for faithful PostgreSQL verification without mocking ORM/SQL.
 */
export async function applyMigrationsToPglite(pglite: PGlite): Promise<string[]> {
  const entries = fs
    .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const applied: string[] = [];
  for (const dirName of entries) {
    const sqlPath = path.join(MIGRATIONS_DIR, dirName, "migration.sql");
    if (!fs.existsSync(sqlPath)) {
      continue;
    }
    const sql = stripBom(fs.readFileSync(sqlPath, "utf8"));
    await pglite.exec(sql);
    applied.push(dirName);
  }
  return applied;
}

export async function createTestPostgreSqlDatabase(): Promise<{
  pglite: PGlite;
  prisma: PrismaClient;
  appliedMigrations: string[];
  cleanup: () => Promise<void>;
}> {
  const pglite = new PGlite();
  const appliedMigrations = await applyMigrationsToPglite(pglite);
  const adapter = new PrismaPGlite(pglite);
  const prisma = new PrismaClient({ adapter });
  setPrismaClient(prisma);

  return {
    pglite,
    prisma,
    appliedMigrations,
    cleanup: async () => {
      setPrismaClient(null);
      await prisma.$disconnect();
      await pglite.close();
    },
  };
}
