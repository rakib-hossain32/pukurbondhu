import { describe, expect, it, vi } from "vitest";
import {
  ConflictError,
  InsufficientStockError,
  NotFoundError,
} from "../../../common/errors/app-error.js";
import type { AuthenticatedMobileUser } from "../../../types/express.js";
import { InventoryService } from "../services/inventory.service.js";
import type { InventoryRepository } from "../repositories/inventory.repository.js";

const actor: AuthenticatedMobileUser = {
  id: "user-1",
  phone: "+8801711000001",
  displayNameBn: "মালিক",
  displayNameEn: "Owner",
  locale: "bn",
  sessionId: "sess-1",
};

describe("InventoryService invariants", () => {
  it("rejects cross-farm feedProductId during purchase recording", async () => {
    const repo = {
      withTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn({}),
      findFeedProductInFarmTx: vi.fn().mockResolvedValue(null),
    } as unknown as InventoryRepository;

    const service = new InventoryService(repo);
    await expect(
      service.recordFeedPurchase("farm-a", actor, {
        feedProductId: "product-from-farm-b",
        supplierBn: "মেগা ডিলার",
        purchaseDate: "2026-05-01",
        quantityKg: 50,
        unitCost: 65,
        paymentStatus: "PAID",
        notesBn: "",
      })
    ).rejects.toThrow(NotFoundError);
  });

  it("rejects negative inventory adjustment instead of silently clamping to zero", async () => {
    const repo = {
      withTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn({}),
      findFeedProductInFarmTx: vi.fn().mockResolvedValue({
        id: "prod-1",
        farmId: "farm-a",
        remainingKg: 10,
        pricePerKg: 70,
        version: 1,
      }),
      applyAdjustmentAtomicTx: vi.fn(),
    } as unknown as InventoryRepository;

    const service = new InventoryService(repo);
    await expect(
      service.adjustInventory("farm-a", actor, {
        feedProductId: "prod-1",
        movementType: "SPOILAGE",
        quantityDeltaKg: -15,
        reasonBn: "Damaged stock exceeds balance",
      })
    ).rejects.toThrow(InsufficientStockError);
  });

  it("throws ConflictError when concurrent stock version update fails", async () => {
    const repo = {
      withTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn({}),
      findFeedProductInFarmTx: vi.fn().mockResolvedValue({
        id: "prod-1",
        farmId: "farm-a",
        remainingKg: 50,
        pricePerKg: 70,
        version: 2,
      }),
      applyAdjustmentAtomicTx: vi.fn().mockResolvedValue(false),
    } as unknown as InventoryRepository;

    const service = new InventoryService(repo);
    await expect(
      service.adjustInventory("farm-a", actor, {
        feedProductId: "prod-1",
        movementType: "ADJUSTMENT",
        quantityDeltaKg: -10,
        reasonBn: "Manual recount",
      })
    ).rejects.toThrow(ConflictError);
  });
});
