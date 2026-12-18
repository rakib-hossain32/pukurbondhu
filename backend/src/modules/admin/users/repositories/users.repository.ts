import {
  AccountStatus,
  DeletionRequestStatus,
  type Prisma,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type { ListAdminUsersQuery } from "../validations/users.validation.js";

export class AdminUsersRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  async searchUsers(query: ListAdminUsersQuery) {
    const prisma = getPrisma();
    const where: Prisma.UserWhereInput = {
      ...(query.status ? { status: query.status as AccountStatus } : {}),
      ...(query.q
        ? {
            OR: [
              { displayNameBn: { contains: query.q, mode: "insensitive" } },
              { displayNameEn: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [total, rawUsers] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select: {
          id: true,
          phone: true,
          displayNameBn: true,
          displayNameEn: true,
          locale: true,
          activeRole: true,
          status: true,
          lastActiveAt: true,
          createdAt: true,
          _count: { select: { ownedFarms: true, memberships: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return { total, rawUsers };
  }

  findDeletionRequests() {
    return getPrisma().accountDeletionRequest.findMany({
      include: {
        user: {
          select: {
            id: true,
            phone: true,
            displayNameBn: true,
            displayNameEn: true,
            status: true,
          },
        },
      },
      orderBy: { requestedAt: "desc" },
      take: 50,
    });
  }

  findDeletionRequestById(reqId: string) {
    return getPrisma().accountDeletionRequest.findUnique({
      where: { id: reqId },
    });
  }

  updateDeletionRequestTx(
    tx: Prisma.TransactionClient,
    params: {
      reqId: string;
      decision: DeletionRequestStatus;
      adminId: string;
      reviewNote: string;
    }
  ) {
    return tx.accountDeletionRequest.update({
      where: { id: params.reqId },
      data: {
        status: params.decision,
        reviewedByAdminId: params.adminId,
        reviewedAt: new Date(),
        reviewNote: params.reviewNote,
        ...(params.decision === "EXECUTED" ? { executedAt: new Date() } : {}),
      },
    });
  }

  eraseUserPiiTx(tx: Prisma.TransactionClient, userId: string) {
    return tx.user.update({
      where: { id: userId },
      data: {
        status: "DELETED",
        phone: `deleted:${userId}`,
        displayNameBn: "মুছে ফেলা ব্যবহারকারী",
        displayNameEn: "Deleted User",
      },
    });
  }

  restoreUserActiveTx(tx: Prisma.TransactionClient, userId: string) {
    return tx.user.update({
      where: { id: userId },
      data: { status: "ACTIVE" },
    });
  }

  findUserById(userId: string) {
    return getPrisma().user.findUnique({ where: { id: userId } });
  }

  updateUserStatusTx(
    tx: Prisma.TransactionClient,
    userId: string,
    status: AccountStatus,
    reason: string
  ) {
    return tx.user.update({
      where: { id: userId },
      data: {
        status,
        suspendedReason: status === "SUSPENDED" ? reason : null,
        suspendedAt: status === "SUSPENDED" ? new Date() : null,
      },
    });
  }

  revokeUserSessionsTx(tx: Prisma.TransactionClient, userId: string) {
    return tx.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

export const adminUsersRepository = new AdminUsersRepository();
