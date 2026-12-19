import type { AdminRoleCode } from "../../../../../generated/prisma/client.js";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../../../common/errors/app-error.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import type {
  AdminPermissionDto,
  AdminRoleSummaryDto,
} from "../dto/staff.dto.js";
import {
  assertPermissionCodesWithinActorCeiling,
  assertRoleWithinActorCeiling,
  assertSelfPrivilegeChange,
} from "../domain/staff-governance.js";
import {
  toAdminPermissionDto,
  toAdminRoleSummaryDto,
} from "../mappers/staff.mapper.js";
import {
  adminStaffRepository,
  type AdminStaffRepository,
} from "../repositories/staff.repository.js";
import type { UpdateRolePermissionsInput } from "../validations/staff.validation.js";

export class AdminStaffRolesService {
  constructor(
    private readonly repo: AdminStaffRepository = adminStaffRepository
  ) {}

  async listRoles(): Promise<AdminRoleSummaryDto[]> {
    const roles = await this.repo.findAllRolesWithPermissions();
    return roles.map(toAdminRoleSummaryDto);
  }

  async listPermissions(): Promise<AdminPermissionDto[]> {
    const permissions = await this.repo.findAllPermissions();
    return permissions.map(toAdminPermissionDto);
  }

  async updateRolePermissions(
    roleCode: AdminRoleCode,
    body: UpdateRolePermissionsInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminRoleSummaryDto> {
    assertSelfPrivilegeChange(
      actor.roleCode,
      roleCode,
      "Administrators cannot modify their own role permissions."
    );
    if (roleCode === "SUPER_ADMIN") {
      throw new ForbiddenError(
        "The SUPER_ADMIN role permissions are protected and cannot be modified through this endpoint.",
        "SUPER_ADMIN_ROLE_PROTECTED"
      );
    }

    return this.repo.withTransaction(async (tx) => {
      await this.repo.lockRoleByCodeTx(tx, roleCode);
      const role = await this.repo.findRoleByCodeTx(tx, roleCode);
      if (!role) {
        throw new NotFoundError("Specified admin role not found.");
      }

      assertRoleWithinActorCeiling(role, actor);

      const nextPermissionCodes = Array.from(
        new Set(body.permissionCodes.map((code) => code.trim()))
      ).sort((left, right) => left.localeCompare(right));
      const permissions = await this.repo.findPermissionsByCodesTx(
        tx,
        nextPermissionCodes
      );
      const foundCodes = new Set(permissions.map((permission) => permission.code));
      const missingCodes = nextPermissionCodes.filter(
        (code) => !foundCodes.has(code)
      );
      if (missingCodes.length > 0) {
        throw new ValidationError(
          "One or more permission codes are invalid.",
          {
            permissionCodes: `Unknown permission codes: ${missingCodes.join(", ")}`,
          }
        );
      }

      assertPermissionCodesWithinActorCeiling(nextPermissionCodes, actor);

      const beforePermissionCodes = role.permissions
        .map((rolePermission) => rolePermission.permission.code)
        .sort((left, right) => left.localeCompare(right));

      await this.repo.replaceRolePermissionsTx(
        tx,
        role.id,
        permissions.map((permission) => permission.id)
      );

      const roleAdminIds = (
        await this.repo.findAdminIdsByRoleIdTx(tx, role.id)
      ).map((account) => account.id);
      await this.repo.revokeSessionsForAdminsTx(
        tx,
        roleAdminIds,
        "Role permissions updated; re-authentication required"
      );

      const updatedRole = await this.repo.findRoleByCodeTx(tx, roleCode);
      if (!updatedRole) {
        throw new NotFoundError("Specified admin role not found.");
      }

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "ADMIN_ROLE_PERMISSIONS_UPDATED",
          targetType: "admin_role",
          targetId: role.code,
          reason: body.reason,
          requestId: context.requestId,
          ip: context.ip,
          before: { permissionCodes: beforePermissionCodes },
          after: { permissionCodes: nextPermissionCodes },
        },
        tx
      );

      return toAdminRoleSummaryDto(updatedRole);
    });
  }
}

export const adminStaffRolesService = new AdminStaffRolesService();
