import { env } from "../../config/env.js";
import {
  createRetentionPolicy,
  type RetentionPolicyOverrides,
} from "./retention-policy.js";
import {
  retentionRepository,
  type RetentionRepository,
} from "./retention.repository.js";

export const DEFAULT_RETENTION_BATCH_SIZE = 500;
export const MAX_RETENTION_BATCH_SIZE = 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface RetentionRunOptions {
  dryRun?: boolean;
  batchSize?: number;
  now?: Date;
  policy?: RetentionPolicyOverrides;
}

export interface RetentionTableResult {
  table: string;
  retentionDays: number;
  cutoff: string;
  eligibleCount: number;
  deletedCount: number;
}

export interface RetentionRunResult {
  dryRun: boolean;
  executedAt: string;
  batchSize: number;
  tables: RetentionTableResult[];
}

export class RetentionService {
  constructor(private readonly repo: RetentionRepository = retentionRepository) {}

  async run(options: RetentionRunOptions = {}): Promise<RetentionRunResult> {
    const dryRun = options.dryRun ?? true;
    const batchSize = options.batchSize ?? DEFAULT_RETENTION_BATCH_SIZE;
    if (
      !Number.isInteger(batchSize) ||
      batchSize < 1 ||
      batchSize > MAX_RETENTION_BATCH_SIZE
    ) {
      throw new Error(
        `batchSize must be an integer between 1 and ${MAX_RETENTION_BATCH_SIZE}`
      );
    }

    const now = options.now ?? new Date();
    if (Number.isNaN(now.getTime())) {
      throw new Error("now must be a valid Date");
    }

    const policy = createRetentionPolicy({
      ...env.retention,
      ...options.policy,
    });

    const tables: RetentionTableResult[] = [];
    const addResult = async (
      table: string,
      retentionDays: number,
      count: (cutoff: Date, current: Date) => Promise<number>,
      remove: (cutoff: Date, current: Date, limit: number) => Promise<number>
    ): Promise<void> => {
      const cutoff = new Date(now.getTime() - retentionDays * DAY_MS);
      const eligibleCount = await count(cutoff, now);
      const deletedCount = dryRun
        ? 0
        : await remove(cutoff, now, batchSize);
      tables.push({
        table,
        retentionDays,
        cutoff: cutoff.toISOString(),
        eligibleCount,
        deletedCount,
      });
    };

    await addResult(
      "otp_challenges",
      policy.otpChallengeDays,
      (cutoff) => this.repo.countEligibleOtpChallenges(cutoff),
      (cutoff, _now, limit) => this.repo.deleteOtpChallengesBatch(cutoff, limit)
    );
    await addResult(
      "user_sessions",
      policy.userSessionDays,
      (cutoff, current) => this.repo.countEligibleUserSessions(cutoff, current),
      (cutoff, current, limit) =>
        this.repo.deleteUserSessionsBatch(cutoff, current, limit)
    );
    await addResult(
      "admin_sessions",
      policy.adminSessionDays,
      (cutoff, current) => this.repo.countEligibleAdminSessions(cutoff, current),
      (cutoff, current, limit) =>
        this.repo.deleteAdminSessionsBatch(cutoff, current, limit)
    );
    await addResult(
      "idempotency_records",
      policy.idempotencyRecordDays,
      (cutoff) => this.repo.countEligibleIdempotencyRecords(cutoff),
      (cutoff, _now, limit) =>
        this.repo.deleteIdempotencyRecordsBatch(cutoff, limit)
    );
    await addResult(
      "api_request_metric_logs",
      policy.apiRequestMetricLogDays,
      (cutoff) => this.repo.countEligibleApiRequestMetricLogs(cutoff),
      (cutoff, _now, limit) =>
        this.repo.deleteApiRequestMetricLogsBatch(cutoff, limit)
    );

    return {
      dryRun,
      executedAt: now.toISOString(),
      batchSize,
      tables,
    };
  }
}

export const retentionService = new RetentionService();
