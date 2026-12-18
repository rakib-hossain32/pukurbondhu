import type { Subscription } from "../../../../../generated/prisma/client.js";
import type { AdminSubscriptionDto } from "../dto/subscriptions.dto.js";

export function toAdminSubscriptionDto(
  sub: Subscription & {
    farm?: { id: string; nameBn: string; nameEn: string; districtBn: string };
  }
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
    monthlyPriceBdt: Number(sub.monthlyPriceBdt),
    updatedByAdminId: sub.updatedByAdminId,
    updatedAt: sub.updatedAt,
    ...(sub.farm ? { farm: sub.farm } : {}),
  };
}
