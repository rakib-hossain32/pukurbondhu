import { Router } from "express";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { getPrisma } from "../../../database/prisma-client.js";
/**
 * Append-only Audit Log API. Supports read/search only — update and delete endpoints are intentionally omitted.
 */
export function createAdminAuditLogsRouter() {
    const router = Router();
    router.use(requireAdminAuth);
    router.use(requireAdminPermission("admin.audit.read"));
    router.get("/", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const action = typeof req.query.action === "string" ? req.query.action.trim() : "";
            const targetType = typeof req.query.targetType === "string"
                ? req.query.targetType.trim()
                : "";
            const result = typeof req.query.result === "string" &&
                ["SUCCESS", "DENIED", "FAILURE"].includes(req.query.result)
                ? req.query.result
                : undefined;
            const page = Math.max(1, Number(req.query.page ?? 1) || 1);
            const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 25) || 25));
            const where = {
                ...(action ? { action: { contains: action, mode: "insensitive" } } : {}),
                ...(targetType ? { targetType } : {}),
                ...(result ? { result } : {}),
            };
            const [total, logs] = await Promise.all([
                prisma.adminAuditLog.count({ where }),
                prisma.adminAuditLog.findMany({
                    where,
                    include: {
                        admin: {
                            select: {
                                id: true,
                                displayName: true,
                                role: { select: { code: true } },
                            },
                        },
                    },
                    orderBy: { createdAt: "desc" },
                    skip: (page - 1) * pageSize,
                    take: pageSize,
                }),
            ]);
            res.status(200).json({ logs, total, page, pageSize, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=audit-logs.routes.js.map