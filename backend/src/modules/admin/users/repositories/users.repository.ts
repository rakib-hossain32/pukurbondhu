import {
  AccountStatus,
  DeletionRequestStatus,
  type PlatformVerificationDecision,
  type PlatformVerificationTarget,
  type Prisma,
} from "../../../../../generated/prisma/client.js";
import { ConflictError } from "../../../../common/errors/app-error.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type { ListAdminUsersQuery } from "../validations/users.validation.js";

const VERIFICATION_REVIEWER_SELECT = {
  id: true,
  displayName: true,
  role: { select: { code: true } },
} as const;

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

  async findDeletionRequestForDecisionTx(
    tx: Prisma.TransactionClient,
    reqId: string
  ) {
    await tx.$queryRaw`
      SELECT "id" FROM "account_deletion_requests"
      WHERE "id" = ${reqId}::uuid
      FOR UPDATE
    `;
    return tx.accountDeletionRequest.findUnique({ where: { id: reqId } });
  }

  updateDeletionRequestDecisionTx(
    tx: Prisma.TransactionClient,
    params: {
      reqId: string;
      decision: DeletionRequestStatus;
      adminId: string;
      reviewNote: string;
    }
  ) {
    return tx.accountDeletionRequest
      .updateMany({
      where: {
        id: params.reqId,
        status: { in: ["PENDING", "APPROVED"] },
      },
      data: {
        status: params.decision,
        reviewedByAdminId: params.adminId,
        reviewedAt: new Date(),
        reviewNote: params.reviewNote,
        ...(params.decision === "EXECUTED" ? { executedAt: new Date() } : {}),
      },
      })
      .then(async (result) => {
        if (result.count !== 1) {
          return null;
        }
        return tx.accountDeletionRequest.findUniqueOrThrow({
          where: { id: params.reqId },
        });
      });
  }

  async findUserForDeletionTx(tx: Prisma.TransactionClient, userId: string) {
    await tx.$queryRaw`
      SELECT "id" FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE
    `;
    return tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        phone: true,
        displayNameBn: true,
        displayNameEn: true,
        status: true,
        suspendedAt: true,
        suspendedReason: true,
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
        suspendedReason: null,
        suspendedAt: null,
      },
    });
  }

  anonymizeOtpChallengesTx(
    tx: Prisma.TransactionClient,
    originalPhone: string,
    deletedPhone: string
  ) {
    return tx.otpChallenge.updateMany({
      where: { phone: originalPhone },
      data: { phone: deletedPhone },
    });
  }

  anonymizeDeletedUserMembershipsTx(
    tx: Prisma.TransactionClient,
    userId: string,
    originalPhone: string
  ) {
    return tx.farmMember.updateMany({
      where: {
        OR: [{ userId }, { phone: originalPhone }],
      },
      data: {
        phone: `deleted:${userId}`,
        nameBn: "মুছে ফেলা সদস্য",
        status: "ARCHIVED",
        inviteStatus: "REVOKED",
      },
    });
  }

  restoreUserActiveTx(tx: Prisma.TransactionClient, userId: string) {
    return tx.user.update({
      where: { id: userId },
      data: {
        status: "ACTIVE",
        suspendedReason: null,
        suspendedAt: null,
      },
    });
  }

  async archiveOwnedFarmsTx(tx: Prisma.TransactionClient, userId: string) {
    await tx.$queryRaw`
      SELECT "id" FROM "farms" WHERE "ownerUserId" = ${userId}::uuid FOR UPDATE
    `;
    const farms = await tx.farm.findMany({
      where: { ownerUserId: userId },
      select: { id: true, status: true, version: true },
    });
    const activeFarms = farms.filter((farm) => farm.status === "ACTIVE");
    if (activeFarms.length > 0) {
      const updated = await tx.farm.updateMany({
        where: {
          id: { in: activeFarms.map((farm) => farm.id) },
          status: "ACTIVE",
        },
        data: {
          status: "ARCHIVED",
          version: { increment: 1 },
        },
      });
      if (updated.count !== activeFarms.length) {
        throw new ConflictError(
          "Owned farm state changed before account deletion could complete."
        );
      }
    }
    return {
      allFarmIds: farms.map((farm) => farm.id),
      archivedFarms: activeFarms,
    };
  }

  async cancelActiveSubscriptionsTx(
    tx: Prisma.TransactionClient,
    params: {
      farmIds: string[];
      actorAdminId: string;
      deletionRequestId: string;
      reason: string;
    }
  ) {
    if (params.farmIds.length === 0) {
      return [];
    }

    for (const farmId of params.farmIds) {
      await tx.$queryRaw`
        SELECT "id" FROM "subscriptions" WHERE "farmId" = ${farmId}::uuid FOR UPDATE
      `;
    }

    const activeSubscriptions = await tx.subscription.findMany({
      where: {
        farmId: { in: params.farmIds },
        status: { in: ["TRIALING", "ACTIVE", "PAST_DUE"] },
      },
      select: {
        id: true,
        farmId: true,
        plan: true,
        status: true,
        monthlyPriceBdt: true,
        currency: true,
      },
    });

    for (const subscription of activeSubscriptions) {
      const updated = await tx.subscription.updateMany({
        where: { id: subscription.id, status: subscription.status },
        data: {
          status: "CANCELED",
          autoRenew: false,
          updatedByAdminId: params.actorAdminId,
        },
      });
      if (updated.count !== 1) {
        throw new ConflictError(
          "Subscription changed before account deletion could complete."
        );
      }

      await tx.subscriptionEvent.create({
        data: {
          subscriptionId: subscription.id,
          farmId: subscription.farmId,
          eventType: "SUBSCRIPTION_CANCELED",
          fromPlan: subscription.plan,
          toPlan: subscription.plan,
          fromStatus: subscription.status,
          toStatus: "CANCELED",
          fromAmount: subscription.monthlyPriceBdt,
          toAmount: subscription.monthlyPriceBdt,
          currency: subscription.currency,
          actorAdminId: params.actorAdminId,
          reason: params.reason,
          metadata: {
            source: "ACCOUNT_DELETION",
            deletionRequestId: params.deletionRequestId,
          },
        },
      });
    }

    return activeSubscriptions;
  }

  async findUserForStatusTx(tx: Prisma.TransactionClient, userId: string) {
    await tx.$queryRaw`
      SELECT "id" FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE
    `;
    return tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        phone: true,
        displayNameBn: true,
        status: true,
        suspendedAt: true,
        suspendedReason: true,
      },
    });
  }

  updateUserStatusAtomicTx(
    tx: Prisma.TransactionClient,
    params: {
      userId: string;
      expectedStatus: AccountStatus;
      status: AccountStatus;
      reason: string;
      now: Date;
    }
  ) {
    return tx.user
      .updateMany({
        where: { id: params.userId, status: params.expectedStatus },
        data: {
          status: params.status,
          suspendedReason:
            params.status === "SUSPENDED" ? params.reason : null,
          suspendedAt: params.status === "SUSPENDED" ? params.now : null,
        },
      })
      .then(async (result) => {
        if (result.count !== 1) {
          return null;
        }
        return tx.user.findUniqueOrThrow({
          where: { id: params.userId },
          select: {
            id: true,
            phone: true,
            displayNameBn: true,
            status: true,
          },
        });
      });
  }

  findUserById(userId: string) {
    return getPrisma().user.findUnique({ where: { id: userId } });
  }

  findUserReference(userId: string) {
    return getPrisma().user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });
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

  async findUserDetailById(userId: string) {
    const user = await getPrisma().user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        phone: true,
        displayNameBn: true,
        displayNameEn: true,
        locale: true,
        activeRole: true,
        status: true,
        suspendedAt: true,
        suspendedReason: true,
        lastActiveAt: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { ownedFarms: true, memberships: true } },
        ownedFarms: {
          select: {
            id: true,
            nameBn: true,
            nameEn: true,
            districtBn: true,
            upazilaBn: true,
            status: true,
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        },
        memberships: {
          where: { status: "ACTIVE", inviteStatus: "ACCEPTED" },
          select: {
            role: true,
            farm: {
              select: {
                id: true,
                nameBn: true,
                nameEn: true,
                districtBn: true,
                upazilaBn: true,
                status: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        },
      },
    });
    if (!user) {
      return null;
    }

    const now = new Date();
    const [activeSessionCount, latestVerification, latestDeletionRequest] =
      await Promise.all([
        getPrisma().userSession.count({
          where: {
            userId,
            revokedAt: null,
            expiresAt: { gt: now },
          },
        }),
        this.findLatestPlatformVerification("USER", userId),
        getPrisma().accountDeletionRequest.findFirst({
          where: { userId },
          orderBy: { requestedAt: "desc" },
          select: {
            id: true,
            status: true,
            requestedAt: true,
            scheduledEraseAt: true,
            reviewedAt: true,
            executedAt: true,
          },
        }),
      ]);

    return {
      user,
      activeSessionCount,
      latestVerification,
      latestDeletionRequest,
    };
  }

  findLatestPlatformVerification(
    targetType: PlatformVerificationTarget,
    targetId: string
  ) {
    return getPrisma().platformVerificationRecord.findFirst({
      where: { targetType, targetId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { verifiedByAdmin: { select: VERIFICATION_REVIEWER_SELECT } },
    });
  }

  findLatestPlatformVerificationTx(
    tx: Prisma.TransactionClient,
    targetType: PlatformVerificationTarget,
    targetId: string
  ) {
    return tx.platformVerificationRecord.findFirst({
      where: { targetType, targetId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { verifiedByAdmin: { select: VERIFICATION_REVIEWER_SELECT } },
    });
  }

  createUserVerificationRecordTx(
    tx: Prisma.TransactionClient,
    params: {
      userId: string;
      decision: PlatformVerificationDecision;
      evidenceReference: string;
      reason: string;
      adminId: string;
    }
  ) {
    return tx.platformVerificationRecord.create({
      data: {
        targetType: "USER",
        targetId: params.userId,
        decision: params.decision,
        evidenceReference: params.evidenceReference,
        reason: params.reason,
        verifiedByAdminId: params.adminId,
      },
      include: { verifiedByAdmin: { select: VERIFICATION_REVIEWER_SELECT } },
    });
  }

  listUserSessions(userId: string) {
    return getPrisma().userSession.findMany({
      where: { userId },
      select: {
        id: true,
        deviceId: true,
        expiresAt: true,
        revokedAt: true,
        lastSeenAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  findUserSessionForRevocation(userId: string, sessionId: string) {
    return getPrisma().userSession.findFirst({
      where: { id: sessionId, userId },
      select: { id: true, revokedAt: true, expiresAt: true },
    });
  }

  findUserSessionForRevocationTx(
    tx: Prisma.TransactionClient,
    userId: string,
    sessionId: string
  ) {
    return tx.userSession.findFirst({
      where: { id: sessionId, userId },
      select: { id: true, revokedAt: true, expiresAt: true },
    });
  }

  revokeSingleUserSessionAtomicTx(
    tx: Prisma.TransactionClient,
    params: { userId: string; sessionId: string; now: Date }
  ) {
    return tx.userSession.updateMany({
      where: {
        id: params.sessionId,
        userId: params.userId,
        revokedAt: null,
        expiresAt: { gt: params.now },
      },
      data: { revokedAt: params.now },
    });
  }

  revokeAllActiveUserSessionsTx(
    tx: Prisma.TransactionClient,
    params: { userId: string; now: Date }
  ) {
    return tx.userSession.updateMany({
      where: {
        userId: params.userId,
        revokedAt: null,
        expiresAt: { gt: params.now },
      },
      data: { revokedAt: params.now },
    });
  }

  async findUserActivityPage(
    userId: string,
    query: { page: number; pageSize: number }
  ) {
    const prisma = getPrisma();
    const deletionRequests = await prisma.accountDeletionRequest.findMany({
      where: { userId },
      select: { id: true },
    });
    const deletionRequestIds = deletionRequests.map((request) => request.id);
    const where: Prisma.AdminAuditLogWhereInput = {
      OR: [
        { targetType: "user", targetId: userId },
        ...(deletionRequestIds.length > 0
          ? [
              {
                targetType: "account_deletion_request",
                targetId: { in: deletionRequestIds },
              },
            ]
          : []),
      ],
    };

    const [total, logs] = await Promise.all([
      prisma.adminAuditLog.count({ where }),
      prisma.adminAuditLog.findMany({
        where,
        select: {
          id: true,
          action: true,
          targetType: true,
          targetId: true,
          reason: true,
          result: true,
          beforeJson: true,
          afterJson: true,
          createdAt: true,
          admin: {
            select: {
              id: true,
              displayName: true,
              role: { select: { code: true } },
            },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    return { total, logs };
  }
}

export const adminUsersRepository = new AdminUsersRepository();
