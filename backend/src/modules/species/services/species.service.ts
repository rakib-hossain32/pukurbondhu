import type { SpeciesDto } from "../dto/species.dto.js";
import { toSpeciesDto } from "../mappers/species.mapper.js";
import {
  speciesRepository,
  type SpeciesRepository,
} from "../repositories/species.repository.js";

export class SpeciesService {
  constructor(private readonly repo: SpeciesRepository = speciesRepository) {}

  async listPublishedSpecies(): Promise<SpeciesDto[]> {
    const records = await this.repo.findAllPublished();
    return records.map(toSpeciesDto);
  }
}

export const speciesService = new SpeciesService();
