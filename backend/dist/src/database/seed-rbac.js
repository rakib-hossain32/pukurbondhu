import { SpeciesCategory } from "../../generated/prisma/client.js";
export const ADMIN_PERMISSIONS = [
    { code: "admin.dashboard.read", module: "dashboard", description: "Read overview analytics and health metrics" },
    { code: "admin.users.read", module: "users", description: "Search mobile users and deletion requests (masked PII)" },
    { code: "admin.users.manage", module: "users", description: "Suspend, reactivate, and review account deletions" },
    { code: "admin.farms.read", module: "farms", description: "Read farm registry statistics and non-financial metadata" },
    { code: "admin.farms.support_inspect", module: "farms", description: "Reason-gated time-limited support inspection of farm data" },
    { code: "admin.subscriptions.read", module: "subscriptions", description: "Read farm subscriptions and tier summaries" },
    { code: "admin.subscriptions.manage", module: "subscriptions", description: "Update farm plans and entitlements" },
    { code: "admin.content.manage", module: "content", description: "Manage species catalog, guides, announcements & campaigns" },
    { code: "admin.support.manage", module: "support", description: "Manage farmer support tickets, replies & assignments" },
    { code: "admin.monitoring.read", module: "monitoring", description: "Inspect API metrics, sync queues, DB health & storage" },
    { code: "admin.config.manage", module: "configuration", description: "Manage feature flags and app configuration" },
    { code: "admin.staff.manage", module: "staff", description: "Manage internal admin accounts, roles & permissions" },
    { code: "admin.audit.read", module: "audit-logs", description: "Search immutable administrative audit logs" },
    { code: "admin.backup.read", module: "backup", description: "View backup history and verification metadata" },
    { code: "admin.backup.manage", module: "backup", description: "Trigger verified backup operations and retention settings" },
];
export const ROLE_PERMISSION_MAP = {
    SUPER_ADMIN: {
        name: "Super Administrator",
        description: "Full platform governance across all modules (MFA required)",
        requiresMfa: true,
        permissions: ADMIN_PERMISSIONS.map((p) => p.code),
    },
    OPERATIONS_ADMIN: {
        name: "Operations Administrator",
        description: "Manages farm onboarding, users, monitoring, config and support oversight",
        requiresMfa: true,
        permissions: [
            "admin.dashboard.read",
            "admin.users.read",
            "admin.users.manage",
            "admin.farms.read",
            "admin.farms.support_inspect",
            "admin.subscriptions.read",
            "admin.support.manage",
            "admin.monitoring.read",
            "admin.config.manage",
            "admin.audit.read",
            "admin.backup.read",
        ],
    },
    FINANCE_ADMIN: {
        name: "Finance & Billing Administrator",
        description: "Manages subscriptions, billing plans, financial telemetry & backups",
        requiresMfa: true,
        permissions: [
            "admin.dashboard.read",
            "admin.farms.read",
            "admin.subscriptions.read",
            "admin.subscriptions.manage",
            "admin.monitoring.read",
            "admin.audit.read",
            "admin.backup.read",
        ],
    },
    SUPPORT_AGENT: {
        name: "Customer Support Specialist",
        description: "Handles support tickets with reason-gated access only to approved farms (MFA required)",
        requiresMfa: true,
        permissions: [
            "admin.dashboard.read",
            "admin.users.read",
            "admin.farms.read",
            "admin.farms.support_inspect",
            "admin.support.manage",
        ],
    },
    CONTENT_MANAGER: {
        name: "Aquaculture Content Manager",
        description: "Publishes curated fish species, non-diagnostic guides & announcements (MFA required)",
        requiresMfa: true,
        permissions: ["admin.dashboard.read", "admin.content.manage"],
    },
};
export const DEFAULT_SPECIES_CATALOG = [
    {
        code: "PANGAS",
        nameBn: "পাঙ্গাস",
        nameEn: "Pangas",
        scientificName: "Pangasianodon hypophthalmus",
        category: SpeciesCategory.CATFISH,
        referencePhMin: 6.5,
        referencePhMax: 8.5,
        referenceDoMinMgL: 4.5,
        advisoryNotesBn: "তথ্যসূত্র মাত্র: নিয়মিত পানির অক্সিজেন ও অ্যামোনিয়া পর্যবেক্ষণ করুন।",
    },
    {
        code: "RUI",
        nameBn: "রুই",
        nameEn: "Rui (Rohu)",
        scientificName: "Labeo rohita",
        category: SpeciesCategory.CARP,
        referencePhMin: 6.8,
        referencePhMax: 8.5,
        referenceDoMinMgL: 5.0,
        advisoryNotesBn: "তথ্যসূত্র মাত্র: মিশ্র কার্প চাষে মধ্যস্তরের খাদ্য ব্যবস্থাপনা অনুসরণ করুন।",
    },
    {
        code: "CATLA",
        nameBn: "কাতলা",
        nameEn: "Catla",
        scientificName: "Catla catla",
        category: SpeciesCategory.CARP,
        referencePhMin: 6.8,
        referencePhMax: 8.5,
        referenceDoMinMgL: 5.0,
        advisoryNotesBn: "তথ্যসূত্র মাত্র: উপরিভাগের প্রাকৃতিক প্লাঙ্কটন ও অক্সিজেন পর্যবেক্ষণ করুন।",
    },
    {
        code: "TILAPIA",
        nameBn: "তেলাপিয়া",
        nameEn: "Monosex Tilapia",
        scientificName: "Oreochromis niloticus",
        category: SpeciesCategory.TILAPIA,
        referencePhMin: 6.5,
        referencePhMax: 8.5,
        referenceDoMinMgL: 4.5,
        advisoryNotesBn: "তথ্যসূত্র মাত্র: খাদ্য প্রয়োগের আগে পানির তাপমাত্রা ও অক্সিজেন যাচাই করুন।",
    },
];
export async function seedRbacAndCatalog(prisma) {
    const permissionByCode = new Map();
    for (const perm of ADMIN_PERMISSIONS) {
        const upserted = await prisma.adminPermission.upsert({
            where: { code: perm.code },
            update: { module: perm.module, description: perm.description },
            create: perm,
        });
        permissionByCode.set(upserted.code, upserted.id);
    }
    for (const [roleCode, cfg] of Object.entries(ROLE_PERMISSION_MAP)) {
        const role = await prisma.adminRole.upsert({
            where: { code: roleCode },
            update: {
                name: cfg.name,
                description: cfg.description,
                requiresMfa: cfg.requiresMfa,
            },
            create: {
                code: roleCode,
                name: cfg.name,
                description: cfg.description,
                requiresMfa: cfg.requiresMfa,
            },
        });
        await prisma.adminRolePermission.deleteMany({
            where: { roleId: role.id },
        });
        await prisma.adminRolePermission.createMany({
            data: cfg.permissions
                .map((code) => permissionByCode.get(code))
                .filter((id) => Boolean(id))
                .map((permissionId) => ({ roleId: role.id, permissionId })),
            skipDuplicates: true,
        });
    }
    for (const sp of DEFAULT_SPECIES_CATALOG) {
        await prisma.species.upsert({
            where: { code: sp.code },
            update: {},
            create: {
                code: sp.code,
                nameBn: sp.nameBn,
                nameEn: sp.nameEn,
                scientificName: sp.scientificName,
                category: sp.category,
                referencePhMin: sp.referencePhMin,
                referencePhMax: sp.referencePhMax,
                referenceDoMinMgL: sp.referenceDoMinMgL,
                advisoryNotesBn: sp.advisoryNotesBn,
            },
        });
    }
}
//# sourceMappingURL=seed-rbac.js.map