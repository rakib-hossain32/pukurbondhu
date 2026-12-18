import { WaterFlagStatus, type Prisma } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";
import type { WaterLogInput } from "../validations/water-quality.validation.js";

export class WaterQualityRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findCycleByIdTx(tx: Prisma.TransactionClient, cycleId: string) {
    return tx.cultureCycle.findUnique({
      where: { id: cycleId },
      select: { id: true, farmId: true, pondId: true },
    });
  }

  createWaterLogTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      pondId: string;
      cycleId: string;
      flagStatus: WaterFlagStatus;
      recordedByUserId: string;
      recordedByBn: string;
      body: WaterLogInput;
    }
  ) {
    return tx.waterQualityLog.create({
      data: {
        farmId: params.farmId,
        pondId: params.pondId,
        cycleId: params.cycleId,
        measuredAt: new Date(params.body.measuredAt),
        ph: params.body.ph,
        dissolvedOxygenMgL: params.body.dissolvedOxygenMgL,
        tempCelsius: params.body.tempCelsius,
        ammoniaMgL: params.body.ammoniaMgL,
        alkalinityMgL: params.body.alkalinityMgL,
        transparencyCm: params.body.transparencyCm,
        methodBn: params.body.methodBn,
        deviceBn: params.body.deviceBn,
        calibrated: params.body.calibrated,
        flagStatus: params.flagStatus,
        notesBn: params.body.notesBn,
        recordedByUserId: params.recordedByUserId,
        recordedByBn: params.recordedByBn,
      },
    });
  }
}

export const waterQualityRepository = new WaterQualityRepository();
