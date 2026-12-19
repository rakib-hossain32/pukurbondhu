import type { BackupStatus } from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";

export class AdminBackupRepository {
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
}

export const adminBackupRepository = new AdminBackupRepository();
