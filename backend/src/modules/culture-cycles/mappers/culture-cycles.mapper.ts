import type { CultureCycle } from "../../../../generated/prisma/client.js";
import type { CultureCycleDto } from "../dto/culture-cycles.dto.js";

export function toCultureCycleDto(cycle: CultureCycle): CultureCycleDto {
  return {
    id: cycle.id,
    farmId: cycle.farmId,
    pondId: cycle.pondId,
    nameBn: cycle.nameBn,
    cultureMethodBn: cycle.cultureMethodBn,
    speciesIds: cycle.speciesIds,
    speciesBn: cycle.speciesBn,
    speciesEn: cycle.speciesEn,
    responsibleMemberId: cycle.responsibleMemberId,
    startDate: cycle.startDate,
    expectedEndDate: cycle.expectedEndDate,
    actualEndDate: cycle.actualEndDate,
    status: cycle.status,
    notesBn: cycle.notesBn,
    version: cycle.version,
    createdAt: cycle.createdAt,
    updatedAt: cycle.updatedAt,
  };
}
