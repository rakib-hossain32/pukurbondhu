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

  finalizePasswordLogin(sessionId: string, adminId: string, tokenHash: string) {
    const prisma = getPrisma();
    return Promise.all([
      prisma.adminSession.update({
        where: { id: sessionId },
        data: { tokenHash },
      }),
      prisma.adminAccount.update({
        where: { id: adminId },
        data: { lastLoginAt: new Date() },
      }),
    ]);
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
    params: { mfaId: string; verifiedAt: Date; recoveryCodeHashes: string[] }
  ) {
    return tx.adminMFA.update({
      where: { id: params.mfaId },
      data: {
        isEnabled: true,
        verifiedAt: params.verifiedAt,
        recoveryCodeHashes: params.recoveryCodeHashes,
      },
    });
  }

  activateMfaSessionTx(
    tx: Prisma.TransactionClient,
    params: { sessionId: string; tokenHash: string; expiresAt: Date }
  ) {
    return tx.adminSession.update({
      where: { id: params.sessionId },
      data: {
        mfaVerified: true,
        tokenHash: params.tokenHash,
        expiresAt: params.expiresAt,
      },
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
}

export const adminAuthRepository = new AdminAuthRepository();
