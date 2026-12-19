import type { Subscription } from "../../../../../generated/prisma/client.js";
import { normalizeDecimalString } from "../../../../common/domain/money.js";
import type {
  AdminSubscriptionDto,
  SubscriptionBillingSummaryDto,
  SubscriptionEventDto,
  SubscriptionPlanSummaryDto,
} from "../dto/subscriptions.dto.js";

type SubscriptionEventRecord = {
  id: string;
  subscriptionId: string;
  farmId: string;
  eventType: string;
  fromPlan: string | null;
  toPlan: string | null;
  fromStatus: string | null;
  toStatus: string | null;
  fromAmount: { toString(): string } | null;
  toAmount: { toString(): string } | null;
  currency: string | null;
  reason: string;
  metadata: unknown;
  createdAt: Date;
  actorAdmin: { id: string; displayName: string } | null;
};

export function toAdminSubscriptionDto(
  sub: Subscription & {
    farm?: { id: string; nameBn: string; nameEn: string; districtBn: string };
  },
  options: { includeBilling: boolean } = { includeBilling: false }
): AdminSubscriptionDto {
  return {
    id: sub.id,
    farmId: sub.farmId,
    plan: sub.plan,
    status: sub.status,
    startAt: sub.startAt,
    endAt: sub.endAt,
    storeProvider: sub.storeProvider,
    autoRenew: sub.autoRenew,
    ...(options.includeBilling
      ? {
          monthlyPriceBdt: Number(sub.monthlyPriceBdt),
          currency: sub.currency,
        }
      : {}),
    updatedByAdminId: sub.updatedByAdminId,
    updatedAt: sub.updatedAt,
    ...(sub.farm ? { farm: sub.farm } : {}),
  };
}

export function toSubscriptionEventDto(
  event: SubscriptionEventRecord,
  options: { includeBilling: boolean }
): SubscriptionEventDto {
  return {
    id: event.id,
    subscriptionId: event.subscriptionId,
    farmId: event.farmId,
    eventType: event.eventType,
    fromPlan: event.fromPlan,
    toPlan: event.toPlan,
    fromStatus: event.fromStatus,
    toStatus: event.toStatus,
    ...(options.includeBilling
      ? {
          fromAmount: event.fromAmount
            ? normalizeDecimalString(event.fromAmount.toString(), 2)
            : null,
          toAmount: event.toAmount
            ? normalizeDecimalString(event.toAmount.toString(), 2)
            : null,
          currency: event.currency,
        }
      : {}),
    reason: event.reason,
    metadata: event.metadata,
    actorAdmin: event.actorAdmin,
    createdAt: event.createdAt,
  };
}

export function toSubscriptionPlanSummaryDto(plan: {
  id: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  entitlements: unknown;
}): SubscriptionPlanSummaryDto {
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    isActive: plan.isActive,
    entitlements: plan.entitlements,
  };
}

export function toSubscriptionBillingSummaryDto(params: {
  currency: string;
  invoiceCount: number;
  openInvoiceCount: number;
  outstandingAmount: string;
  collectedGross: string;
  refundedExecuted: string;
  netCollected: string;
}): SubscriptionBillingSummaryDto {
  return params;
}
