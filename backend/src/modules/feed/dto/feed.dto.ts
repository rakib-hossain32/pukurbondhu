export interface FeedLogCreatedDto {
  id: string;
  clientMutationId: string | null;
  syncStatus: "SYNCED";
  inventoryMovementId: string;
  createdAt: string;
}

export type { FeedProductDto } from "../../inventory/dto/inventory.dto.js";
