import type { WaterQualityLog } from "../../../../generated/prisma/client.js";
import type { WaterQualityLogDto } from "../dto/water-quality.dto.js";

export function toWaterQualityLogDto(log: WaterQualityLog): WaterQualityLogDto {
  return {
    id: log.id,
    farmId: log.farmId,
    pondId: log.pondId,
    cycleId: log.cycleId,
    measuredAt: log.measuredAt,
    ph: log.ph !== null ? Number(log.ph) : null,
    dissolvedOxygenMgL:
      log.dissolvedOxygenMgL !== null ? Number(log.dissolvedOxygenMgL) : null,
    tempCelsius: log.tempCelsius !== null ? Number(log.tempCelsius) : null,
    ammoniaMgL: log.ammoniaMgL !== null ? Number(log.ammoniaMgL) : null,
    alkalinityMgL: log.alkalinityMgL !== null ? Number(log.alkalinityMgL) : null,
    transparencyCm: log.transparencyCm !== null ? Number(log.transparencyCm) : null,
    methodBn: log.methodBn,
    deviceBn: log.deviceBn,
    calibrated: log.calibrated,
    flagStatus: log.flagStatus,
    notesBn: log.notesBn,
    recordedByUserId: log.recordedByUserId,
    recordedByBn: log.recordedByBn,
    createdAt: log.createdAt,
  };
}
