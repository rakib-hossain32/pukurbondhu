import { NotFoundError } from "../../../common/errors/app-error.js";
import {
  formatMinorUnits,
  multiplyDecimalToMinorUnits,
} from "../../../common/domain/money.js";
import type { AuthenticatedMobileUser } from "../../../types/express.js";
import type { HarvestDto } from "../dto/harvest.dto.js";
import { toHarvestDto } from "../mappers/harvest.mapper.js";
import {
  harvestRepository,
  type HarvestRepository,
} from "../repositories/harvest.repository.js";
import type { CreateHarvestInput } from "../validations/harvest.validation.js";

export class HarvestService {
  constructor(private readonly repo: HarvestRepository = harvestRepository) {}

  async createHarvest(
    cycleId: string,
    actor: AuthenticatedMobileUser,
    body: CreateHarvestInput,
    requestId: string
  ): Promise<HarvestDto> {
    const created = await this.repo.withTransaction(async (tx) => {
      const cycle = await this.repo.findCycleByIdTx(tx, cycleId);
      if (!cycle) {
        throw new NotFoundError("চাষ চক্রটি খুঁজে পাওয়া যায়নি।");
      }

      const avgWeightG = Number(
        ((body.totalWeightKg * 1000) / body.fishCount).toFixed(3)
      );
      const grossTotalMinor = multiplyDecimalToMinorUnits(
        body.totalWeightKg,
        3,
        body.pricePerKg,
        2,
        2
      );
      const grossTotal = formatMinorUnits(grossTotalMinor);

      const harvest = await this.repo.createHarvestTx(tx, {
        farmId: cycle.farmId,
        pondId: cycle.pondId,
        cycleId,
        avgWeightG,
        grossTotal,
        recordedByUserId: actor.id,
        recordedByBn: actor.displayNameBn,
        body,
      });

      if (body.closeCycle || body.harvestType === "FINAL") {
        await this.repo.closeCycleTx(tx, cycleId, new Date(body.harvestDate));
      }

      await this.repo.createHarvestAuditEventTx(tx, {
        farmId: cycle.farmId,
        harvestId: harvest.id,
        actionBn:
          body.harvestType === "FINAL" ? "চূড়ান্ত আহরণ" : "আংশিক আহরণ",
        actorUserId: actor.id,
        actorNameBn: actor.displayNameBn,
        nextJson: {
          harvestType: body.harvestType,
          totalWeightKg: body.totalWeightKg,
        },
        requestId,
      });

      return harvest;
    });

    return toHarvestDto(created);
  }
}

export const harvestService = new HarvestService();
