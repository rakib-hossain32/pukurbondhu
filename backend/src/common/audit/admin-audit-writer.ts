import { AuditResult, type Prisma } from "../../../generated/prisma/client.js";
import {
  adminAuditRepository,
  type AdminAuditWriteClient,
} from "../../database/repositories/admin-audit.repository.js";
import { AuditPersistenceError } from "../errors/app-error.js";
import { logger } from "../logging/logger.js";
import { hashIpAddress } from "../security/crypto.js";
import {
  redactSensitiveText,
  redactSensitiveValue,
} from "../security/redact-text.js";
import type { WriteAdminAuditParams } from "./types.js";

const AUDIT_REASON_MAX_LENGTH = 500;

export async function writeAdminAuditLog(
  params: WriteAdminAuditParams,
  client?: AdminAuditWriteClient
): Promise<void> {
  const safeBefore =
    params.before !== undefined
      ? (redactSensitiveValue(params.before) as Prisma.InputJsonValue)
      : undefined;
  const safeAfter =
    params.after !== undefined
      ? (redactSensitiveValue(params.after) as Prisma.InputJsonValue)
      : undefined;
  const safeReason =
    redactSensitiveText(params.reason, AUDIT_REASON_MAX_LENGTH) ?? "";

  try {
    await adminAuditRepository.createEntry(
      {
        adminId: params.adminId,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId,
        reason: safeReason,
        requestId: params.requestId,
        ipHash: hashIpAddress(params.ip),
        beforeJson: safeBefore,
        afterJson: safeAfter,
        result: params.result ?? AuditResult.SUCCESS,
      },
      client
    );
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logger.error("admin_audit_write_failed", {
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      requestId: params.requestId,
      adminId: params.adminId,
      errorName: err instanceof Error ? err.name : typeof err,
      error: redactSensitiveText(errorMessage, 300) ?? "Unknown audit write error",
    });
    throw new AuditPersistenceError();
  }
}
