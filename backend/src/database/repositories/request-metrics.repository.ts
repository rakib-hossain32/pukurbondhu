import { getPrisma } from "../prisma-client.js";

export type RequestRouteGroup = "admin" | "mobile" | "system";

export interface ApiRequestMetricInput {
  routeGroup: RequestRouteGroup;
  method: string;
  pathPattern: string;
  statusCode: number;
  durationMs: number;
  source: "ADMIN" | "MOBILE";
}

export interface RequestMetricsWriter {
  record(entry: ApiRequestMetricInput): Promise<void>;
}

export class PrismaRequestMetricsRepository implements RequestMetricsWriter {
  async record(entry: ApiRequestMetricInput): Promise<void> {
    await getPrisma().apiRequestMetricLog.create({ data: entry });
  }
}

export const prismaRequestMetricsRepository =
  new PrismaRequestMetricsRepository();
