import { env } from "../../../config/env.js";
import { logger } from "../../../common/logging/logger.js";
import type { DatabaseProbeResult } from "../../../database/repositories/database-health.repository.js";
import type {
  HealthLegacyDto,
  HealthLivenessDto,
  HealthReadinessDto,
} from "../dto/health.dto.js";
import { healthRepository, type HealthRepository } from "../repositories/health.repository.js";

const SERVICE_NAME = "pukurbondhu-backend";
const READINESS_DB_TIMEOUT_MS = 2_000;

export class HealthService {
  constructor(private readonly repo: HealthRepository = healthRepository) {}

  getLegacy(): HealthLegacyDto {
    return {
      status: "ok",
      service: SERVICE_NAME,
      timezone: env.appTimezone,
    };
  }

  getLiveness(): HealthLivenessDto {
    return {
      status: "alive",
      service: SERVICE_NAME,
      timezone: env.appTimezone,
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }

  async getReadiness(): Promise<{
    statusCode: 200 | 503;
    body: HealthReadinessDto;
  }> {
    let probe: DatabaseProbeResult;
    try {
      probe = await this.repo.probeDatabase(READINESS_DB_TIMEOUT_MS);
    } catch (err) {
      probe = {
        ok: false,
        latencyMs: null,
        error: err instanceof Error ? err.message : "Database probe failed.",
      };
    }

    if (probe.ok) {
      return {
        statusCode: 200,
        body: {
          status: "ready",
          service: SERVICE_NAME,
          timezone: env.appTimezone,
          checks: {
            database: { status: "up", latencyMs: probe.latencyMs },
          },
        },
      };
    }

    logger.warn("readiness_check_failed", {
      component: "database",
      error: probe.error,
    });
    return {
      statusCode: 503,
      body: {
        status: "not_ready",
        service: SERVICE_NAME,
        timezone: env.appTimezone,
        checks: {
          database: { status: "down", latencyMs: null },
        },
      },
    };
  }
}

export const healthService = new HealthService();
