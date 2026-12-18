import { WaterFlagStatus, type Prisma } from "../../../../generated/prisma/client.js";
import { ForbiddenError, NotFoundError } from "../../../common/errors/app-error.js";
import { assertPondInScope } from "../../../common/guards/farm-scope.guard.js";
import type {
  AuthenticatedMobileUser,
  FarmAuthContext,
} from "../../../types/express.js";
import type { WaterQualityLogDto } from "../dto/water-quality.dto.js";
import { toWaterQualityLogDto } from "../mappers/water-quality.mapper.js";
import {
  waterQualityRepository,
  type WaterQualityRepository,
} from "../repositories/water-quality.repository.js";
import type { WaterLogInput } from "../validations/water-quality.validation.js";

export function evaluateWaterFlagStatus(body: WaterLogInput): WaterFlagStatus {
  if (
    (body.dissolvedOxygenMgL !== undefined && body.dissolvedOxygenMgL < 3.5) ||
    (body.ph !== undefined && (body.ph < 6.0 || body.ph > 9.0))
  ) {
    return WaterFlagStatus.CRITICAL;
  }
  if (
    (body.dissolvedOxygenMgL !== undefined && body.dissolvedOxygenMgL < 4.5) ||
    (body.ammoniaMgL !== undefined && body.ammoniaMgL > 0.25)
  ) {
    return WaterFlagStatus.WARNING;
  }
  return WaterFlagStatus.NORMAL;
}

export class WaterQualityService {
  constructor(
    private readonly repo: WaterQualityRepository = waterQualityRepository
  ) {}

  async createWaterLogInTx(
    tx: Prisma.TransactionClient,
    params: {
      cycleId: string;
      expectedFarmId?: string;
      farmContext?: FarmAuthContext;
      actor: AuthenticatedMobileUser;
      body: WaterLogInput;
    }
  ): Promise<WaterQualityLogDto> {
    const cycle = await this.repo.findCycleByIdTx(tx, params.cycleId);
    if (!cycle) {
      throw new NotFoundError("চাষ চক্রটি খুঁজে পাওয়া যায়নি।");
    }
    if (params.expectedFarmId && cycle.farmId !== params.expectedFarmId) {
      throw new ForbiddenError(
        "চাষ চক্রটি নির্ধারিত খামারের অন্তর্ভুক্ত নয়।",
        "CROSS_FARM_FORBIDDEN"
      );
    }
    if (params.farmContext?.role === "WORKER") {
      assertPondInScope(params.farmContext.assignedPondIds, cycle.pondId);
    }

    const log = await this.repo.createWaterLogTx(tx, {
      farmId: cycle.farmId,
      pondId: cycle.pondId,
      cycleId: params.cycleId,
      flagStatus: evaluateWaterFlagStatus(params.body),
      recordedByUserId: params.actor.id,
      recordedByBn: params.actor.displayNameBn,
      body: params.body,
    });

    return toWaterQualityLogDto(log);
  }

  async createWaterLog(
    cycleId: string,
    actor: AuthenticatedMobileUser,
    body: WaterLogInput,
    farmContext?: FarmAuthContext
  ): Promise<WaterQualityLogDto> {
    return this.repo.withTransaction((tx) =>
      this.createWaterLogInTx(tx, { cycleId, farmContext, actor, body })
    );
  }
}

export const waterQualityService = new WaterQualityService();
