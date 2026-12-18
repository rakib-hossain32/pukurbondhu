import { Router } from "express";
import { z } from "zod";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { requireSupportFarmAccessGrant } from "../../../common/guards/admin-support-access.guard.js";
import { validateBody } from "../../../common/validation/validate.js";
import { getUuidParam } from "../../../common/validation/params.js";
import { getPrisma } from "../../../database/prisma-client.js";
import { writeAdminAuditLog } from "../audit-logs/audit-writer.js";
const CreateSupportGrantSchema = z.object({
    targetAdminId: z.string().uuid(),
    ticketId: z.string().uuid().optional(),
    durationMinutes: z.number().int().min(15).max(240).default(60),
    reason: z.string().min(8).max(300),
});
export function createAdminFarmsRouter() {
    const router = Router();
    router.use(requireAdminAuth);
    router.get("/", requireAdminPermission("admin.farms.read"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
            const district = typeof req.query.district === "string" ? req.query.district.trim() : "";
            const page = Math.max(1, Number(req.query.page ?? 1) || 1);
            const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 20) || 20));
            const where = {
                ...(district ? { districtBn: { contains: district, mode: "insensitive" } } : {}),
                ...(q
                    ? {
                        OR: [
                            { nameBn: { contains: q, mode: "insensitive" } },
                            { nameEn: { contains: q, mode: "insensitive" } },
                        ],
                    }
                    : {}),
            };
            const [total, farms] = await Promise.all([
                prisma.farm.count({ where }),
                prisma.farm.findMany({
                    where,
                    select: {
                        id: true,
                        nameBn: true,
                        nameEn: true,
                        districtBn: true,
                        upazilaBn: true,
                        status: true,
                        createdAt: true,
                        subscription: { select: { plan: true, status: true } },
                        _count: { select: { ponds: true, cultureCycles: true, members: true } },
                    },
                    orderBy: { createdAt: "desc" },
                    skip: (page - 1) * pageSize,
                    take: pageSize,
                }),
            ]);
            // Commercial financial values omitted from general admin farm listing
            res.status(200).json({ farms, total, page, pageSize, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/:farmId/support-access-grants", requireAdminPermission("admin.support.manage"), validateBody(CreateSupportGrantSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const body = req.body;
            const expiresAt = new Date(Date.now() + body.durationMinutes * 60 * 1000);
            const grant = await prisma.supportAccessGrant.create({
                data: {
                    adminId: body.targetAdminId,
                    farmId,
                    ticketId: body.ticketId,
                    reason: body.reason,
                    grantedByAdminId: req.adminUser.id,
                    expiresAt,
                },
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "SUPPORT_ACCESS_GRANTED",
                targetType: "farm",
                targetId: farmId,
                reason: body.reason,
                requestId: req.requestId,
                ip: req.ip,
                after: {
                    targetAdminId: body.targetAdminId,
                    expiresAt: expiresAt.toISOString(),
                },
            });
            res.status(201).json({ grant, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/:farmId/support-inspect", requireAdminPermission("admin.farms.support_inspect"), requireSupportFarmAccessGrant, async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const farm = await prisma.farm.findUniqueOrThrow({
                where: { id: farmId },
                select: {
                    id: true,
                    nameBn: true,
                    nameEn: true,
                    districtBn: true,
                    upazilaBn: true,
                    status: true,
                    ponds: {
                        select: { id: true, nameBn: true, status: true, areaUnit: true },
                    },
                    syncOperations: {
                        where: { status: { in: ["FAILED", "CONFLICT"] } },
                        select: { id: true, entityType: true, status: true, errorMessage: true, createdAt: true },
                        take: 20,
                    },
                },
            });
            res.status(200).json({
                redactionPolicy: "FINANCE_AND_OWNER_PII_REDACTED",
                farm,
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=farms.routes.js.map