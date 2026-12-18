import { getPrisma } from "../../../database/prisma-client.js";

export class SubscriptionsRepository {
  findByFarmId(farmId: string) {
    return getPrisma().subscription.findUnique({
      where: { farmId },
      select: {
        id: true,
        plan: true,
        status: true,
        startAt: true,
        endAt: true,
        storeProvider: true,
        autoRenew: true,
        monthlyPriceBdt: true,
      },
    });
  }
}

export const subscriptionsRepository = new SubscriptionsRepository();
