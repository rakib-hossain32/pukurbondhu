import {
  AdminAccountStatus,
  AdminRoleCode,
} from "../../../../../generated/prisma/client.js";
import { ForbiddenError, NotFoundError } from "../../../../common/errors/app-error.js";
import { hashPassword } from "../../../../common/security/crypto.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import type {
  AdminRoleSummaryDto,
  StaffAccountListDto,
} from "../dto/staff.dto.js";
import {
  toAdminRoleSummaryDto,
  toStaffAccountListDto,
} from "../mappers/staff.mapper.js";
import {
  adminStaffRepository,
  type AdminStaffRepository,
} from "../repositories/staff.repository.js";
import type {
  CreateStaffInput,
  UpdateStaffRoleInput,
  UpdateStaffStatusInput,
} from "../validations/staff.validation.js";

export class AdminStaffService {
  constructor(
    private readonly repo: AdminStaffRepository = adminStaffRepository
  ) {}

  async listStaff(): Promise<StaffAccountListDto[]> {
    const staff = await this.repo.findAllStaff();
    return staff.map(toStaffAccountListDto);
  }

  async listRoles(): Promise<AdminRoleSummaryDto[]> {
    const roles = await this.repo.findAllRolesWithPermissions();
    return roles.map(toAdminRoleSummaryDto);
  }

  async createStaff(
    body: CreateStaffInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ) {
    if (body.roleCode === "SUPER_ADMIN" && actor.roleCode !== "SUPER_ADMIN") {
      throw new ForbiddenError(
        "Only an existing SUPER_ADMIN may provision SUPER_ADMIN."
      );
    }

    const role = await this.repo.findRoleByCode(body.roleCode as AdminRoleCode);
    if (!role) {
      throw new NotFoundError("Specified admin role not found.");
    }
    this.assertRoleWithinActorCeiling(role, actor);

    const created = await this.repo.createStaffAccount({
      email: body.email.trim().toLowerCase(),
      displayName: body.displayName,
      passwordHash: hashPassword(body.password),
      roleId: role.id,
    });

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "ADMIN_STAFF_CREATED",
      targetType: "admin_account",
      targetId: created.id,
      reason: body.reason,
      requestId: context.requestId,
      ip: context.ip,
      after: { email: created.email, roleCode: created.role.code },
    });

    return created;
  }

  async updateStaffRole(
    targetId: string,
    body: UpdateStaffRoleInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ) {
    const existing = await this.repo.findStaffByIdWithRole(targetId);
    if (!existing) {
      throw new NotFoundError("Admin staff account not found.");
    }

    if (
      (body.roleCode === "SUPER_ADMIN" ||
        existing.role.code === "SUPER_ADMIN") &&
      actor.roleCode !== "SUPER_ADMIN"
    ) {
      throw new ForbiddenError("Privilege escalation guard triggered.");
    }

    const nextRole = await this.repo.findRoleByCode(
      body.roleCode as AdminRoleCode
    );
    if (!nextRole) {
      throw new NotFoundError("Specified admin role not found.");
    }
    this.assertRoleWithinActorCeiling(nextRole, actor);

    const updated = await this.repo.withTransaction(async (tx) => {
      const nextAcc = await this.repo.updateStaffRoleTx(
        tx,
        targetId,
        nextRole.id
      );
      await this.repo.revokeActiveSessionsTx(
        tx,
        targetId,
        "Role updated; re-authentication required"
      );
      return nextAcc;
    });

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "ADMIN_STAFF_ROLE_UPDATED",
      targetType: "admin_account",
      targetId,
      reason: body.reason,
      requestId: context.requestId,
      ip: context.ip,
      before: { roleCode: existing.role.code },
      after: { roleCode: nextRole.code },
    });

    return updated;
  }

  async updateStaffStatus(
    targetId: string,
    body: UpdateStaffStatusInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ) {
    if (targetId === actor.id && body.status === "SUSPENDED") {
      throw new ForbiddenError("Administrator cannot suspend their own account.");
    }

    const existing = await this.repo.findStaffByIdWithRole(targetId);
    if (!existing) {
      throw new NotFoundError("Admin staff account not found.");
    }
    if (existing.role.code === "SUPER_ADMIN" && actor.roleCode !== "SUPER_ADMIN") {
      throw new ForbiddenError(
        "Only an existing SUPER_ADMIN may modify a SUPER_ADMIN account."
      );
    }

    const updated = await this.repo.withTransaction(async (tx) => {
      const acc = await this.repo.updateStaffStatusTx(
        tx,
        targetId,
        body.status as AdminAccountStatus
      );
      if (body.status === "SUSPENDED") {
        await this.repo.revokeActiveSessionsTx(tx, targetId, body.reason);
      }
      return acc;
    });

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "ADMIN_STAFF_STATUS_UPDATED",
      targetType: "admin_account",
      targetId,
      reason: body.reason,
      requestId: context.requestId,
      ip: context.ip,
      before: { status: existing.status },
      after: { status: updated.status },
    });

    return updated;
  }

  private assertRoleWithinActorCeiling(
    role: {
      code: AdminRoleCode;
      permissions: Array<{ permission: { code: string } }>;
    },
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
}

export const adminStaffService = new AdminStaffService();
