import { describe, expect, it, vi } from "vitest";
import { ForbiddenError, NotFoundError } from "../../../common/errors/app-error.js";
import { FarmMembersService } from "../services/farm-members.service.js";
import type { FarmMembersRepository } from "../repositories/farm-members.repository.js";

describe("FarmMembersService cross-farm isolation", () => {
  it("rejects updating pond scopes when member does not belong to target farm", async () => {
    const repo = {
      withTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn({}),
      findMemberInFarm: vi.fn().mockResolvedValue(null),
      findValidPondsInFarm: vi.fn(),
      overwritePondScopes: vi.fn(),
    } as unknown as FarmMembersRepository;

    const service = new FarmMembersService(repo);
    await expect(
      service.updateMemberPondScopes("farm-a", "member-from-farm-b", {
        pondIds: ["pond-1"],
      })
    ).rejects.toThrow(NotFoundError);
  });

  it("rejects assigning pond IDs outside the target farm", async () => {
    const repo = {
      withTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn({}),
      findMemberInFarm: vi.fn().mockResolvedValue({ id: "member-1", farmId: "farm-a" }),
      findValidPondsInFarm: vi.fn().mockResolvedValue([]),
      overwritePondScopes: vi.fn(),
    } as unknown as FarmMembersRepository;

    const service = new FarmMembersService(repo);
    await expect(
      service.updateMemberPondScopes("farm-a", "member-1", {
        pondIds: ["pond-from-other-farm"],
      })
    ).rejects.toThrow(ForbiddenError);
  });
});
