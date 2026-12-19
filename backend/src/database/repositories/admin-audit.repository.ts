import type { AuditResult, Prisma } from "../../../generated/prisma/client.js";
import { getPrisma } from "../prisma-client.js";

export type AdminAuditWriteClient = Pick<Prisma.TransactionClient, "adminAuditLog">;

export interface CreateAdminAuditEntryData {
  adminId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  requestId: string;
  ipHash: string;
  beforeJson?: Prisma.InputJsonValue;
  afterJson?: Prisma.InputJsonValue;
  result: AuditResult;
}

export class AdminAuditRepository {
  createEntry(
    data: CreateAdminAuditEntryData,
    client: AdminAuditWriteClient = getPrisma()
  ) {
    return client.adminAuditLog.create({ data });
  }
}

export const adminAuditRepository = new AdminAuditRepository();
