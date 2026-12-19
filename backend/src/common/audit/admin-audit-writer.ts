import { AuditResult, type Prisma } from "../../../generated/prisma/client.js";
import {
  adminAuditRepository,
  type AdminAuditWriteClient,
} from "../../database/repositories/admin-audit.repository.js";
import { redactSensitiveObject } from "../middleware/redact-sensitive.js";
import { hashIpAddress } from "../security/crypto.js";
import type { WriteAdminAuditParams } from "./types.js";

export async function writeAdminAuditLog(
  params: WriteAdminAuditParams,
  client?: AdminAuditWriteClient
): Promise<void> {
  const safeBefore =
    params.before !== undefined
      ? (redactSensitiveObject(params.before) as Prisma.InputJsonValue)
      : undefined;
  const safeAfter =
    params.after !== undefined
      ? (redactSensitiveObject(params.after) as Prisma.InputJsonValue)
      : undefined;

  await adminAuditRepository.createEntry(
    {
      adminId: params.adminId,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      reason: params.reason,
      requestId: params.requestId,
      ipHash: hashIpAddress(params.ip),
      beforeJson: safeBefore,
      afterJson: safeAfter,
      result: params.result ?? AuditResult.SUCCESS,
    },
    client
  );
}
