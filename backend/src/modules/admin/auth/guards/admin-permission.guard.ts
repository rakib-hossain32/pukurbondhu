import type { NextFunction, Request, Response } from "express";
import { AuditResult } from "../../../../../generated/prisma/client.js";
import { ForbiddenError, UnauthorizedError } from "../../../../common/errors/app-error.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";

export function requireAdminPermission(permissionCode: string) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError("Admin session missing.");
      }

      if (!req.adminUser.permissions.has(permissionCode)) {
        await writeAdminAuditLog({
          adminId: req.adminUser.id,
          action: "PERMISSION_ESCALATION_ATTEMPT",
          targetType: "permission",
          targetId: permissionCode,
          reason: `Attempted restricted endpoint ${req.method} ${req.originalUrl}`,
          requestId: req.requestId,
          ip: req.ip,
          result: AuditResult.DENIED,
        });

        throw new ForbiddenError(
          `Missing required permission: ${permissionCode}`,
          "ADMIN_PERMISSION_DENIED"
        );
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
