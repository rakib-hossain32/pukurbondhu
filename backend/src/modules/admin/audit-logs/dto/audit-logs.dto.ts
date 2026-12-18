import type { AuditResult } from "../../../../../generated/prisma/client.js";

export interface AdminAuditLogDto {
  id: string;
  adminId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  requestId: string;
  ipHash: string;
  beforeJson: unknown;
  afterJson: unknown;
  result: AuditResult;
  createdAt: Date;
  admin: {
    id: string;
    displayName: string;
    role: { code: string };
  } | null;
}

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
