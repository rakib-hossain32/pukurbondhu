import type { Species } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";

export class SpeciesRepository {
  findAllPublished(): Promise<Species[]> {
    return getPrisma().species.findMany({
      where: { isPublished: true, status: "ACTIVE" },
      orderBy: { nameEn: "asc" },
    });
  }
}

export const speciesRepository = new SpeciesRepository();
