import {
  SubscriptionPlan,
  SubscriptionStatus,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type { UpdateSubscriptionInput } from "../validations/subscriptions.validation.js";

export class AdminSubscriptionsRepository {
  findAll() {
    return getPrisma().subscription.findMany({
      include: {
        farm: {
          select: { id: true, nameBn: true, nameEn: true, districtBn: true },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
  }

  findByFarmId(farmId: string) {
    return getPrisma().subscription.findUnique({ where: { farmId } });
  }

  updateByFarmId(
    farmId: string,
    adminId: string,
    body: UpdateSubscriptionInput
  ) {
    return getPrisma().subscription.update({
      where: { farmId },
      data: {
        ...(body.plan ? { plan: body.plan as SubscriptionPlan } : {}),
        ...(body.status ? { status: body.status as SubscriptionStatus } : {}),
        ...(body.endAt !== undefined
          ? { endAt: body.endAt ? new Date(body.endAt) : null }
          : {}),
        ...(body.monthlyPriceBdt !== undefined
          ? { monthlyPriceBdt: body.monthlyPriceBdt }
          : {}),
        updatedByAdminId: adminId,
      },
    });
  }
}

export const adminSubscriptionsRepository = new AdminSubscriptionsRepository();
