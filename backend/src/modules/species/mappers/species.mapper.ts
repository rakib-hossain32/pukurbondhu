import type { Species } from "../../../../generated/prisma/client.js";
import type { SpeciesDto } from "../dto/species.dto.js";

export function toSpeciesDto(record: Species): SpeciesDto {
  return {
    id: record.id,
    nameBn: record.nameBn,
    nameEn: record.nameEn,
    scientificName: record.scientificName,
    category: record.category,
    isPublished: record.isPublished,
    status: record.status,
  };
}
