import { ConflictError } from "../errors/app-error.js";
import { sha256Hex } from "../security/crypto.js";
export async function runWithIdempotency(tx, params) {
    if (!params.idempotencyKey) {
        const result = await params.execute();
        return { ...result, replayed: false };
    }
    const scopedKey = `${params.scopeKey}:${params.idempotencyKey}`;
    const requestHash = sha256Hex(params.payload);
    const existing = await tx.idempotencyRecord.findUnique({
        where: { idempotencyKey: scopedKey },
    });
    if (existing) {
        if (existing.requestHash !== requestHash) {
            throw new ConflictError("একই Idempotency-Key ভিন্ন তথ্যের সাথে ব্যবহার করা হয়েছে।", { idempotencyKey: params.idempotencyKey });
        }
        return {
            statusCode: existing.statusCode,
            body: existing.responseJson,
            replayed: true,
        };
    }
    const result = await params.execute();
    await tx.idempotencyRecord.create({
        data: {
            scopeKey: params.scopeKey,
            idempotencyKey: scopedKey,
            requestHash,
            statusCode: result.statusCode,
            responseJson: result.body,
        },
    });
    return { ...result, replayed: false };
}
//# sourceMappingURL=idempotency.js.map