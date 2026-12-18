import { describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "../../../common/errors/app-error.js";
import type { AuthenticatedMobileUser } from "../../../types/express.js";
import { StockingService } from "../services/stocking.service.js";
import type { StockingRepository } from "../repositories/stocking.repository.js";

const actor: AuthenticatedMobileUser = {
  id: "user-1",
  phone: "+8801711000001",
  displayNameBn: "মালিক",
  displayNameEn: "Owner",
  locale: "bn",
  sessionId: "sess-1",
};

describe("StockingService transfer ownership validation", () => {
  it("rejects transfers referencing ponds from a different farm", async () => {
    const repo = {
      withTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn({}),
      findPondsInFarmTx: vi.fn().mockResolvedValue([{ id: "pond-a1" }]),
    } as unknown as StockingRepository;

    const service = new StockingService(repo);
    await expect(
      service.transferFish(
        "farm-a",
        actor,
        {
          fromPondId: "pond-a1",
          toPondId: "pond-b1",
          fromCycleId: "cycle-a1",
          toCycleId: "cycle-b1",
          speciesBn: "পাঙ্গাস",
          transferDate: "2026-05-01",
          fishCount: 100,
          estimatedWeightKg: 25,
          notesBn: "",
        },
        "req-1"
      )
    ).rejects.toThrow(ForbiddenError);
  });
});
