import type { SyncOperation } from "../../../../generated/prisma/client.js";
import type { SyncPushResultItemDto } from "../dto/sync.dto.js";

export function toExistingSyncOpDto(op: SyncOperation): SyncPushResultItemDto {
  return {
    clientMutationId: op.clientMutationId,
    status: op.status,
    ...(op.entityId ? { serverEntityId: op.entityId } : {}),
    cursor: op.cursor.toString(),
    ...(op.errorMessage && op.status === "CONFLICT"
      ? { conflictReason: op.errorMessage }
      : {}),
  };
}
