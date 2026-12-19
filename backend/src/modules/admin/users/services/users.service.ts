import {
  type AccountStatus,
  type DeletionRequestStatus,
  type PlatformVerificationDecision,
} from "../../../../../generated/prisma/client.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import {
  ConflictError,
  NotFoundError,
} from "../../../../common/errors/app-error.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import type {
  AdminDeletionRequestDto,
  AdminUserActivityDto,
  AdminUserDetailDto,
  AdminUserSessionDto,
  AdminUserSessionsRevocationDto,
  AdminUserStatusDto,
  AdminUserSummaryDto,
  AdminVerificationDto,
} from "../dto/users.dto.js";
import {
  toAdminDeletionRequestDto,
  toAdminUserActivityDto,
  toAdminUserDetailDto,
  toAdminUserSessionDto,
  toAdminUserStatusDto,
  toAdminUserSummaryDto,
  toAdminVerificationDto,
} from "../mappers/users.mapper.js";
import {
  adminUsersRepository,
  type AdminUsersRepository,
} from "../repositories/users.repository.js";
import type {
  DeletionDecisionInput,
  ListAdminUsersQuery,
  ListUserActivityQuery,
  RevokeUserSessionsInput,
  UpdateUserStatusInput,
  UserVerificationInput,
} from "../validations/users.validation.js";

export class AdminUsersService {
  constructor(
    private readonly repo: AdminUsersRepository = adminUsersRepository
  ) {}

