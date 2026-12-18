import type { Farm } from "../../../../generated/prisma/client.js";
import type { FarmDto } from "../dto/farms.dto.js";

export function toFarmDto(
  farm: Farm & {
    subscription?: { plan: string; status: string; endAt?: Date | null } | null;
    _count?: { ponds: number };
  }
): FarmDto {
  return {
    id: farm.id,
    ownerUserId: farm.ownerUserId,
    nameBn: farm.nameBn,
    nameEn: farm.nameEn,
    districtBn: farm.districtBn,
    upazilaBn: farm.upazilaBn,
    addressBn: farm.addressBn,
    farmTypeBn: farm.farmTypeBn,
    status: farm.status,
    version: farm.version,
    createdAt: farm.createdAt,
    updatedAt: farm.updatedAt,
    ...(farm.subscription !== undefined ? { subscription: farm.subscription } : {}),
    ...(farm._count !== undefined ? { _count: farm._count } : {}),
  };
}
