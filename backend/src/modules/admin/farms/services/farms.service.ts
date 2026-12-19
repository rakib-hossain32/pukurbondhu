import type { PlatformVerificationDecision } from "../../../../../generated/prisma/client.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../../../common/errors/app-error.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import { redactSensitiveText } from "../../../../common/security/redact-text.js";
import type {
  AdminFarmActivityDto,
  AdminFarmDetailDto,
  AdminFarmMembersDto,
  AdminFarmListItemDto,
  AdminFarmStatusDto,
  AdminFarmVerificationDto,
  AdminSupportInspectFarmDto,
} from "../dto/farms.dto.js";
import {
  toAdminFarmActivityDto,
  toAdminFarmDetailDto,
  toAdminFarmMembersDto,
  toAdminFarmStatusDto,
  toAdminFarmVerificationDto,
} from "../mappers/farms.mapper.js";
import {
  adminFarmsRepository,
  type AdminFarmsRepository,
} from "../repositories/farms.repository.js";
import type {
  CreateSupportGrantInput,
  FarmVerificationInput,
  ListAdminFarmsQuery,
  ListFarmActivityQuery,
  ReviewSupportGrantInput,
  UpdateFarmStatusInput,
} from "../validations/farms.validation.js";
import {
  adminSupportRepository,
  type AdminSupportRepository,
} from "../../support/repositories/support.repository.js";
import {
  isActiveSupportTicketStatus,
  SUPPORT_INSPECT_PERMISSION,
} from "../../support/support-policy.js";

export class AdminFarmsService {
  constructor(
    private readonly repo: AdminFarmsRepository = adminFarmsRepository,
    private readonly supportRepo: AdminSupportRepository = adminSupportRepository
  ) {}

