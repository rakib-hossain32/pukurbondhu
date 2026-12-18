import { AreaUnit, FarmRole } from "../../../../generated/prisma/client.js";
import { describe, expect, it, vi } from "vitest";
import { ConflictError } from "../../../common/errors/app-error.js";
import { PondsService } from "../services/ponds.service.js";
import type { PondsRepository } from "../repositories/ponds.repository.js";

describe("PondsService", () => {
  it("computes worker-scoped counts without leaking unassigned farm ponds", async () => {
    const repo = {
      findPondsWithActiveCycles: vi.fn().mockResolvedValue([
        {
          id: "pond-assigned",
          farmId: "farm-1",
          nameBn: "পুকুর ১",
          nameEn: "Pond 1",
          areaValue: 50,
          areaUnit: AreaUnit.DECIMAL,
          areaDecimal: 50,
          waterDepthFt: null,
          pondTypeBn: "মাটির পুকুর",
          cultureSystemBn: "আধা-নিবিড়",
          locationBn: "",
          status: "ACTIVE",
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
          cycles: [{ id: "c1", nameBn: "চক্র ১", speciesBn: "পাঙ্গাস", speciesEn: "Pangas", status: "ACTIVE", startDate: new Date() }],
        },
      ]),
    } as unknown as PondsRepository;

    const service = new PondsService(repo);
    const result = await service.listPonds(
      "farm-1",
      {
        farmId: "farm-1",
        role: FarmRole.WORKER,
        memberId: "m1",
        assignedPondIds: ["pond-assigned"],
      },
      {}
    );

    expect(result.counts).toEqual({
      all: 1,
      active: 1,
      archived: 0,
      activeCycle: 1,
    });
    expect(result.ponds).toHaveLength(1);
  });

  it("throws ConflictError when atomic version update detects concurrent modification", async () => {
    const existing = {
      id: "pond-1",
      farmId: "farm-1",
      areaValue: 50,
      areaUnit: AreaUnit.DECIMAL,
      version: 3,
    };
    const repo = {
      withTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn({}),
      findPondByIdTx: vi.fn().mockResolvedValue(existing),
      updatePondAtomicVersionTx: vi.fn().mockResolvedValue(null),
    } as unknown as PondsRepository;

    const service = new PondsService(repo);
    await expect(
      service.updatePond("pond-1", { nameBn: "আপডেট পুকুর", baseVersion: 2 })
    ).rejects.toThrow(ConflictError);
  });
});
