import {
  AccountStatus,
  DeletionRequestStatus,
} from "../../../../../generated/prisma/client.js";
import { NotFoundError } from "../../../../common/errors/app-error.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import type {
  AdminDeletionRequestDto,
  AdminUserStatusDto,
  AdminUserSummaryDto,
} from "../dto/users.dto.js";
import {
  toAdminDeletionRequestDto,
  toAdminUserStatusDto,
  toAdminUserSummaryDto,
} from "../mappers/users.mapper.js";
import {
  adminUsersRepository,
  type AdminUsersRepository,
} from "../repositories/users.repository.js";
import type {
  DeletionDecisionInput,
  ListAdminUsersQuery,
  UpdateUserStatusInput,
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

    const updated = await this.repo.withTransaction(async (tx) => {
      const nextReq = await this.repo.updateDeletionRequestTx(tx, {
        reqId,
        decision: body.decision as DeletionRequestStatus,
        adminId: actor.id,
        reviewNote: body.reviewNote,
      });

      if (body.decision === "EXECUTED") {
        await this.repo.eraseUserPiiTx(tx, existing.userId);
        await this.repo.revokeUserSessionsTx(tx, existing.userId);
      } else if (body.decision === "REJECTED") {
        await this.repo.restoreUserActiveTx(tx, existing.userId);
      }

      return nextReq;
    });

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "USER_DELETION_REQUEST_DECISION",
      targetType: "account_deletion_request",
      targetId: reqId,
      reason: body.reviewNote,
      requestId: context.requestId,
      ip: context.ip,
      before: { status: existing.status },
      after: { status: updated.status },
    });

    return updated;
  }

  async updateUserStatus(
    userId: string,
    body: UpdateUserStatusInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminUserStatusDto> {
    const existing = await this.repo.findUserById(userId);
    if (!existing) {
      throw new NotFoundError("User account not found.");
    }

    const updated = await this.repo.withTransaction(async (tx) => {
      const nextUser = await this.repo.updateUserStatusTx(
        tx,
        userId,
        body.status as AccountStatus,
        body.reason
      );

      if (body.status === "SUSPENDED") {
        await this.repo.revokeUserSessionsTx(tx, userId);
      }

      return nextUser;
    });

    await writeAdminAuditLog({
      adminId: actor.id,
      action:
        body.status === "SUSPENDED" ? "USER_SUSPENDED" : "USER_REACTIVATED",
      targetType: "user",
      targetId: userId,
      reason: body.reason,
      requestId: context.requestId,
      ip: context.ip,
      before: { status: existing.status },
      after: { status: updated.status },
    });

    return toAdminUserStatusDto(updated);
  }
}

export const adminUsersService = new AdminUsersService();
