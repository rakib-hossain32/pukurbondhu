export interface RetentionPolicy {
  otpChallengeDays: number;
  userSessionDays: number;
  adminSessionDays: number;
  idempotencyRecordDays: number;
  apiRequestMetricLogDays: number;
}

export type RetentionPolicyOverrides = Partial<RetentionPolicy>;

export const DEFAULT_RETENTION_POLICY: RetentionPolicy = {
  otpChallengeDays: 7,
  userSessionDays: 30,
  adminSessionDays: 30,
  idempotencyRecordDays: 30,
  apiRequestMetricLogDays: 30,
};

export function createRetentionPolicy(
  overrides: RetentionPolicyOverrides = {}
): RetentionPolicy {
  const policy = { ...DEFAULT_RETENTION_POLICY, ...overrides };
  for (const [key, value] of Object.entries(policy)) {
    if (!Number.isInteger(value) || value < 1 || value > 3650) {
      throw new Error(`Invalid retention duration for ${key}: ${value}`);
    }
  }
  return policy;
}
