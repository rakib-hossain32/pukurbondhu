import type { Prisma } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";

export class AuthRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  createOtpChallenge(data: {
    phone: string;
    codeHash: string;
    purpose: "LOGIN" | "ACCOUNT_DELETE";
    expiresAt: Date;
    requestIpHash: string;
  }) {
    return getPrisma().otpChallenge.create({ data });
  }

  findOtpChallengeById(id: string) {
    return getPrisma().otpChallenge.findUnique({ where: { id } });
  }

  incrementOtpAttempts(id: string) {
    return getPrisma().otpChallenge.update({
      where: { id },
      data: { attempts: { increment: 1 } },
    });
  }

  consumeOtpChallenge(tx: Prisma.TransactionClient, id: string) {
    return tx.otpChallenge.update({
      where: { id },
      data: { consumedAt: new Date() },
    });
  }

  upsertMobileUser(
    tx: Prisma.TransactionClient,
    params: {
      phone: string;
      displayNameBn?: string;
      displayNameEn?: string;
    }
  ) {
    return tx.user.upsert({
      where: { phone: params.phone },
      update: {
        lastActiveAt: new Date(),
        ...(params.displayNameBn ? { displayNameBn: params.displayNameBn } : {}),
        ...(params.displayNameEn ? { displayNameEn: params.displayNameEn } : {}),
      },
      create: {
        phone: params.phone,
        displayNameBn: params.displayNameBn ?? "খামার ব্যবহারকারী",
        displayNameEn: params.displayNameEn ?? "Farm Operator",
        lastActiveAt: new Date(),
      },
    });
  }

  acceptPendingFarmInvites(
    tx: Prisma.TransactionClient,
    phone: string,
    userId: string
  ) {
    return tx.farmMember.updateMany({
      where: { phone, userId: null, inviteStatus: "PENDING" },
      data: { userId, inviteStatus: "ACCEPTED" },
    });
  }

  createUserSession(
    tx: Prisma.TransactionClient,
    data: {
      userId: string;
      deviceId: string;
      refreshTokenHash: string;
      expiresAt: Date;
    }
  ) {
    return tx.userSession.create({ data });
  }

  findSessionForAuth(sessionId: string) {
    return getPrisma().userSession.findUnique({
      where: { id: sessionId },
      include: { user: true },
    });
  }

  findSessionByRefreshTokenHash(refreshTokenHash: string) {
    return getPrisma().userSession.findUnique({
      where: { refreshTokenHash },
      include: { user: true },
    });
  }

  rotateSessionRefreshToken(sessionId: string, refreshTokenHash: string) {
    return getPrisma().userSession.update({
      where: { id: sessionId },
      data: {
        refreshTokenHash,
        lastSeenAt: new Date(),
      },
    });
  }

  revokeSessionById(sessionId: string) {
    return getPrisma().userSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
  }

  findPendingDeletionRequest(userId: string) {
    return getPrisma().accountDeletionRequest.findFirst({
      where: { userId, status: "PENDING" },
    });
  }

  createAccountDeletionRequest(
    tx: Prisma.TransactionClient,
    params: {
      userId: string;
      reason: string;
      scheduledEraseAt: Date;
    }
  ) {
    return tx.accountDeletionRequest.create({
      data: {
        userId: params.userId,
        reason: params.reason,
        status: "PENDING",
        scheduledEraseAt: params.scheduledEraseAt,
      },
    });
  }

  markUserDeletionPending(tx: Prisma.TransactionClient, userId: string) {
    return tx.user.update({
      where: { id: userId },
      data: { status: "DELETION_PENDING" },
    });
  }

  revokeAllUserSessions(tx: Prisma.TransactionClient, userId: string) {
    return tx.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

export const authRepository = new AuthRepository();
