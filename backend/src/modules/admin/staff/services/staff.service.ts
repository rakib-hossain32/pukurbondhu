import {
  AdminAccountStatus,
  AdminRoleCode,
} from "../../../../../generated/prisma/client.js";
import {
  DomainConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../../../common/errors/app-error.js";
import { hashPassword } from "../../../../common/security/crypto.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import type {
  StaffAccountDetailDto,
  StaffAccountListDto,
} from "../dto/staff.dto.js";
import {
  assertRoleWithinActorCeiling,
  assertSelfPrivilegeChange,
  assertSuperAdminProtection,
} from "../domain/staff-governance.js";
import {
  toStaffAccountDetailDto,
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

  async getStaffDetail(adminId: string): Promise<StaffAccountDetailDto> {
    const [staff, activeSessionCount] = await Promise.all([
      this.repo.findStaffDetailById(adminId),
      this.repo.countActiveSessions(adminId),
    ]);
    if (!staff) {
      throw new NotFoundError("Admin staff account not found.");
    }
    return toStaffAccountDetailDto(staff, activeSessionCount);
  }

  async createStaff(
    body: CreateStaffInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ) {
    return this.repo.withTransaction(async (tx) => {
      assertSuperAdminProtection(
        actor,
        [body.roleCode as AdminRoleCode],
        "Only an existing SUPER_ADMIN may provision SUPER_ADMIN."
      );

      const role = await this.repo.findRoleByCodeTx(
        tx,
        body.roleCode as AdminRoleCode
      );
      if (!role) {
        throw new NotFoundError("Specified admin role not found.");
      }
      assertRoleWithinActorCeiling(role, actor);

      const created = await this.repo.createStaffAccountTx(tx, {
        email: body.email.trim().toLowerCase(),
        displayName: body.displayName,
        passwordHash: hashPassword(body.password),
        roleId: role.id,
      });

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "ADMIN_STAFF_CREATED",
          targetType: "admin_account",
          targetId: created.id,
          reason: body.reason,
          requestId: context.requestId,
          ip: context.ip,
          after: {
            email: created.email,
            displayName: created.displayName,
            roleCode: created.role.code,
          },
        },
        tx
      );

      return created;
    });
  }

  async updateStaffRole(
    targetId: string,
    body: UpdateStaffRoleInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ) {
    assertSelfPrivilegeChange(
      actor.id,
      targetId,
      "Administrators cannot change their own role."
    );

    return this.repo.withTransaction(async (tx) => {
      await this.repo.lockActiveSuperAdminsTx(tx);
      const existing = await this.repo.findStaffByIdWithRoleForUpdateTx(
        tx,
        targetId
      );
      if (!existing) {
        throw new NotFoundError("Admin staff account not found.");
      }

      assertSuperAdminProtection(
        actor,
        [existing.role.code, body.roleCode as AdminRoleCode],
        "Privilege escalation guard triggered."
      );

      const nextRole = await this.repo.findRoleByCodeTx(
        tx,
        body.roleCode as AdminRoleCode
      );
      if (!nextRole) {
        throw new NotFoundError("Specified admin role not found.");
      }
      assertRoleWithinActorCeiling(nextRole, actor);

      if (
        existing.role.code === AdminRoleCode.SUPER_ADMIN &&
        existing.status === AdminAccountStatus.ACTIVE &&
        body.roleCode !== AdminRoleCode.SUPER_ADMIN
      ) {
        const activeSuperAdmins = await this.repo.countActiveSuperAdminsTx(tx);
        if (activeSuperAdmins <= 1) {
          throw new DomainConflictError(
            "LAST_SUPER_ADMIN_PROTECTED",
            "The last active SUPER_ADMIN cannot be demoted."
          );
        }
      }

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

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "ADMIN_STAFF_ROLE_UPDATED",
          targetType: "admin_account",
          targetId,
          reason: body.reason,
          requestId: context.requestId,
          ip: context.ip,
          before: { roleCode: existing.role.code },
          after: { roleCode: nextRole.code },
        },
        tx
      );

      return nextAcc;
    });
  }

  async updateStaffStatus(
    targetId: string,
    body: UpdateStaffStatusInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ) {
    if (targetId === actor.id && body.status === "SUSPENDED") {
      throw new ForbiddenError(
        "Administrator cannot suspend their own account.",
        "SELF_SUSPENSION_FORBIDDEN"
      );
    }

    return this.repo.withTransaction(async (tx) => {
      await this.repo.lockActiveSuperAdminsTx(tx);
      const existing = await this.repo.findStaffByIdWithRoleForUpdateTx(
        tx,
        targetId
      );
      if (!existing) {
        throw new NotFoundError("Admin staff account not found.");
      }

      assertSuperAdminProtection(
        actor,
        [existing.role.code],
        "Only an existing SUPER_ADMIN may modify a SUPER_ADMIN account."
      );

      if (
        existing.role.code === AdminRoleCode.SUPER_ADMIN &&
        existing.status === AdminAccountStatus.ACTIVE &&
        body.status === "SUSPENDED"
      ) {
        const activeSuperAdmins = await this.repo.countActiveSuperAdminsTx(tx);
        if (activeSuperAdmins <= 1) {
          throw new DomainConflictError(
            "LAST_SUPER_ADMIN_PROTECTED",
            "The last active SUPER_ADMIN cannot be suspended."
          );
        }
      }

      const acc = await this.repo.updateStaffStatusTx(
        tx,
        targetId,
        body.status as AdminAccountStatus
      );
      if (body.status === "SUSPENDED") {
        await this.repo.revokeActiveSessionsTx(tx, targetId, body.reason);
      }

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "ADMIN_STAFF_STATUS_UPDATED",
          targetType: "admin_account",
          targetId,
          reason: body.reason,
          requestId: context.requestId,
          ip: context.ip,
          before: { status: existing.status },
          after: { status: acc.status },
        },
        tx
      );

      return acc;
    });
  }
}

export const adminStaffService = new AdminStaffService();
