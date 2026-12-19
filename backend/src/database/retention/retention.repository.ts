import { getPrisma } from "../prisma-client.js";

type CountRow = { count: bigint | number };
type IdRow = { id: string };

function toCount(row: CountRow | undefined): number {
  return Number(row?.count ?? 0);
}

export class RetentionRepository {
  async countEligibleOtpChallenges(cutoff: Date): Promise<number> {
    const rows = await getPrisma().$queryRaw<CountRow[]>`
      SELECT COUNT(*)::bigint AS "count"
      FROM "otp_challenges"
      WHERE "expiresAt" < ${cutoff}
         OR ("consumedAt" IS NOT NULL AND "consumedAt" < ${cutoff})
    `;
    return toCount(rows[0]);
  }

  async deleteOtpChallengesBatch(cutoff: Date, batchSize: number): Promise<number> {
    const rows = await getPrisma().$queryRaw<IdRow[]>`
      WITH doomed AS (
        SELECT "id" FROM "otp_challenges"
        WHERE "expiresAt" < ${cutoff}
           OR ("consumedAt" IS NOT NULL AND "consumedAt" < ${cutoff})
        ORDER BY "expiresAt" ASC, "id" ASC
        LIMIT ${batchSize}::int
      )
      DELETE FROM "otp_challenges" AS target
      USING doomed
      WHERE target."id" = doomed."id"
      RETURNING target."id"
    `;
    return rows.length;
  }

  async countEligibleUserSessions(cutoff: Date, now: Date): Promise<number> {
    const rows = await getPrisma().$queryRaw<CountRow[]>`
      SELECT COUNT(*)::bigint AS "count"
      FROM "user_sessions"
      WHERE (
          "expiresAt" < ${cutoff}
          OR ("revokedAt" IS NOT NULL AND "revokedAt" < ${cutoff})
        )
        AND NOT ("revokedAt" IS NULL AND "expiresAt" > ${now})
    `;
    return toCount(rows[0]);
  }

  async deleteUserSessionsBatch(
    cutoff: Date,
    now: Date,
    batchSize: number
  ): Promise<number> {
    const rows = await getPrisma().$queryRaw<IdRow[]>`
      WITH doomed AS (
        SELECT "id" FROM "user_sessions"
        WHERE (
            "expiresAt" < ${cutoff}
            OR ("revokedAt" IS NOT NULL AND "revokedAt" < ${cutoff})
          )
          AND NOT ("revokedAt" IS NULL AND "expiresAt" > ${now})
        ORDER BY "expiresAt" ASC, "id" ASC
        LIMIT ${batchSize}::int
      )
      DELETE FROM "user_sessions" AS target
      USING doomed
      WHERE target."id" = doomed."id"
      RETURNING target."id"
    `;
    return rows.length;
  }

  async countEligibleAdminSessions(cutoff: Date, now: Date): Promise<number> {
    const rows = await getPrisma().$queryRaw<CountRow[]>`
      SELECT COUNT(*)::bigint AS "count"
      FROM "admin_sessions"
      WHERE (
          "expiresAt" < ${cutoff}
          OR ("revokedAt" IS NOT NULL AND "revokedAt" < ${cutoff})
        )
        AND NOT ("revokedAt" IS NULL AND "expiresAt" > ${now})
    `;
    return toCount(rows[0]);
  }

  async deleteAdminSessionsBatch(
    cutoff: Date,
    now: Date,
    batchSize: number
  ): Promise<number> {
    const rows = await getPrisma().$queryRaw<IdRow[]>`
      WITH doomed AS (
        SELECT "id" FROM "admin_sessions"
        WHERE (
            "expiresAt" < ${cutoff}
            OR ("revokedAt" IS NOT NULL AND "revokedAt" < ${cutoff})
          )
          AND NOT ("revokedAt" IS NULL AND "expiresAt" > ${now})
        ORDER BY "expiresAt" ASC, "id" ASC
        LIMIT ${batchSize}::int
      )
      DELETE FROM "admin_sessions" AS target
      USING doomed
      WHERE target."id" = doomed."id"
      RETURNING target."id"
    `;
    return rows.length;
  }

  async countEligibleIdempotencyRecords(cutoff: Date): Promise<number> {
    const rows = await getPrisma().$queryRaw<CountRow[]>`
      SELECT COUNT(*)::bigint AS "count"
      FROM "idempotency_records"
      WHERE "createdAt" < ${cutoff}
    `;
    return toCount(rows[0]);
  }

  async deleteIdempotencyRecordsBatch(
    cutoff: Date,
    batchSize: number
  ): Promise<number> {
    const rows = await getPrisma().$queryRaw<IdRow[]>`
      WITH doomed AS (
        SELECT "id" FROM "idempotency_records"
        WHERE "createdAt" < ${cutoff}
        ORDER BY "createdAt" ASC, "id" ASC
        LIMIT ${batchSize}::int
      )
      DELETE FROM "idempotency_records" AS target
      USING doomed
      WHERE target."id" = doomed."id"
      RETURNING target."id"
    `;
    return rows.length;
  }

  async countEligibleApiRequestMetricLogs(cutoff: Date): Promise<number> {
    const rows = await getPrisma().$queryRaw<CountRow[]>`
      SELECT COUNT(*)::bigint AS "count"
      FROM "api_request_metric_logs"
      WHERE "createdAt" < ${cutoff}
    `;
    return toCount(rows[0]);
  }

  async deleteApiRequestMetricLogsBatch(
    cutoff: Date,
    batchSize: number
  ): Promise<number> {
    const rows = await getPrisma().$queryRaw<IdRow[]>`
      WITH doomed AS (
        SELECT "id" FROM "api_request_metric_logs"
        WHERE "createdAt" < ${cutoff}
        ORDER BY "createdAt" ASC, "id" ASC
        LIMIT ${batchSize}::int
      )
      DELETE FROM "api_request_metric_logs" AS target
      USING doomed
      WHERE target."id" = doomed."id"
      RETURNING target."id"
    `;
    return rows.length;
  }
}

export const retentionRepository = new RetentionRepository();
