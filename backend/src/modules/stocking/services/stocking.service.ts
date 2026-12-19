import { WeightUnit, type Prisma } from "../../../../generated/prisma/client.js";
import {
  calcInitialBiomassKg,
  normalizeWeightToGrams,
} from "../../../common/domain/calculations.js";
import {
  formatMinorUnits,
  multiplyDecimalToMinorUnits,
} from "../../../common/domain/money.js";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../../common/errors/app-error.js";
import type { AuthenticatedMobileUser } from "../../../types/express.js";
import type { FishTransferDto, StockingEventDto } from "../dto/stocking.dto.js";
import {
  toFishTransferDto,
  toStockingEventDto,
} from "../mappers/stocking.mapper.js";
import {
  stockingRepository,
  type StockingRepository,
} from "../repositories/stocking.repository.js";
import type { CreateStockingInput, TransferInput } from "../validations/stocking.validation.js";

export class StockingService {
  constructor(
    private readonly repo: StockingRepository = stockingRepository
  ) {}

  async createStockingEvent(
    cycleId: string,
    actor: AuthenticatedMobileUser,
    body: CreateStockingInput
  ): Promise<StockingEventDto> {
    const cycle = await this.repo.findCycleById(cycleId);
    if (!cycle) {
      throw new NotFoundError("চাষ চক্রটি খুঁজে পাওয়া যায়নি।");
    }

    const avgWeightG = normalizeWeightToGrams(
      body.avgInitialWeight,
      body.weightUnit as WeightUnit
    );
    const initialBiomassKg = calcInitialBiomassKg(
      body.fingerlingCount,
      avgWeightG
    );
    const totalCostMinor = multiplyDecimalToMinorUnits(
      body.fingerlingCount,
      0,
      body.unitPrice,
      2,
      2
    );
    const totalCost = formatMinorUnits(totalCostMinor);

    const stocking = await this.repo.createStockingEvent({
      farmId: cycle.farmId,
      pondId: cycle.pondId,
      cycleId,
      avgWeightG,
      initialBiomassKg,
      totalCost,
      createdByUserId: actor.id,
      body,
    });

    return toStockingEventDto(stocking);
  }

  async transferFish(
    farmId: string,
    actor: AuthenticatedMobileUser,
    body: TransferInput,
    requestId: string
  ): Promise<FishTransferDto> {
    if (body.fromCycleId === body.toCycleId) {
      throw new ValidationError("একই চাষ চক্রে মাছ স্থানান্তর করা যাবে না।", {
        toCycleId: "Target cycle must differ from source cycle",
      });
    }

    const transfer = await this.repo.withTransaction(async (tx) => {
      const pondIds = Array.from(new Set([body.fromPondId, body.toPondId]));
      const ponds = await this.repo.findPondsInFarmTx(tx, farmId, pondIds);
      if (ponds.length !== pondIds.length) {
        throw new ForbiddenError(
          "স্থানান্তরের পুকুরগুলো নির্ধারিত খামারের অন্তর্ভুক্ত নয়।",
          "CROSS_FARM_REFERENCE_FORBIDDEN"
        );
      }

      const cycleIds = [body.fromCycleId, body.toCycleId];
      const cycles = await this.repo.findCyclesInFarmTx(tx, farmId, cycleIds);
      const fromCycle = cycles.find((c) => c.id === body.fromCycleId);
      const toCycle = cycles.find((c) => c.id === body.toCycleId);
      if (!fromCycle || !toCycle) {
        throw new ForbiddenError(
          "স্থানান্তরের চাষ চক্রগুলো নির্ধারিত খামারের অন্তর্ভুক্ত নয়।",
          "CROSS_FARM_REFERENCE_FORBIDDEN"
        );
      }
      if (fromCycle.pondId !== body.fromPondId || toCycle.pondId !== body.toPondId) {
        throw new ValidationError("স্থানান্তরের পুকুর ও চাষ চক্র মিলছে না।", {
          fromCycleId: "Cycle must belong to matching pond",
        });
      }

      const created = await this.repo.createFishTransferTx(tx, {
        farmId,
        actorUserId: actor.id,
        actorNameBn: actor.displayNameBn,
        body,
      });

      await this.repo.createTransferAuditEventTx(tx, {
        farmId,
        transferId: created.id,
        actorUserId: actor.id,
        actorNameBn: actor.displayNameBn,
        nextJson: created as unknown as Prisma.InputJsonValue,
        requestId,
      });

      return created;
    });

    return toFishTransferDto(transfer);
  }
}

export const stockingService = new StockingService();
