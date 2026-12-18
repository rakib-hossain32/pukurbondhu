import { hashPassword } from "../src/common/security/crypto.js";
import { getPrisma, closePrisma } from "../src/database/prisma-client.js";
import { seedRbacAndCatalog } from "../src/database/seed-rbac.js";
async function main() {
    const prisma = getPrisma();
    await seedRbacAndCatalog(prisma);
    const seedEmail = process.env.SEED_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
    const seedPassword = process.env.SEED_SUPER_ADMIN_PASSWORD;
    if (seedEmail && seedPassword) {
        if (seedPassword.length < 12) {
            throw new Error("SEED_SUPER_ADMIN_PASSWORD must be at least 12 characters.");
        }
        const role = await prisma.adminRole.findUniqueOrThrow({
            where: { code: "SUPER_ADMIN" },
        });
        await prisma.adminAccount.upsert({
            where: { email: seedEmail },
            update: {},
            create: {
                email: seedEmail,
                displayName: "Platform Super Admin",
                passwordHash: hashPassword(seedPassword),
                roleId: role.id,
            },
        });
    }
}
main()
    .catch((err) => {
    console.error(err);
    process.exitCode = 1;
})
    .finally(() => closePrisma());
//# sourceMappingURL=seed.js.map