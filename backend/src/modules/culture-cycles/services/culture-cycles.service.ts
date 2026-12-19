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
    try {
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
    } catch (error) {
      if ((error as { code?: unknown }).code === "P2002") {
        throw new ConflictError(
          "\u098f\u0987 \u09aa\u09c1\u0995\u09c1\u09b0\u09c7 \u0987\u09a4\u09bf\u09ae\u09a7\u09cd\u09af\u09c7 \u098f\u0995\u099f\u09bf \u09b8\u0995\u09cd\u09b0\u09bf\u09df \u099a\u09be\u09b7 \u099a\u0995\u09cd\u09b0 \u099a\u09b2\u09ae\u09be\u09a8 \u09b0\u09df\u09c7\u099b\u09c7\u0964"
        );
      }
      throw error;
    }
  }

  async closeCycle(cycleId: string): Promise<CultureCycleDto> {
    const cycle = await this.repo.closeCycleById(cycleId);
    return toCultureCycleDto(cycle);
  }
}

export const cultureCyclesService = new CultureCyclesService();
