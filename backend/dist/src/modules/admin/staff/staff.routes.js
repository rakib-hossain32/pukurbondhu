import { Router } from "express";
import { z } from "zod";
import { ForbiddenError, NotFoundError } from "../../../common/errors/app-error.js";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { hashPassword } from "../../../common/security/crypto.js";
import { validateBody } from "../../../common/validation/validate.js";
import { getUuidParam } from "../../../common/validation/params.js";
import { getPrisma } from "../../../database/prisma-client.js";
import { writeAdminAuditLog } from "../audit-logs/audit-writer.js";
const CreateStaffSchema = z.object({
    email: z.string().email(),
    displayName: z.string().min(2).max(100),
    password: z.string().min(12, "Admin password must be at least 12 characters."),
    roleCode: z.enum([
        "SUPER_ADMIN",
        "OPERATIONS_ADMIN",
        "SUPPORT_AGENT",
        "CONTENT_MANAGER",
        "FINANCE_ADMIN",
    ]),
    reason: z.string().min(4).max(300),
});
const UpdateStaffRoleSchema = z.object({
    roleCode: z.enum([
        "SUPER_ADMIN",
        "OPERATIONS_ADMIN",
        "SUPPORT_AGENT",
        "CONTENT_MANAGER",
        "FINANCE_ADMIN",
    ]),
    reason: z.string().min(4).max(300),
});
export function createAdminStaffRouter() {
    const router = Router();
    router.use(requireAdminAuth);
    router.use(requireAdminPermission("admin.staff.manage"));
    router.get("/", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const staff = await prisma.adminAccount.findMany({
                select: {
                    id: true,
                    email: true,
                    displayName: true,
                    status: true,
                    lastLoginAt: true,
                    createdAt: true,
                    role: { select: { code: true, name: true, requiresMfa: true } },
                    mfa: { select: { isEnabled: true, verifiedAt: true } },
                },
                orderBy: { createdAt: "asc" },
            });
            res.status(200).json({ staff, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/roles", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const roles = await prisma.adminRole.findMany({
                include: {
                    permissions: { include: { permission: true } },
                },
                orderBy: { code: "asc" },
            });
            res.status(200).json({
                roles: roles.map((r) => ({
                    code: r.code,
                    name: r.name,
                    description: r.description,
                    requiresMfa: r.requiresMfa,
                    permissions: r.permissions.map((p) => p.permission.code),
                })),
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/", validateBody(CreateStaffSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const body = req.body;
            if (body.roleCode === "SUPER_ADMIN" &&
                req.adminUser.roleCode !== "SUPER_ADMIN") {
                throw new ForbiddenError("Only an existing SUPER_ADMIN may provision SUPER_ADMIN.");
            }
            const role = await prisma.adminRole.findUniqueOrThrow({
                where: { code: body.roleCode },
            });
            const created = await prisma.adminAccount.create({
                data: {
                    email: body.email.trim().toLowerCase(),
                    displayName: body.displayName,
                    passwordHash: hashPassword(body.password),
                    roleId: role.id,
                },
                select: {
                    id: true,
                    email: true,
                    displayName: true,
                    status: true,
                    role: { select: { code: true, name: true } },
                },
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "ADMIN_STAFF_CREATED",
                targetType: "admin_account",
                targetId: created.id,
                reason: body.reason,
                requestId: req.requestId,
                ip: req.ip,
                after: { email: created.email, roleCode: created.role.code },
            });
            res.status(201).json({ adminAccount: created, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch("/:adminId/role", validateBody(UpdateStaffRoleSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const targetId = getUuidParam(req, "adminId");
            const body = req.body;
            const existing = await prisma.adminAccount.findUnique({
                where: { id: targetId },
                include: { role: true },
            });
            if (!existing) {
                throw new NotFoundError("Admin staff account not found.");
            }
            if ((body.roleCode === "SUPER_ADMIN" ||
                existing.role.code === "SUPER_ADMIN") &&
                req.adminUser.roleCode !== "SUPER_ADMIN") {
                throw new ForbiddenError("Privilege escalation guard triggered.");
            }
            const nextRole = await prisma.adminRole.findUniqueOrThrow({
                where: { code: body.roleCode },
            });
            const updated = await prisma.$transaction(async (tx) => {
                const nextAcc = await tx.adminAccount.update({
                    where: { id: targetId },
                    data: { roleId: nextRole.id },
                    select: {
                        id: true,
                        email: true,
                        displayName: true,
                        role: { select: { code: true, name: true } },
                    },
                });
                // Force fresh login & MFA verification after role change
                await tx.adminSession.updateMany({
                    where: { adminId: targetId, revokedAt: null },
                    data: {
                        revokedAt: new Date(),
                        revocationReason: "Role updated; re-authentication required",
                    },
                });
                return nextAcc;
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "ADMIN_STAFF_ROLE_UPDATED",
                targetType: "admin_account",
                targetId,
                reason: body.reason,
                requestId: req.requestId,
                ip: req.ip,
                before: { roleCode: existing.role.code },
                after: { roleCode: nextRole.code },
            });
            res.status(200).json({ adminAccount: updated, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch("/:adminId/status", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const targetId = getUuidParam(req, "adminId");
            const bodySchema = z.object({
                status: z.enum(["ACTIVE", "SUSPENDED"]),
                reason: z.string().min(4).max(300),
            });
            const parsed = bodySchema.parse(req.body);
            if (targetId === req.adminUser.id && parsed.status === "SUSPENDED") {
                throw new ForbiddenError("Administrator cannot suspend their own account.");
            }
            const updated = await prisma.$transaction(async (tx) => {
                const acc = await tx.adminAccount.update({
                    where: { id: targetId },
                    data: { status: parsed.status },
                    select: { id: true, email: true, status: true },
                });
                if (parsed.status === "SUSPENDED") {
                    await tx.adminSession.updateMany({
                        where: { adminId: targetId, revokedAt: null },
                        data: { revokedAt: new Date(), revocationReason: parsed.reason },
                    });
                }
                return acc;
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "ADMIN_STAFF_STATUS_UPDATED",
                targetType: "admin_account",
                targetId,
                reason: parsed.reason,
                requestId: req.requestId,
                ip: req.ip,
                after: { status: updated.status },
            });
            res.status(200).json({ adminAccount: updated, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=staff.routes.js.map