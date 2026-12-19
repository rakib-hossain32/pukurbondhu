import type { NextFunction, Request, Response } from "express";
import { AuditResult } from "../../../../../generated/prisma/client.js";
import { ForbiddenError, UnauthorizedError } from "../../../../common/errors/app-error.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";

type RequiredPermissionResolver =
  | string
  | readonly string[]
  | ((req: Request) => string | readonly string[]);

function resolveRequiredPermissions(
  resolver: RequiredPermissionResolver,
  req: Request
): string[] {
  const value = typeof resolver === "function" ? resolver(req) : resolver;
  const permissions = typeof value === "string" ? [value] : [...value];
  return permissions.map((permission) => permission.trim()).filter(Boolean);
}

export function requireAdminPermission(permissionResolver: RequiredPermissionResolver) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.adminUser) {
        throw new UnauthorizedError("Admin session missing.");
      }

      const requiredPermissions = resolveRequiredPermissions(
        permissionResolver,
        req
      );
      const missingPermissions = requiredPermissions.filter(
        (permissionCode) => !req.adminUser!.permissions.has(permissionCode)
      );

      if (missingPermissions.length > 0) {
        const missingLabel = missingPermissions.join(", ");
        await writeAdminAuditLog({
          adminId: req.adminUser.id,
          action: "PERMISSION_ESCALATION_ATTEMPT",
          targetType: "permission",
          targetId: missingLabel,
          reason: `Attempted restricted endpoint ${req.method} ${req.originalUrl}`,
          requestId: req.requestId,
          ip: req.ip,
          result: AuditResult.DENIED,
        });

        throw new ForbiddenError(
          `Missing required permission: ${missingLabel}`,
          "ADMIN_PERMISSION_DENIED"
        );
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
