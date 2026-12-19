import type { AuditResult } from "../../../generated/prisma/client.js";

export interface WriteAdminAuditParams {
  adminId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  requestId: string;
  ip?: string;
  before?: unknown;
  after?: unknown;
  result?: AuditResult;
}
