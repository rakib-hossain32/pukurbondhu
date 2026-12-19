import type { PushSendResult } from "../domain/push-delivery-policy.js";

export interface PushMessage {
  deliveryId: string;
  campaignId: string;
  userId: string;
  titleBn: string;
  bodyBn: string;
}

export interface PushProviderAvailability {
  provider: "FCM";
  status: "AVAILABLE" | "NOT_CONFIGURED";
  reason: string;
}

export interface PushNotificationProvider {
  readonly provider: "FCM";
  getAvailability(): PushProviderAvailability;
  send(message: PushMessage): Promise<PushSendResult>;
}

function evaluateFcmConfiguration(
  rawServiceAccount: string | undefined
): PushProviderAvailability {
  if (!rawServiceAccount?.trim()) {
    return {
      provider: "FCM",
      status: "NOT_CONFIGURED",
      reason: "FCM_SERVICE_ACCOUNT_JSON is not configured.",
    };
  }

  try {
    const parsed = JSON.parse(rawServiceAccount) as Record<string, unknown>;
    const hasRequiredFields =
      typeof parsed.project_id === "string" &&
      parsed.project_id.length > 0 &&
      typeof parsed.client_email === "string" &&
      parsed.client_email.length > 0 &&
      typeof parsed.private_key === "string" &&
      parsed.private_key.length > 0;
    if (!hasRequiredFields) {
      return {
        provider: "FCM",
        status: "NOT_CONFIGURED",
        reason: "FCM_SERVICE_ACCOUNT_JSON is missing required credential fields.",
      };
    }
  } catch {
    return {
      provider: "FCM",
      status: "NOT_CONFIGURED",
      reason: "FCM_SERVICE_ACCOUNT_JSON is not valid JSON.",
    };
  }

  // Credentials alone are not proof of a usable push integration. This build has
  // no approved device-token registry or verified FCM send client, so push must
  // remain NOT_CONFIGURED and must never be reported as SENT.
  return {
    provider: "FCM",
    status: "NOT_CONFIGURED",
    reason:
      "FCM credentials are present, but no verified FCM send client or device-token registry is available.",
  };
}

export class FcmPushProvider implements PushNotificationProvider {
  readonly provider = "FCM" as const;

  getAvailability(): PushProviderAvailability {
    return evaluateFcmConfiguration(process.env.FCM_SERVICE_ACCOUNT_JSON);
  }

  async send(_message: PushMessage): Promise<PushSendResult> {
    const availability = this.getAvailability();
    return {
      outcome: "NOT_CONFIGURED",
      provider: "FCM",
      providerErrorCode: "PUSH_PROVIDER_NOT_CONFIGURED",
      errorMessage: availability.reason,
    };
  }
}

export const fcmPushProvider = new FcmPushProvider();