  async listFarms(
    query: ListAdminFarmsQuery,
    actor: AuthenticatedAdminUser
  ): Promise<{
    farms: AdminFarmListItemDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const { total, farms } = await this.repo.searchFarms(query);
    const canReadSubscriptions = actor.permissions.has(
      "platform.subscriptions.read"
    );

    return {
      farms: farms.map((farm) => ({
        id: farm.id,
        nameBn: farm.nameBn,
        nameEn: farm.nameEn,
        districtBn: farm.districtBn,
        upazilaBn: farm.upazilaBn,
        status: farm.status,
        createdAt: farm.createdAt,
        ...(canReadSubscriptions
          ? { subscription: farm.subscription }
          : {}),
        _count: farm._count,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async getFarmDetail(
    farmId: string,
    actor: AuthenticatedAdminUser
  ): Promise<AdminFarmDetailDto> {
    const [farm, verification] = await Promise.all([
      this.repo.findFarmDetailById(farmId),
      this.repo.findLatestFarmVerification(farmId),
    ]);
    if (!farm) {
      throw new NotFoundError("Farm not found.");
    }

    return toAdminFarmDetailDto(farm, verification, {
      includeOperationalDetails: actor.permissions.has(
        "platform.farms.members.read"
      ),
      includeSubscription: actor.permissions.has(
        "platform.subscriptions.read"
      ),
    });
  }

  async getFarmMembers(farmId: string): Promise<AdminFarmMembersDto> {
    const farm = await this.repo.findFarmMembersById(farmId);
    if (!farm) {
      throw new NotFoundError("Farm not found.");
    }
    return toAdminFarmMembersDto(farm);
  }

  async verifyFarm(
    farmId: string,
    body: FarmVerificationInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminFarmVerificationDto> {
    const verification = await this.repo.withTransaction(async (tx) => {
      const farm = await this.repo.findFarmForVerificationTx(tx, farmId);
      if (!farm) {
        throw new NotFoundError("Farm not found.");
      }

      const latest = await this.repo.findLatestFarmVerificationTx(tx, farmId);
      const record = await this.repo.createFarmVerificationRecordTx(tx, {
        farmId,
        decision: body.decision as PlatformVerificationDecision,
        evidenceReference: body.evidenceReference,
        reason: body.reason,
        adminId: actor.id,
      });

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "FARM_VERIFICATION_RECORDED",
          targetType: "farm",
          targetId: farmId,
          reason: body.reason,
          requestId: context.requestId,
          ip: context.ip,
          before: { verificationDecision: latest?.decision ?? null },
          after: {
            verificationRecordId: record.id,
            verificationDecision: record.decision,
          },
        },
        tx
      );

      return record;
    });

    return toAdminFarmVerificationDto(verification);
  }

  async updateFarmStatus(
    farmId: string,
    body: UpdateFarmStatusInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminFarmStatusDto> {
    return this.repo.withTransaction(async (tx) => {
      const existing = await this.repo.findFarmForStatusTx(tx, farmId);
      if (!existing) {
        throw new NotFoundError("Farm not found.");
      }

      if (existing.status === body.status) {
        return toAdminFarmStatusDto(existing);
      }

      if (body.status === "ACTIVE") {
        if (existing.owner.status === "DELETED") {
          throw new ConflictError(
            "A farm owned by a deleted user cannot be reactivated."
          );
        }
        const latest = await this.repo.findLatestFarmVerificationTx(tx, farmId);
        if (!latest || latest.decision !== "VERIFIED") {
          throw new ConflictError(
            "Farm reactivation requires a current VERIFIED verification record."
          );
        }
      }

      const updated = await this.repo.updateFarmStatusAtomicTx(tx, {
        farmId,
        expectedStatus: existing.status,
        status: body.status,
      });
      if (!updated) {
        throw new ConflictError(
          "Farm status changed before the update could be applied."
        );
      }

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "FARM_STATUS_UPDATED",
          targetType: "farm",
          targetId: farmId,
          reason: body.reason,
          requestId: context.requestId,
          ip: context.ip,
          before: { status: existing.status, version: existing.version },
          after: { status: updated.status, version: updated.version },
        },
        tx
      );

      return toAdminFarmStatusDto(updated);
    });
  }

  async listFarmActivity(
    farmId: string,
    query: ListFarmActivityQuery,
    actor: AuthenticatedAdminUser
  ): Promise<{
    activities: AdminFarmActivityDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const farm = await this.repo.findFarmById(farmId);
    if (!farm) {
      throw new NotFoundError("Farm not found.");
    }

    const { total, rows } = await this.repo.findFarmActivityPage(farmId, query);
    const includeDetails = actor.permissions.has("platform.audit.details.read");
    return {
      activities: rows.map((row) =>
        toAdminFarmActivityDto(row, { includeDetails })
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async requestSupportAccess(
    farmId: string,
    body: CreateSupportGrantInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ) {
    if (body.targetAdminId === actor.id) {
      throw new ForbiddenError(
        "Support access cannot be requested for the requesting administrator.",
        "SUPPORT_GRANT_SELF_TARGET"
      );
    }

    const [farm, targetAdmin, ticket] = await Promise.all([
      this.repo.findFarmById(farmId),
      this.supportRepo.findAdminForSupportGrant(body.targetAdminId),
      this.supportRepo.findTicketForGrant(body.ticketId),
    ]);

    if (!farm) {
      throw new NotFoundError("Farm not found.");
    }
    if (!targetAdmin || targetAdmin.status !== "ACTIVE") {
      throw new NotFoundError(
        "Target administrator account not found or inactive."
      );
    }
    const targetHasInspect = targetAdmin.role.permissions.some(
      (rolePermission) =>
        rolePermission.permission.code === SUPPORT_INSPECT_PERMISSION
    );
    if (!targetHasInspect) {
      throw new ForbiddenError(
        "Target administrator is not authorized for support inspection.",
        "SUPPORT_GRANT_INVALID_TARGET"
      );
    }
    if (!ticket) {
      throw new NotFoundError("Referenced support ticket not found.");
    }
    if (ticket.farmId !== farmId) {
      throw new ForbiddenError(
        "Support access ticket does not belong to the requested farm.",
        "SUPPORT_TICKET_FARM_MISMATCH"
      );
    }
    if (!isActiveSupportTicketStatus(ticket.status)) {
      throw new ConflictError(
        "Support access grants require an open or active support ticket."
      );
    }

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + body.durationMinutes * 60 * 1000
    );
    return this.supportRepo.withTransaction(async (tx) => {
      const grant = await this.supportRepo.createSupportAccessGrant(
        {
          adminId: body.targetAdminId,
          farmId,
          ticketId: body.ticketId,
          reason: body.reason,
          requestedByAdminId: actor.id,
          status: "PENDING",
          expiresAt,
        },
        tx
      );

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "SUPPORT_ACCESS_REQUESTED",
          targetType: "farm",
          targetId: farmId,
          reason: body.reason,
          requestId: context.requestId,
          ip: context.ip,
          after: {
            grantId: grant.id,
            targetAdminId: body.targetAdminId,
            ticketId: body.ticketId,
            status: grant.status,
            expiresAt: expiresAt.toISOString(),
          },
        },
        tx
      );

      return grant;
    });
  }

  async approveSupportAccess(
    farmId: string,
    grantId: string,
    body: ReviewSupportGrantInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ) {
    const existing = await this.supportRepo.findSupportAccessGrant(
      farmId,
      grantId
    );
    if (!existing) {
      throw new NotFoundError("Support access grant not found for this farm.");
    }
    if (existing.status !== "PENDING" || existing.revokedAt !== null) {
      throw new ConflictError("Support access grant is not pending approval.");
    }
    if (existing.requestedByAdminId === actor.id) {
      throw new ForbiddenError(
        "Requesters cannot approve their own support access request.",
        "SUPPORT_GRANT_SELF_APPROVAL"
      );
    }
    if (existing.adminId === actor.id) {
      throw new ForbiddenError(
        "The target administrator cannot approve their own support access request.",
        "SUPPORT_GRANT_TARGET_APPROVAL"
      );
    }

    const now = new Date();
    if (existing.expiresAt <= now) {
      throw new ConflictError("Support access request has expired.");
    }

    const [targetAdmin, ticket] = await Promise.all([
      this.supportRepo.findAdminForSupportGrant(existing.adminId),
      existing.ticketId
        ? this.supportRepo.findTicketForGrant(existing.ticketId)
        : Promise.resolve(null),
    ]);

    if (!targetAdmin || targetAdmin.status !== "ACTIVE") {
      throw new ConflictError(
        "Target administrator is no longer active; grant cannot be approved."
      );
    }
    const targetHasInspect = targetAdmin.role.permissions.some(
      (rolePermission) =>
        rolePermission.permission.code === SUPPORT_INSPECT_PERMISSION
    );
    if (!targetHasInspect) {
      throw new ConflictError(
        "Target administrator no longer holds support inspection permission."
      );
    }
    if (!ticket || ticket.farmId !== farmId) {
      throw new ConflictError(
        "Referenced support ticket is missing or no longer matches this farm."
      );
    }
    if (!isActiveSupportTicketStatus(ticket.status)) {
      throw new ConflictError(
        "Referenced support ticket is no longer open or active."
      );
    }

    return this.supportRepo.withTransaction(async (tx) => {
      const updated = await this.supportRepo.approveSupportAccessGrant(
        grantId,
        {
          approvedByAdminId: actor.id,
          approvalReason: body.reason,
          now,
        },
        tx
      );
      if (updated.count !== 1) {
        throw new ConflictError(
          "Support access grant changed before approval could be recorded."
        );
      }

      const approved = await this.supportRepo.findSupportAccessGrant(
        farmId,
        grantId,
        tx
      );
      if (!approved) {
        throw new NotFoundError(
          "Support access grant not found after approval."
        );
      }

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "SUPPORT_ACCESS_APPROVED",
          targetType: "farm",
          targetId: farmId,
          reason: body.reason,
          requestId: context.requestId,
          ip: context.ip,
          after: {
            grantId,
            targetAdminId: approved.adminId,
            requestedByAdminId: approved.requestedByAdminId,
            ticketId: approved.ticketId,
            status: approved.status,
            expiresAt: approved.expiresAt.toISOString(),
          },
        },
        tx
      );

      return approved;
    });
  }

  async revokeSupportAccess(
    farmId: string,
    grantId: string,
    body: ReviewSupportGrantInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ) {
    const existing = await this.supportRepo.findSupportAccessGrant(
      farmId,
      grantId
    );
    if (!existing) {
      throw new NotFoundError("Support access grant not found for this farm.");
    }
    if (
      existing.revokedAt !== null ||
      existing.status === "REVOKED" ||
      existing.status === "EXPIRED"
    ) {
      throw new ConflictError("Support access grant is already terminal.");
    }

    const now = new Date();
    return this.supportRepo.withTransaction(async (tx) => {
      const revoked = await this.supportRepo.revokeSupportAccessGrant(
        grantId,
        {
          revokedByAdminId: actor.id,
          revocationReason: body.reason,
          now,
        },
        tx
      );
      if (revoked.count !== 1) {
        throw new ConflictError(
          "Support access grant changed before revocation could be recorded."
        );
      }

      const updated = await this.supportRepo.findSupportAccessGrant(
        farmId,
        grantId,
        tx
      );
      if (!updated) {
        throw new NotFoundError(
          "Support access grant not found after revocation."
        );
      }

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "SUPPORT_ACCESS_REVOKED",
          targetType: "farm",
          targetId: farmId,
          reason: body.reason,
          requestId: context.requestId,
          ip: context.ip,
          before: { status: existing.status },
          after: {
            grantId,
            targetAdminId: updated.adminId,
            status: updated.status,
            revokedByAdminId: actor.id,
          },
        },
        tx
      );

      return updated;
    });
  }

  async listSupportAccessGrants(farmId: string) {
    const farm = await this.repo.findFarmById(farmId);
    if (!farm) {
      throw new NotFoundError("Farm not found.");
    }
    const grants = await this.supportRepo.listSupportAccessGrantsForFarm(farmId);
    const now = Date.now();
    return grants.map((grant) => ({
      ...grant,
      status:
        (grant.status === "PENDING" || grant.status === "APPROVED") &&
        grant.expiresAt.getTime() <= now
          ? ("EXPIRED" as const)
          : grant.status,
    }));
  }

  async getSupportInspectFarm(
    farmId: string
  ): Promise<AdminSupportInspectFarmDto> {
    const farm = await this.repo.findFarmSupportInspectView(farmId);
    if (!farm) {
      throw new NotFoundError("Farm not found.");
    }
    return {
      ...farm,
      syncOperations: farm.syncOperations.map((operation) => ({
        ...operation,
        errorMessage: redactSensitiveText(operation.errorMessage),
      })),
    };
  }
}

export const adminFarmsService = new AdminFarmsService();
