import {
  databaseHealthRepository,
  type DatabaseProbeResult,
} from "../../../database/repositories/database-health.repository.js";

export class HealthRepository {
  probeDatabase(timeoutMs: number): Promise<DatabaseProbeResult> {
    return databaseHealthRepository.probe(timeoutMs);
  }
}

export const healthRepository = new HealthRepository();
