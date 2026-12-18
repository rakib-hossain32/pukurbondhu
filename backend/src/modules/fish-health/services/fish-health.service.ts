import { NotFoundError } from "../../../common/errors/app-error.js";
import type { AuthenticatedMobileUser } from "../../../types/express.js";
import type { MortalityLogDto } from "../dto/fish-health.dto.js";
import { toMortalityLogDto } from "../mappers/fish-health.mapper.js";
import {
  fishHealthRepository,
  type FishHealthRepository,
} from "../repositories/fish-health.repository.js";
import type { MortalityLogInput } from "../validations/fish-health.validation.js";

export class FishHealthService {
  constructor(
    private readonly repo: FishHealthRepository = fishHealthRepository
  ) {}

  async createMortalityLog(
    cycleId: string,
    actor: AuthenticatedMobileUser,
    body: MortalityLogInput
  ): Promise<MortalityLogDto> {
    const cycle = await this.repo.findCycleById(cycleId);
    if (!cycle) {
      throw new NotFoundError("চাষ চক্রটি খুঁজে পাওয়া যায়নি।");
    }

    const log = await this.repo.createMortalityLog({
      farmId: cycle.farmId,
      pondId: cycle.pondId,
      cycleId,
      recordedByUserId: actor.id,
      recordedByBn: actor.displayNameBn,
      body,
    });

    return toMortalityLogDto(log);
  }
}

export const fishHealthService = new FishHealthService();
