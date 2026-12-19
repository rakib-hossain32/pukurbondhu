import {
  AdminRoleCode,
  ContentLifecycleStatus,
  SpeciesCategory,
} from "../../generated/prisma/client.js";
import type { PrismaClient } from "../../generated/prisma/client.js";

export const ADMIN_PERMISSIONS = [
  { code: "platform.dashboard.read", module: "dashboard", description: "Read the permission-filtered platform overview aggregate" },
  { code: "platform.users.read", module: "users", description: "Search mobile users and read masked user summaries" },
  { code: "platform.users.detail.read", module: "users", description: "Read an authorized masked mobile user detail view" },
  { code: "platform.users.verify", module: "users", description: "Record an append-only user verification decision with evidence" },
  { code: "platform.users.suspend", module: "users", description: "Suspend a mobile user account and revoke sessions" },
  { code: "platform.users.restore", module: "users", description: "Reactivate a suspended mobile user account" },
  { code: "platform.users.deletion.review", module: "users", description: "Review and decide account deletion requests" },
  { code: "platform.users.sessions.read", module: "users", description: "List a mobile user's sessions without credential metadata" },
  { code: "platform.users.sessions.revoke", module: "users", description: "Revoke one or all active sessions for a mobile user" },
  { code: "platform.users.activity.read", module: "users", description: "Read user-scoped administrative lifecycle activity" },
  { code: "platform.farms.read", module: "farms", description: "Read the farm registry and non-financial operational metadata" },
  { code: "platform.farms.detail.read", module: "farms", description: "Read an authorized field-filtered farm detail view" },
  { code: "platform.farms.verify", module: "farms", description: "Record an append-only farm verification decision with evidence" },
  { code: "platform.farms.status.manage", module: "farms", description: "Change farm lifecycle status between verified ACTIVE and ARCHIVED states" },
  { code: "platform.farms.members.read", module: "farms", description: "Read masked farm owner and member information" },
  { code: "platform.farms.activity.read", module: "farms", description: "Read farm-scoped platform and mobile activity metadata" },
  { code: "platform.support.inspect", module: "support", description: "Inspect a farm through an approved, ticket-bound support grant" },
  { code: "platform.subscriptions.read", module: "subscriptions", description: "Read subscription plan and status metadata" },
  { code: "platform.subscriptions.manage", module: "subscriptions", description: "Change subscription plan, status, term and entitlement dates" },
  { code: "platform.billing.read", module: "billing", description: "View subscription price and billing amount fields" },
  { code: "platform.billing.analytics.read", module: "billing", description: "Read financial MRR and subscription mix analytics" },
  { code: "platform.plans.manage", module: "billing", description: "Manage the subscription plan catalog, entitlements and pricing history" },
  { code: "platform.billing.invoice.manage", module: "billing", description: "Create and void subscription invoices and billing periods" },
  { code: "platform.billing.payment.record", module: "billing", description: "Record payment attempts and verified subscription payments" },
  { code: "platform.billing.reconcile", module: "billing", description: "Import and resolve provider payment reconciliation events" },
  { code: "platform.billing.refund.request", module: "billing", description: "Request a subscription payment refund" },
  { code: "platform.billing.refund.approve", module: "billing", description: "Independently approve and execute a refund request" },
  { code: "platform.content.read", module: "content", description: "Read species, announcements and notification campaigns" },
  { code: "platform.content.manage", module: "content", description: "Create and update species, announcements and campaigns" },
  { code: "platform.notifications.send", module: "content", description: "Dispatch notification campaigns to mobile users" },
  { code: "platform.support.grant.read", module: "support", description: "Read support access grant requests for a farm" },
  { code: "platform.support.grant.request", module: "support", description: "Request a time-limited support access grant" },
  { code: "platform.support.grant.approve", module: "support", description: "Independently approve a support access grant request" },
  { code: "platform.support.grant.revoke", module: "support", description: "Revoke or deny a support access grant" },
  { code: "platform.support.tickets.read", module: "support", description: "Read farmer support tickets and conversations" },
  { code: "platform.support.tickets.create", module: "support", description: "Create farmer support tickets" },
  { code: "platform.support.tickets.assign", module: "support", description: "Assign support tickets to eligible administrators" },
  { code: "platform.support.tickets.update", module: "support", description: "Update support ticket priority, status and satisfaction" },
  { code: "platform.support.tickets.reply", module: "support", description: "Reply to farmer support tickets" },
  { code: "platform.support.tickets.notes", module: "support", description: "Read and add internal support ticket notes" },
  { code: "platform.monitoring.read", module: "monitoring", description: "Read API, database, sync and integration health metrics" },
  { code: "platform.config.read", module: "configuration", description: "Read feature flags and application configuration" },
  { code: "platform.config.manage", module: "configuration", description: "Change feature flags and application configuration" },
  { code: "platform.staff.read", module: "staff", description: "Read administrative staff accounts and role summaries" },
  { code: "platform.staff.manage", module: "staff", description: "Create, suspend and reactivate administrative staff accounts" },
  { code: "platform.staff.roles.manage", module: "staff", description: "Assign administrative roles within the actor privilege ceiling" },
  { code: "platform.staff.security_events.read", module: "staff", description: "Read the security event feed for authentication, privilege and governance activity" },
  { code: "platform.audit.read", module: "audit-logs", description: "Read immutable administrative audit metadata" },
  { code: "platform.audit.details.read", module: "audit-logs", description: "Read redacted before/after audit detail payloads" },
  { code: "platform.backup.read", module: "backup", description: "Read backup history and verification metadata" },
  { code: "platform.backup.manage", module: "backup", description: "Trigger backup status verification operations" },
] as const;

