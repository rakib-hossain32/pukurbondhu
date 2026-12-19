import { AuditResult } from "../../../generated/prisma/client.js";
import { getPrisma } from "../../database/prisma-client.js";
import { writeAdminAuditLog } from "../../modules/admin/audit-logs/audit-writer.js";
import { ForbiddenError, UnauthorizedError } from "../errors/app-error.js";
import { getOptionalUuidParam } from "../validation/params.js";
/**
 * Enforces privacy-preserving reason-based & time-limited inspection when admins view farm operational summaries.
 * - SUPPORT_AGENT strictly requires an active non-expired SupportAccessGrant for that farmId + reason header.
 * - SUPER_ADMIN / OPERATIONS_ADMIN must provide an explicit audit reason header (`x-support-reason >= 8 chars`).
 */
export async function requireSupportFarmAccessGrant(req, _res, next) {
    try {
        if (!req.adminUser) {
            throw new UnauthorizedError("Admin session required.");
        }
        const farmId = getOptionalUuidParam(req, "farmId");
        if (!farmId) {
            throw new ForbiddenError("Farm ID is required for inspection.");
        }
        const reason = req.header("x-support-reason")?.trim() ?? "";
        if (reason.length < 8) {
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "FARM_SUPPORT_INSPECT_DENIED",
                targetType: "farm",
                targetId: farmId,
                reason: "Missing or insufficient x-support-reason header",
                requestId: req.requestId,
                ip: req.ip,
                result: AuditResult.DENIED,
            });
            throw new ForbiddenError("Support inspection requires a descriptive x-support-reason header (minimum 8 characters).", "SUPPORT_REASON_REQUIRED");
        }
        if (req.adminUser.roleCode === "SUPPORT_AGENT") {
            const prisma = getPrisma();
            const activeGrant = await prisma.supportAccessGrant.findFirst({
                where: {
                    adminId: req.adminUser.id,
                    farmId,
                    revokedAt: null,
                    expiresAt: { gt: new Date() },
                },
            });
            if (!activeGrant) {
                await writeAdminAuditLog({
                    adminId: req.adminUser.id,
                    action: "FARM_SUPPORT_INSPECT_DENIED",
                    targetType: "farm",
                    targetId: farmId,
                    reason: `No active time-limited SupportAccessGrant (${reason})`,
                    requestId: req.requestId,
                    ip: req.ip,
                    result: AuditResult.DENIED,
                });
                throw new ForbiddenError("An active time-limited support access grant is required before inspecting farmer records.", "SUPPORT_GRANT_REQUIRED");
            }
        }
        await writeAdminAuditLog({
            adminId: req.adminUser.id,
            action: "FARM_SUPPORT_INSPECT",
            targetType: "farm",
            targetId: farmId,
            reason,
            requestId: req.requestId,
            ip: req.ip,
            result: AuditResult.SUCCESS,
        });
        next();
    }
    catch (err) {
        next(err);
    }
}
//# sourceMappingURL=admin-support-access.guard.js.map