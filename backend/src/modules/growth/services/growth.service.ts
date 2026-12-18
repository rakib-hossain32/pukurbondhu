import { NotFoundError } from "../../../common/errors/app-error.js";
import type { AuthenticatedMobileUser } from "../../../types/express.js";
import type { GrowthSampleDto } from "../dto/growth.dto.js";
import { toGrowthSampleDto } from "../mappers/growth.mapper.js";
import {
  growthRepository,
  type GrowthRepository,
} from "../repositories/growth.repository.js";
import type { GrowthSampleInput } from "../validations/growth.validation.js";

export class GrowthService {
  constructor(private readonly repo: GrowthRepository = growthRepository) {}

  async createGrowthSample(
    cycleId: string,
    actor: AuthenticatedMobileUser,
    body: GrowthSampleInput
  ): Promise<GrowthSampleDto> {
    const cycle = await this.repo.findCycleById(cycleId);
    if (!cycle) {
      throw new NotFoundError("চাষ চক্রটি খুঁজে পাওয়া যায়নি।");
    }

    const avgWeightG = Number(
      ((body.totalSampleWeightKg * 1000) / body.sampleCount).toFixed(3)
    );
    const prev = await this.repo.findPreviousAvgWeight(cycleId);

    const sample = await this.repo.createGrowthSample({
      farmId: cycle.farmId,
      pondId: cycle.pondId,
      cycleId,
      avgWeightG,
      prevAvgWeightG: prev ? Number(prev.avgWeightG) : null,
      recordedByUserId: actor.id,
      recordedByBn: actor.displayNameBn,
      body,
    });

    return toGrowthSampleDto(sample);
  }
}

export const growthService = new GrowthService();
