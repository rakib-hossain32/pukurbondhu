import type {
  BackupStatus,
  Prisma,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";

export class AdminBackupRepository {
  withTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findLatest() {
    return getPrisma().backupRecord.findFirst({
      orderBy: { createdAt: "desc" },
    });
  }

  countAll() {
    return getPrisma().backupRecord.count();
  }

  findHistory(take: number) {
    return getPrisma().backupRecord.findMany({
      include: {
        initiatedByAdmin: { select: { id: true, displayName: true } },
      },
      orderBy: { createdAt: "desc" },
      take,
    });
  }

  findVerifiedCandidates(take: number) {
    return getPrisma().backupRecord.findMany({
      where: {
        status: "VERIFIED",
        completedAt: { not: null },
        sizeBytes: { gt: 0n },
        checksumSha256: { not: null },
        provider: { not: "NONE" },
      },
      orderBy: { createdAt: "desc" },
      take,
    });
  }

  createRecord(data: {
    backupType: string;
    provider: string;
    status: BackupStatus;
    initiatedByAdminId: string;
    notes: string;
    completedAt: Date;
  }) {
    return getPrisma().backupRecord.create({ data });
  }

  createRecordTx(
    tx: Prisma.TransactionClient,
    data: {
      backupType: string;
      provider: string;
      status: BackupStatus;
      initiatedByAdminId: string;
      notes: string;
      completedAt: Date;
    }
  ) {
    return tx.backupRecord.create({ data });
  }
}

export const adminBackupRepository = new AdminBackupRepository();