  async listUsers(query: ListAdminUsersQuery): Promise<{
    users: AdminUserSummaryDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const { total, rawUsers } = await this.repo.searchUsers(query);
    return {
      users: rawUsers.map(toAdminUserSummaryDto),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async listDeletionRequests(): Promise<AdminDeletionRequestDto[]> {
    const requests = await this.repo.findDeletionRequests();
    return requests.map(toAdminDeletionRequestDto);
  }

  async decideDeletionRequest(
    reqId: string,
    body: DeletionDecisionInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ) {
    const existing = await this.repo.findDeletionRequestById(reqId);
    if (!existing) {
      throw new NotFoundError("Account deletion request not found.");
    }
    if (existing.status === "EXECUTED" || existing.status === "REJECTED") {
      throw new ConflictError("Account deletion request is already terminal.");
    }

    const decision = body.decision as DeletionRequestStatus;
    if (existing.status === "APPROVED" && decision === "APPROVED") {
      throw new ConflictError(
        "Account deletion request has already been approved."
      );
    }

    return this.repo.withTransaction(async (tx) => {
      const currentRequest = await this.repo.findDeletionRequestForDecisionTx(
        tx,
        reqId
      );
      if (!currentRequest) {
        throw new NotFoundError("Account deletion request not found.");
      }
      if (
        currentRequest.status === "EXECUTED" ||
        currentRequest.status === "REJECTED"
      ) {
        throw new ConflictError("Account deletion request is already terminal.");
      }
      if (currentRequest.status === "APPROVED" && decision === "APPROVED") {
        throw new ConflictError(
          "Account deletion request has already been approved."
        );
      }

      const priorUser = await this.repo.findUserForDeletionTx(
        tx,
        currentRequest.userId
      );
      if (!priorUser) {
        throw new NotFoundError("User account not found.");
      }
      if (priorUser.status === "DELETED") {
        throw new ConflictError(
          "User account has already been deleted and cannot be modified."
        );
      }

      const updatedRequest = await this.repo.updateDeletionRequestDecisionTx(
        tx,
        {
          reqId,
          decision,
          adminId: actor.id,
          reviewNote: body.reviewNote,
        }
      );
      if (!updatedRequest) {
        throw new ConflictError(
          "Account deletion request changed before the decision could be recorded."
        );
      }

      let revokedSessions = 0;
      let anonymizedMemberships = 0;
      let anonymizedOtpChallenges = 0;
      let archivedFarmIds: string[] = [];
      let canceledSubscriptionIds: string[] = [];
      let resultingUserStatus: AccountStatus = priorUser.status;

      if (decision === "EXECUTED") {
        const { allFarmIds, archivedFarms } =
          await this.repo.archiveOwnedFarmsTx(tx, currentRequest.userId);
        archivedFarmIds = archivedFarms.map((farm) => farm.id);

        for (const farm of archivedFarms) {
          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "FARM_STATUS_UPDATED",
              targetType: "farm",
              targetId: farm.id,
              reason: `Owner account deletion executed (${reqId})`,
              requestId: context.requestId,
              ip: context.ip,
              before: { status: farm.status, version: farm.version },
              after: {
                status: "ARCHIVED",
                version: farm.version + 1,
                source: "ACCOUNT_DELETION",
                deletionRequestId: reqId,
              },
            },
            tx
          );
        }

        const canceledSubscriptions =
          await this.repo.cancelActiveSubscriptionsTx(tx, {
            farmIds: allFarmIds,
            actorAdminId: actor.id,
            deletionRequestId: reqId,
            reason: `Owner account deletion executed (${reqId})`,
          });
        canceledSubscriptionIds = canceledSubscriptions.map(
          (subscription) => subscription.id
        );

        for (const subscription of canceledSubscriptions) {
          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "SUBSCRIPTION_CANCELED",
              targetType: "subscription",
              targetId: subscription.id,
              reason: `Owner account deletion executed (${reqId})`,
              requestId: context.requestId,
              ip: context.ip,
              before: {
                status: subscription.status,
                plan: subscription.plan,
              },
              after: {
                status: "CANCELED",
                plan: subscription.plan,
                source: "ACCOUNT_DELETION",
                deletionRequestId: reqId,
              },
            },
            tx
          );
        }

        revokedSessions = (
          await this.repo.revokeUserSessionsTx(tx, currentRequest.userId)
        ).count;
        anonymizedMemberships = (
          await this.repo.anonymizeDeletedUserMembershipsTx(
            tx,
            currentRequest.userId,
            priorUser.phone
          )
        ).count;
        anonymizedOtpChallenges = (
          await this.repo.anonymizeOtpChallengesTx(
            tx,
            priorUser.phone,
            `deleted:${currentRequest.userId}`
          )
        ).count;
        await this.repo.eraseUserPiiTx(tx, currentRequest.userId);
        resultingUserStatus = "DELETED";
      } else if (decision === "REJECTED") {
        if (
          priorUser.status === "DELETION_PENDING" ||
          priorUser.status === "SUSPENDED"
        ) {
          await this.repo.restoreUserActiveTx(tx, currentRequest.userId);
          resultingUserStatus = "ACTIVE";
        }
      } else {
        revokedSessions = (
          await this.repo.revokeUserSessionsTx(tx, currentRequest.userId)
        ).count;
      }

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "USER_DELETION_REQUEST_DECISION",
          targetType: "account_deletion_request",
          targetId: reqId,
          reason: body.reviewNote,
          requestId: context.requestId,
          ip: context.ip,
          before: {
            status: currentRequest.status,
            userStatus: priorUser.status,
          },
          after: {
            status: updatedRequest.status,
            userStatus: resultingUserStatus,
            ...(decision === "EXECUTED"
              ? {
                  revokedSessions,
                  anonymizedMemberships,
                  anonymizedOtpChallenges,
                  archivedFarmIds,
                  canceledSubscriptionIds,
                }
              : decision === "APPROVED"
                ? { revokedSessions }
                : {}),
          },
        },
        tx
      );

      return updatedRequest;
    });
  }

  async updateUserStatus(
    userId: string,
    body: UpdateUserStatusInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminUserStatusDto> {
    const targetStatus = body.status as AccountStatus;

    const updated = await this.repo.withTransaction(async (tx) => {
      const existing = await this.repo.findUserForStatusTx(tx, userId);
      if (!existing) {
        throw new NotFoundError("User account not found.");
      }
      if (existing.status === "DELETED") {
        throw new ConflictError("Deleted user accounts cannot be modified.");
      }
      if (existing.status === "DELETION_PENDING") {
        throw new ConflictError(
          "Use the account deletion request decision workflow to resolve a pending deletion."
        );
      }

      if (existing.status === targetStatus) {
        return existing;
      }

      const nextUser = await this.repo.updateUserStatusAtomicTx(tx, {
        userId,
        expectedStatus: existing.status,
        status: targetStatus,
        reason: body.reason,
        now: new Date(),
      });
      if (!nextUser) {
        throw new ConflictError(
          "User status changed before the update could be applied."
        );
      }

      let revokedSessions = 0;
      if (targetStatus === "SUSPENDED") {
        revokedSessions = (
          await this.repo.revokeUserSessionsTx(tx, userId)
        ).count;
      }

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action:
            targetStatus === "SUSPENDED"
              ? "USER_SUSPENDED"
              : "USER_REACTIVATED",
          targetType: "user",
          targetId: userId,
          reason: body.reason,
          requestId: context.requestId,
          ip: context.ip,
          before: { status: existing.status },
          after: {
            status: nextUser.status,
            ...(targetStatus === "SUSPENDED" ? { revokedSessions } : {}),
          },
        },
        tx
      );

      return nextUser;
    });

    return toAdminUserStatusDto(updated);
  }

  async getUserDetail(
    userId: string,
    actor: AuthenticatedAdminUser
  ): Promise<AdminUserDetailDto> {
    const detail = await this.repo.findUserDetailById(userId);
    if (!detail) {
      throw new NotFoundError("User account not found.");
    }

    return toAdminUserDetailDto(detail, {
      includeSuspendedReason: actor.permissions.has("platform.users.suspend"),
      includeFarms: actor.permissions.has("platform.farms.read"),
      includeDeletionRequest: actor.permissions.has(
        "platform.users.deletion.review"
      ),
    });
  }

  async verifyUser(
    userId: string,
    body: UserVerificationInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminVerificationDto> {
    const verification = await this.repo.withTransaction(async (tx) => {
      const user = await this.repo.findUserForStatusTx(tx, userId);
      if (!user) {
        throw new NotFoundError("User account not found.");
      }
      if (user.status === "DELETED") {
        throw new ConflictError("Deleted user accounts cannot be verified.");
      }
      if (user.status === "DELETION_PENDING") {
        throw new ConflictError(
          "Pending deletion accounts cannot be verified."
        );
      }

      const latest = await this.repo.findLatestPlatformVerificationTx(
        tx,
        "USER",
        userId
      );
      const record = await this.repo.createUserVerificationRecordTx(tx, {
        userId,
        decision: body.decision as PlatformVerificationDecision,
        evidenceReference: body.evidenceReference,
        reason: body.reason,
        adminId: actor.id,
      });

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "USER_VERIFICATION_RECORDED",
          targetType: "user",
          targetId: userId,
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

    return toAdminVerificationDto(verification);
  }

  async listUserSessions(userId: string): Promise<AdminUserSessionDto[]> {
    const user = await this.repo.findUserReference(userId);
    if (!user) {
      throw new NotFoundError("User account not found.");
    }
    const sessions = await this.repo.listUserSessions(userId);
    return sessions.map((session) => toAdminUserSessionDto(session));
  }

  async revokeUserSessions(
    userId: string,
    body: RevokeUserSessionsInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminUserSessionsRevocationDto> {
    return this.repo.withTransaction(async (tx) => {
      const user = await this.repo.findUserForStatusTx(tx, userId);
      if (!user) {
        throw new NotFoundError("User account not found.");
      }
      if (user.status === "DELETED") {
        throw new ConflictError(
          "Deleted user accounts cannot have sessions modified."
        );
      }

      const now = new Date();
      let revokedCount: number;
      let scope: "SINGLE" | "ALL_ACTIVE";

      if (body.sessionId) {
        const session = await this.repo.findUserSessionForRevocationTx(
          tx,
          userId,
          body.sessionId
        );
        if (!session) {
          throw new NotFoundError("User session not found.");
        }
        if (session.revokedAt !== null || session.expiresAt <= now) {
          throw new ConflictError("User session is no longer active.");
        }
        const revoked = await this.repo.revokeSingleUserSessionAtomicTx(tx, {
          userId,
          sessionId: body.sessionId,
          now,
        });
        if (revoked.count !== 1) {
          throw new ConflictError(
            "User session changed before revocation could be recorded."
          );
        }
        revokedCount = revoked.count;
        scope = "SINGLE";
      } else {
        const revoked = await this.repo.revokeAllActiveUserSessionsTx(tx, {
          userId,
          now,
        });
        revokedCount = revoked.count;
        scope = "ALL_ACTIVE";
      }

      if (revokedCount > 0) {
        await writeAdminAuditLog(
          {
            adminId: actor.id,
            action: "USER_SESSIONS_REVOKED",
            targetType: "user",
            targetId: userId,
            reason: body.reason,
            requestId: context.requestId,
            ip: context.ip,
            after: {
              revokedCount,
              scope,
              sessionId: body.sessionId ?? null,
            },
          },
          tx
        );
      }

      return {
        revokedCount,
        scope,
        sessionId: body.sessionId ?? null,
      };
    });
  }

  async listUserActivity(
    userId: string,
    query: ListUserActivityQuery,
    actor: AuthenticatedAdminUser
  ): Promise<{
    activities: AdminUserActivityDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const user = await this.repo.findUserReference(userId);
    if (!user) {
      throw new NotFoundError("User account not found.");
    }

    const { total, logs } = await this.repo.findUserActivityPage(userId, query);
    const includeDetails = actor.permissions.has("platform.audit.details.read");
    return {
      activities: logs.map((log) =>
        toAdminUserActivityDto(log, { includeDetails })
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
}

export const adminUsersService = new AdminUsersService();
