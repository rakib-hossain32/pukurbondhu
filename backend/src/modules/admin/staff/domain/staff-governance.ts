import type { AdminRoleCode } from "../../../../../generated/prisma/client.js";
import { ForbiddenError } from "../../../../common/errors/app-error.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";

export interface GovernedRole {
  code: AdminRoleCode;
  permissions: Array<{ permission: { code: string } }>;
}

export function assertRoleWithinActorCeiling(
  role: GovernedRole,
  actor: AuthenticatedAdminUser
): void {
  const missingPermissions = role.permissions
    .map((rolePermission) => rolePermission.permission.code)
    .filter((permissionCode) => !actor.permissions.has(permissionCode));
  if (missingPermissions.length > 0) {
    throw new ForbiddenError(
      "Administrator role exceeds the actor's permission ceiling.",
      "ADMIN_ROLE_PRIVILEGE_CEILING"
    );
  }
}

export function assertPermissionCodesWithinActorCeiling(
  permissionCodes: readonly string[],
  actor: AuthenticatedAdminUser
): void {
  const missingPermissions = permissionCodes.filter(
    (permissionCode) => !actor.permissions.has(permissionCode)
  );
  if (missingPermissions.length > 0) {
    throw new ForbiddenError(
      "Requested permissions exceed the actor's permission ceiling.",
      "ADMIN_ROLE_PRIVILEGE_CEILING"
    );
  }
}

export function assertSuperAdminProtection(
  actor: AuthenticatedAdminUser,
  roleCodes: readonly AdminRoleCode[],
  message = "Only an existing SUPER_ADMIN may perform this action on a SUPER_ADMIN role or account."
): void {
  if (
    roleCodes.includes("SUPER_ADMIN") &&
    actor.roleCode !== "SUPER_ADMIN"
  ) {
    throw new ForbiddenError(message, "SUPER_ADMIN_PROTECTED");
  }
}

export function assertSelfPrivilegeChange(
  actorId: string,
  targetId: string,
  message = "Administrators cannot modify their own role or privileges."
): void {
  if (actorId === targetId) {
    throw new ForbiddenError(message, "SELF_PRIVILEGE_CHANGE_FORBIDDEN");
  }
}
