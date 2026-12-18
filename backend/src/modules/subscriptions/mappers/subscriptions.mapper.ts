import type { FarmSubscriptionDto } from "../dto/subscriptions.dto.js";

export function toFarmSubscriptionDto(
  sub: {
    id: string;
    plan: string;
    status: string;
    startAt: Date;
    endAt: Date | null;
    storeProvider: string | null;
    autoRenew: boolean;
    monthlyPriceBdt: unknown;
  }
): FarmSubscriptionDto {
  return {
    id: sub.id,
    plan: sub.plan,
    status: sub.status,
    startAt: sub.startAt,
    endAt: sub.endAt,
    storeProvider: sub.storeProvider,
    autoRenew: sub.autoRenew,
    monthlyPriceBdt: Number(sub.monthlyPriceBdt),
  };
}
