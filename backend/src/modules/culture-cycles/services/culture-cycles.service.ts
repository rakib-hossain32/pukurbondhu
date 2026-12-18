import { ConflictError, ForbiddenError } from "../../../common/errors/app-error.js";
import type { CultureCycleDto } from "../dto/culture-cycles.dto.js";
import { toCultureCycleDto } from "../mappers/culture-cycles.mapper.js";
import {
  cultureCyclesRepository,
  type CultureCyclesRepository,
} from "../repositories/culture-cycles.repository.js";
import type { CreateCycleInput } from "../validations/culture-cycles.validation.js";

export class CultureCyclesService {
  constructor(
    private readonly repo: CultureCyclesRepository = cultureCyclesRepository
  ) {}

  async listCycles(pondId: string): Promise<CultureCycleDto[]> {
    const cycles = await this.repo.findByPondId(pondId);
    return cycles.map(toCultureCycleDto);
  }

  async createCycle(
    farmId: string,
    pondId: string,
    body: CreateCycleInput
  ): Promise<CultureCycleDto> {
    const cycle = await this.repo.withTransaction(async (tx) => {
      const activeExists = await this.repo.findActiveByPondIdTx(tx, pondId);
      if (activeExists) {
        throw new ConflictError(
          "এই পুকুরে ইতিমধ্যে একটি সক্রিয় চাষ চক্র চলমান রয়েছে।"
        );
      }

      if (body.responsibleMemberId) {
        const member = await this.repo.findMemberInFarmTx(
          tx,
          farmId,
          body.responsibleMemberId
        );
        if (!member) {
          throw new ForbiddenError(
            "দায়িত্বপ্রাপ্ত সদস্য এই খামারের অন্তর্ভুক্ত নন।",
            "CROSS_FARM_REFERENCE_FORBIDDEN"
          );
        }
      }

      return this.repo.createCycleTx(tx, farmId, pondId, body);
    });

    return toCultureCycleDto(cycle);
  }

  async closeCycle(cycleId: string): Promise<CultureCycleDto> {
    const cycle = await this.repo.closeCycleById(cycleId);
    return toCultureCycleDto(cycle);
  }
}

export const cultureCyclesService = new CultureCyclesService();
