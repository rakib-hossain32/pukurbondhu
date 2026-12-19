export interface HealthLegacyDto {
  status: "ok";
  service: string;
  timezone: string;
}

export interface HealthLivenessDto {
  status: "alive";
  service: string;
  timezone: string;
  uptimeSeconds: number;
}

export interface HealthReadinessDto {
  status: "ready" | "not_ready";
  service: string;
  timezone: string;
  checks: {
    database: {
      status: "up" | "down";
      latencyMs: number | null;
    };
  };
}
