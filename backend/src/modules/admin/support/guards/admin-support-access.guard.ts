import type { NextFunction, Request, Response } from "express";
import { AuditResult } from "../../../../../generated/prisma/client.js";
import { ForbiddenError, UnauthorizedError } from "../../../../common/errors/app-error.js";
import { getOptionalUuidParam } from "../../../../common/validation/params.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import { adminSupportRepository } from "../repositories/support.repository.js";
import { isActiveSupportTicketStatus } from "../support-policy.js";

/**
 * Enforces privacy-preserving inspection for every platform role, including SUPER_ADMIN.
 * Every inspection requires a descriptive reason AND an approved, ticket-bound,
 * unexpired, unrevoked SupportAccessGrant for the target farm.
 */
export async function requireSupportFarmAccessGrant(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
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
      throw new ForbiddenError(
        "Support inspection requires a descriptive x-support-reason header (minimum 8 characters).",
        "SUPPORT_REASON_REQUIRED"
      );
    }

    const activeGrants = await adminSupportRepository.findActiveAccessGrants(
      req.adminUser.id,
      farmId
    );

    if (activeGrants.length === 0) {
      await writeAdminAuditLog({
        adminId: req.adminUser.id,
        action: "FARM_SUPPORT_INSPECT_DENIED",
        targetType: "farm",
        targetId: farmId,
        reason: `No active approved SupportAccessGrant (${reason})`,
        requestId: req.requestId,
        ip: req.ip,
        result: AuditResult.DENIED,
      });
      throw new ForbiddenError(
        "An active, independently approved, time-limited support access grant is required before inspecting farmer records.",
        "SUPPORT_GRANT_REQUIRED"
      );
    }

    const activeGrant = activeGrants.find(
      (grant) =>
        grant.ticket !== null &&
        grant.ticket.farmId === farmId &&
        isActiveSupportTicketStatus(grant.ticket.status)
    );

    if (!activeGrant) {
      const invalidGrant = activeGrants[0];
      await writeAdminAuditLog({
        adminId: req.adminUser.id,
        action: "FARM_SUPPORT_INSPECT_DENIED",
        targetType: "farm",
        targetId: farmId,
        reason: `Support grant ${invalidGrant?.id ?? "unknown"} is not bound to an active matching ticket (${reason})`,
        requestId: req.requestId,
        ip: req.ip,
        result: AuditResult.DENIED,
      });
      throw new ForbiddenError(
        "The support access grant is not bound to an active ticket for this farm.",
        "SUPPORT_GRANT_TICKET_INVALID"
      );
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
      after: {
        grantId: activeGrant.id,
        ticketId: activeGrant.ticketId,
        expiresAt: activeGrant.expiresAt.toISOString(),
      },
    });

    next();
  } catch (err) {
    next(err);
  }
}
