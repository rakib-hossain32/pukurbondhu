import type { NextFunction, Request, Response } from "express";
import { AuditResult } from "../../../../../generated/prisma/client.js";
import { ForbiddenError, UnauthorizedError } from "../../../../common/errors/app-error.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";

export const DEFAULT_STEP_UP_MAX_AGE_SECONDS = 10 * 60;

export function requireRecentAdminStepUp(
  maxAgeSeconds = DEFAULT_STEP_UP_MAX_AGE_SECONDS
) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError("Admin session missing.");
      }

      const verifiedAt = req.adminUser.stepUpVerifiedAt;
      const isFresh =
        verifiedAt !== null &&
        Date.now() - verifiedAt.getTime() <= maxAgeSeconds * 1000;

      if (!isFresh) {
        await writeAdminAuditLog({
          adminId: req.adminUser.id,
          action: "ADMIN_STEP_UP_REQUIRED",
          targetType: "permission",
          targetId: `${req.method} ${req.originalUrl.split("?")[0] ?? req.path}`,
          reason: "Recent MFA step-up verification required for sensitive operation",
          requestId: req.requestId,
          ip: req.ip,
          result: AuditResult.DENIED,
        });
        throw new ForbiddenError(
          "Recent MFA verification is required for this sensitive operation.",
          "STEP_UP_REQUIRED"
        );
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