export const ROLE_PERMISSION_MAP: Record<
  AdminRoleCode,
  { name: string; description: string; requiresMfa: boolean; permissions: string[] }
> = {
  SUPER_ADMIN: {
    name: "Super Administrator",
    description: "Full platform governance across all modules, still bound by object-level and separation checks (MFA required)",
    requiresMfa: true,
    permissions: ADMIN_PERMISSIONS.map((p) => p.code),
  },
  OPERATIONS_ADMIN: {
    name: "Operations Administrator",
    description: "Operational management without financial analytics, staff governance or unrestricted security administration",
    requiresMfa: true,
    permissions: [
      "platform.dashboard.read",
      "platform.users.read",
      "platform.users.detail.read",
      "platform.users.verify",
      "platform.users.suspend",
      "platform.users.restore",
      "platform.users.deletion.review",
      "platform.users.sessions.read",
      "platform.users.sessions.revoke",
      "platform.users.activity.read",
      "platform.farms.read",
      "platform.farms.detail.read",
      "platform.farms.verify",
      "platform.farms.status.manage",
      "platform.farms.members.read",
      "platform.farms.activity.read",
      "platform.support.inspect",
      "platform.support.grant.read",
      "platform.support.grant.request",
      "platform.support.grant.approve",
      "platform.support.grant.revoke",
      "platform.subscriptions.read",
      "platform.support.tickets.read",
      "platform.support.tickets.create",
      "platform.support.tickets.assign",
      "platform.support.tickets.update",
      "platform.support.tickets.reply",
      "platform.support.tickets.notes",
      "platform.monitoring.read",
      "platform.config.read",
      "platform.config.manage",
      "platform.audit.read",
      "platform.backup.read",
    ],
  },
  FINANCE_ADMIN: {
    name: "Finance & Billing Administrator",
    description: "Manages subscriptions, billing plans and financial reporting",
    requiresMfa: true,
    permissions: [
      "platform.dashboard.read",
      "platform.farms.read",
      "platform.farms.detail.read",
      "platform.subscriptions.read",
      "platform.subscriptions.manage",
      "platform.billing.read",
      "platform.billing.analytics.read",
      "platform.plans.manage",
      "platform.billing.invoice.manage",
      "platform.billing.payment.record",
      "platform.billing.reconcile",
      "platform.billing.refund.request",
      "platform.billing.refund.approve",
      "platform.audit.read",
      "platform.backup.read",
    ],
  },
  SUPPORT_AGENT: {
    name: "Customer Support Specialist",
    description: "Handles support tickets and limited user assistance; farm inspection requires an independently approved grant",
    requiresMfa: true,
    permissions: [
      "platform.dashboard.read",
      "platform.users.read",
      "platform.users.detail.read",
      "platform.farms.read",
      "platform.support.inspect",
      "platform.support.tickets.read",
      "platform.support.tickets.create",
      "platform.support.tickets.assign",
      "platform.support.tickets.update",
      "platform.support.tickets.reply",
      "platform.support.tickets.notes",
    ],
  },
  CONTENT_MANAGER: {
    name: "Aquaculture Content Manager",
    description: "Manages species, educational content and approved notification campaigns",
    requiresMfa: true,
    permissions: [
      "platform.dashboard.read",
      "platform.content.read",
      "platform.content.manage",
      "platform.notifications.send",
    ],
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
] as const;

export async function seedRbacAndCatalog(prisma: PrismaClient): Promise<void> {
  const activePermissionCodes = ADMIN_PERMISSIONS.map((permission) => permission.code);
  const permissionByCode = new Map<string, string>();
  for (const perm of ADMIN_PERMISSIONS) {
    const upserted = await prisma.adminPermission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, description: perm.description },
      create: perm,
    });
    permissionByCode.set(upserted.code, upserted.id);
  }

  const stalePermissions = await prisma.adminPermission.findMany({
    where: { code: { notIn: [...activePermissionCodes] } },
    select: { id: true },
  });
  if (stalePermissions.length > 0) {
    const staleIds = stalePermissions.map((permission) => permission.id);
    await prisma.adminRolePermission.deleteMany({
      where: { permissionId: { in: staleIds } },
    });
    await prisma.adminPermission.deleteMany({
      where: { id: { in: staleIds } },
    });
  }

  for (const [roleCode, cfg] of Object.entries(ROLE_PERMISSION_MAP) as Array<
    [AdminRoleCode, (typeof ROLE_PERMISSION_MAP)[AdminRoleCode]]
  >) {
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
        .filter((id): id is string => Boolean(id))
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
        lifecycleState: ContentLifecycleStatus.PUBLISHED,
      },
    });
  }
}
