import { defineConfig } from "prisma/config";
// Load local .env safely if present on Node 22+ without failing in clean CI
try {
    process.loadEnvFile?.();
}
catch {
    // Ignore missing .env during schema generation/validation
}
export default defineConfig({
    schema: "prisma/schema.prisma",
    migrations: {
        path: "prisma/migrations",
    },
    datasource: {
        url: process.env["DATABASE_URL"] ??
            "postgresql://postgres:placeholder@localhost:5432/pukurbondhu?schema=public",
    },
});
//# sourceMappingURL=prisma7.config.js.map