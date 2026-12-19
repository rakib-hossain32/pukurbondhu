import { Prisma } from "../../../generated/prisma/client.js";
import { ConflictError } from "../../common/errors/app-error.js";
import { sha256Hex } from "../../common/security/crypto.js";

export async function runWithIdempotency<T>(
  tx: Prisma.TransactionClient,
  params: {
    scopeKey: string;
    idempotencyKey?: string;
    payload: unknown;
    execute: () => Promise<{ statusCode: number; body: T }>;
  }
): Promise<{ statusCode: number; body: T; replayed: boolean }> {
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
      throw new ConflictError(
        "একই Idempotency-Key ভিন্ন তথ্যের সাথে ব্যবহার করা হয়েছে।",
        { idempotencyKey: params.idempotencyKey }
      );
    }
    return {
      statusCode: existing.statusCode,
      body: existing.responseJson as T,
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
      responseJson: result.body as Prisma.InputJsonValue,
    },
  });

  return { ...result, replayed: false };
}
