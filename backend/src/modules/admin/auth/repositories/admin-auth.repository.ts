import type { Prisma } from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";

export class AdminAuthRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findAdminByEmailWithRoleAndMfa(email: string) {
    return getPrisma().adminAccount.findUnique({
      where: { email },
      include: {
        role: {
          include: {
            permissions: { include: { permission: true } },
          },
        },
        mfa: true,
      },
    });
  }

  findAdminByIdWithMfa(adminId: string) {
    return getPrisma().adminAccount.findUnique({
      where: { id: adminId },
      include: { mfa: true },
    });
  }

  recordFailedAttempt(
    adminId: string,
    failedLoginAttempts: number,
    lockedUntil: Date | null
  ) {
    return getPrisma().adminAccount.update({
      where: { id: adminId },
      data: { failedLoginAttempts, lockedUntil },
    });
  }

  resetFailedAttempts(adminId: string) {
    return getPrisma().adminAccount.update({
      where: { id: adminId },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  }

  createSession(data: {
    adminId: string;
    tokenHash: string;
    mfaVerified: boolean;
    ipHash: string;
    userAgent: string;
    expiresAt: Date;
  }) {
    return getPrisma().adminSession.create({ data });
  }

  async bindChallengeSessionToken(
    sessionId: string,
    tokenHash: string
  ): Promise<boolean> {
    const result = await getPrisma().adminSession.updateMany({
      where: {
        id: sessionId,
        mfaVerified: false,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { tokenHash },
    });
    return result.count === 1;
  }

  async finalizePasswordLogin(
    sessionId: string,
    adminId: string,
    tokenHash: string
  ): Promise<void> {
    await this.withTransaction(async (tx) => {
      await tx.adminSession.update({
        where: { id: sessionId },
        data: { tokenHash },
      });
      await tx.adminAccount.update({
        where: { id: adminId },
        data: { lastLoginAt: new Date() },
      });
    });
  }

  upsertMfaEnrollment(
    adminId: string,
    secretEncrypted: string,
    recoveryCodeHashes: string[]
  ) {
    return getPrisma().adminMFA.upsert({
      where: { adminId },
      update: {
        secretEncrypted,
        isEnabled: false,
        recoveryCodeHashes,
        verifiedAt: null,
      },
      create: {
        adminId,
        secretEncrypted,
        isEnabled: false,
        recoveryCodeHashes,
      },
    });
  }

  findSessionWithAdminAndMfa(sessionId: string) {
    return getPrisma().adminSession.findUnique({
      where: { id: sessionId },
      include: {
        admin: {
          include: {
            role: {
              include: {
                permissions: { include: { permission: true } },
              },
            },
            mfa: true,
          },
        },
      },
    });
  }

  enableMfaTx(
    tx: Prisma.TransactionClient,
    params: {
      mfaId: string;
      verifiedAt: Date;
      recoveryCodeHashes?: string[];
    }
  ) {
    return tx.adminMFA.update({
      where: { id: params.mfaId },
      data: {
        isEnabled: true,
        verifiedAt: params.verifiedAt,
        ...(params.recoveryCodeHashes !== undefined
          ? { recoveryCodeHashes: params.recoveryCodeHashes }
          : {}),
      },
    });
  }

  activateMfaSessionTx(
    tx: Prisma.TransactionClient,
    params: {
      sessionId: string;
      expectedTokenHash: string;
      tokenHash: string;
      expiresAt: Date;
    }
  ) {
    return tx.adminSession.updateMany({
      where: {
        id: params.sessionId,
        tokenHash: params.expectedTokenHash,
        mfaVerified: false,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: {
        mfaVerified: true,
        mfaVerifiedAt: new Date(),
        stepUpVerifiedAt: new Date(),
        mfaFailedAttempts: 0,
        tokenHash: params.tokenHash,
        expiresAt: params.expiresAt,
      },
    });
  }

  async consumeRecoveryCodeTx(
    tx: Prisma.TransactionClient,
    mfaId: string,
    recoveryHash: string
  ): Promise<boolean> {
    const current = await tx.adminMFA.findUnique({
      where: { id: mfaId },
      select: { recoveryCodeHashes: true },
    });
    if (!current || !current.recoveryCodeHashes.includes(recoveryHash)) {
      return false;
    }
    const remaining = current.recoveryCodeHashes.filter(
      (hash) => hash !== recoveryHash
    );
    const updated = await tx.adminMFA.updateMany({
      where: {
        id: mfaId,
        recoveryCodeHashes: { equals: current.recoveryCodeHashes },
      },
      data: { recoveryCodeHashes: remaining },
    });
    return updated.count === 1;
  }

  updateStepUpVerifiedAtTx(tx: Prisma.TransactionClient, sessionId: string) {
    return tx.adminSession.update({
      where: { id: sessionId },
      data: { stepUpVerifiedAt: new Date(), mfaFailedAttempts: 0 },
    });
  }

  async changePasswordAndRevokeSessionsTx(
    tx: Prisma.TransactionClient,
    adminId: string,
    passwordHash: string,
    revocationReason: string
  ): Promise<void> {
    await tx.adminAccount.update({
      where: { id: adminId },
      data: { passwordHash },
    });
    await tx.adminSession.updateMany({
      where: { adminId, revokedAt: null },
      data: { revokedAt: new Date(), revocationReason },
    });
  }

  incrementMfaFailedAttempts(sessionId: string): Promise<number> {
    return getPrisma().$transaction(async (tx) => {
      const updated = await tx.adminSession.update({
        where: { id: sessionId },
        data: { mfaFailedAttempts: { increment: 1 } },
        select: { mfaFailedAttempts: true },
      });
      return updated.mfaFailedAttempts;
    });
  }

  failMfaSession(sessionId: string, reason: string) {
    return getPrisma().adminSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date(), revocationReason: reason },
    });
  }

  updateStepUpVerifiedAt(sessionId: string) {
    return getPrisma().adminSession.update({
      where: { id: sessionId },
      data: { stepUpVerifiedAt: new Date(), mfaFailedAttempts: 0 },
    });
  }

  touchLastLoginTx(tx: Prisma.TransactionClient, adminId: string) {
    return tx.adminAccount.update({
      where: { id: adminId },
      data: { lastLoginAt: new Date() },
    });
  }

  findSessionsByAdminId(adminId: string) {
    return getPrisma().adminSession.findMany({
      where: { adminId },
      select: {
        id: true,
        mfaVerified: true,
        stepUpVerifiedAt: true,
        userAgent: true,
        expiresAt: true,
        revokedAt: true,
        revocationReason: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 25,
    });
  }

  findSessionById(sessionId: string) {
    return getPrisma().adminSession.findUnique({ where: { id: sessionId } });
  }

  revokeSession(sessionId: string, revocationReason: string) {
    return getPrisma().adminSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date(), revocationReason },
    });
  }

  revokeAllSessionsForAdmin(adminId: string, revocationReason: string) {
    return getPrisma().adminSession.updateMany({
      where: { adminId, revokedAt: null },
      data: { revokedAt: new Date(), revocationReason },
    });
  }
}

export const adminAuthRepository = new AdminAuthRepository();
