import { AuditResult } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";
import { redactSensitiveObject } from "../../../common/middleware/redact-sensitive.js";
import { hashIpAddress } from "../../../common/security/crypto.js";
export async function writeAdminAuditLog(params) {
    const prisma = getPrisma();
    const safeBefore = params.before !== undefined
        ? redactSensitiveObject(params.before)
        : undefined;
    const safeAfter = params.after !== undefined
        ? redactSensitiveObject(params.after)
        : undefined;
    await prisma.adminAuditLog.create({
        data: {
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
    });
}
//# sourceMappingURL=audit-writer.js.map