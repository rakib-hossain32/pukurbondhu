import { NotificationDeliveryStatus } from "../../../../../generated/prisma/client.js";
import { redactSensitiveText } from "../../../../common/security/redact-text.js";

export const DEFAULT_MAX_PUSH_ATTEMPTS = 5;
export const BASE_RETRY_DELAY_SECONDS = 60;
export const MAX_RETRY_DELAY_SECONDS = 60 * 60;

export type PushSendOutcome =
  | "DELIVERED"
  | "RETRYABLE_FAILURE"
  | "PERMANENT_FAILURE"
  | "NOT_CONFIGURED";

export interface PushSendResult {
  outcome: PushSendOutcome;
  provider: string;
  providerMessageId?: string | null;
  providerStatusCode?: number | null;
  providerErrorCode?: string | null;
  errorMessage?: string | null;
  retryAfterSeconds?: number | null;
}

export interface PushDeliveryUpdate {
  status: NotificationDeliveryStatus;
  nextAttemptAt: Date | null;
  deliveredAt: Date | null;
  provider: string;
  providerMessageId: string | null;
  providerStatusCode: number | null;
  providerErrorCode: string | null;
  providerResponseJson: Record<string, string | number | null>;
  lastError: string | null;
}

export function computeRetryDelaySeconds(
  attemptCount: number,
  retryAfterSeconds?: number | null
): number {
  if (
    typeof retryAfterSeconds === "number" &&
    Number.isFinite(retryAfterSeconds) &&
    retryAfterSeconds > 0
  ) {
    return Math.min(
      MAX_RETRY_DELAY_SECONDS,
      Math.max(1, Math.ceil(retryAfterSeconds))
    );
  }
  const exponent = Math.max(0, attemptCount - 1);
  return Math.min(
    MAX_RETRY_DELAY_SECONDS,
    BASE_RETRY_DELAY_SECONDS * 2 ** exponent
  );
}

function normalizeStatusCode(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function normalizeOptionalText(
  value: string | null | undefined,
  maxLength: number
): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.slice(0, maxLength);
}

export function resolvePushDeliveryUpdate(params: {
  attemptCount: number;
  maxAttempts: number;
  result: PushSendResult;
  now: Date;
}): PushDeliveryUpdate {
  const { attemptCount, maxAttempts, result, now } = params;
  const provider = normalizeOptionalText(result.provider, 40) ?? "UNKNOWN";
  const providerStatusCode = normalizeStatusCode(result.providerStatusCode);
  const providerErrorCode = normalizeOptionalText(result.providerErrorCode, 80);
  const safeMessage = redactSensitiveText(result.errorMessage ?? null, 240);

  const base: Omit<PushDeliveryUpdate, "status" | "nextAttemptAt" | "deliveredAt" | "lastError"> = {
    provider,
    providerMessageId: normalizeOptionalText(result.providerMessageId, 200),
    providerStatusCode,
    providerErrorCode,
    providerResponseJson: {
      provider,
      outcome: result.outcome,
      statusCode: providerStatusCode,
      errorCode: providerErrorCode,
      message: safeMessage,
    },
  };

  if (result.outcome === "DELIVERED") {
    return {
      ...base,
      status: NotificationDeliveryStatus.DELIVERED,
      nextAttemptAt: null,
      deliveredAt: now,
      lastError: null,
    };
  }

  if (result.outcome === "NOT_CONFIGURED") {
    return {
      ...base,
      status: NotificationDeliveryStatus.NOT_CONFIGURED,
      nextAttemptAt: null,
      deliveredAt: null,
      lastError: safeMessage ?? "Push provider is not configured.",
    };
  }

  if (result.outcome === "PERMANENT_FAILURE") {
    return {
      ...base,
      status: NotificationDeliveryStatus.FAILED,
      nextAttemptAt: null,
      deliveredAt: null,
      lastError:
        safeMessage ?? providerErrorCode ?? "Push provider permanently rejected the message.",
    };
  }

  const exhausted = attemptCount >= maxAttempts;
  const delaySeconds = computeRetryDelaySeconds(
    attemptCount,
    result.retryAfterSeconds
  );
  return {
    ...base,
    status: exhausted
      ? NotificationDeliveryStatus.DEAD_LETTER
      : NotificationDeliveryStatus.RETRY_PENDING,
    nextAttemptAt: exhausted
      ? null
      : new Date(now.getTime() + delaySeconds * 1000),
    deliveredAt: null,
    lastError:
      safeMessage ?? providerErrorCode ?? "Push provider temporarily failed.",
  };
}
