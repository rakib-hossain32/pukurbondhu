import type { AuditResult } from "../../../../../generated/prisma/client.js";
import type { WriteAdminAuditParams } from "../../../../common/audit/types.js";

export type { WriteAdminAuditParams };

export interface AdminAuditLogDto {
  id: string;
  adminId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  requestId: string;
  ipHash: string;
  beforeJson?: unknown;
  afterJson?: unknown;
  result: AuditResult;
  createdAt: Date;
  admin: {
    id: string;
    displayName: string;
    role: { code: string };
  } | null;
}

