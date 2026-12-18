import type { FeedLog } from "../../../../generated/prisma/client.js";
import type { FeedLogCreatedDto } from "../dto/feed.dto.js";

export { toFeedProductDto } from "../../inventory/mappers/inventory.mapper.js";

export function toFeedLogCreatedDto(params: {
  feedLog: FeedLog;
  movementId: string;
  clientMutationId?: string | null;
}): FeedLogCreatedDto {
  return {
    id: params.feedLog.id,
    clientMutationId: params.clientMutationId ?? null,
    syncStatus: "SYNCED",
    inventoryMovementId: params.movementId,
    createdAt: params.feedLog.createdAt.toISOString(),
  };
}
