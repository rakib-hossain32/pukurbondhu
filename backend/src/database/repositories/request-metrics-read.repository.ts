import { getPrisma } from "../prisma-client.js";

export interface ApiRequestMetricAggregate {
  sampleCount: number;
  serverError5xx: number;
  clientError4xx: number;
  avgMs: number | null;
  p95Ms: number | null;
}

interface ApiRequestMetricAggregateRow {
  sampleCount: number;
  serverError5xx: number;
  clientError4xx: number;
  avgMs: number | string | null;
  p95Ms: number | string | null;
}

export class ApiRequestMetricReadRepository {
  async aggregateInRange(
    from: Date,
    to: Date
  ): Promise<ApiRequestMetricAggregate> {
    const rows = await getPrisma().$queryRaw<ApiRequestMetricAggregateRow[]>`
      SELECT
        COUNT(*)::int AS "sampleCount",
        (COUNT(*) FILTER (WHERE "statusCode" >= 500))::int AS "serverError5xx",
        (COUNT(*) FILTER (WHERE "statusCode" >= 400 AND "statusCode" < 500))::int AS "clientError4xx",
        AVG("durationMs")::double precision AS "avgMs",
        percentile_cont(0.95) WITHIN GROUP (ORDER BY "durationMs")::double precision AS "p95Ms"
      FROM "api_request_metric_logs"
      WHERE "createdAt" >= ${from} AND "createdAt" <= ${to}
    `;

    const row = rows[0];
    if (!row) {
      return {
        sampleCount: 0,
        serverError5xx: 0,
        clientError4xx: 0,
        avgMs: null,
        p95Ms: null,
      };
    }

    return {
      sampleCount: Number(row.sampleCount ?? 0),
      serverError5xx: Number(row.serverError5xx ?? 0),
      clientError4xx: Number(row.clientError4xx ?? 0),
      avgMs: row.avgMs === null ? null : Number(row.avgMs),
      p95Ms: row.p95Ms === null ? null : Number(row.p95Ms),
    };
  }
}

export const apiRequestMetricReadRepository =
  new ApiRequestMetricReadRepository();
