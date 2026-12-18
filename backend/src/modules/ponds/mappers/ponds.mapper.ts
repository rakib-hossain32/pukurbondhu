import type { CultureCycle, Pond } from "../../../../generated/prisma/client.js";
import type { PondDto } from "../dto/ponds.dto.js";

export function toPondDto(pond: Pond & { cycles?: CultureCycle[] }): PondDto {
  return {
    id: pond.id,
    farmId: pond.farmId,
    nameBn: pond.nameBn,
    nameEn: pond.nameEn,
    areaValue: pond.areaValue,
    areaUnit: pond.areaUnit,
    areaDecimal: pond.areaDecimal,
    waterDepthFt: pond.waterDepthFt,
    pondTypeBn: pond.pondTypeBn,
    cultureSystemBn: pond.cultureSystemBn,
    locationBn: pond.locationBn,
    status: pond.status,
    version: pond.version,
    createdAt: pond.createdAt,
    updatedAt: pond.updatedAt,
    ...(pond.cycles !== undefined
      ? {
          cycles: pond.cycles.map((c) => ({
            id: c.id,
            nameBn: c.nameBn,
            speciesBn: c.speciesBn,
            speciesEn: c.speciesEn,
            status: c.status,
            startDate: c.startDate,
          })),
        }
      : {}),
  };
}
