import type { FarmSubscriptionDto } from "../dto/subscriptions.dto.js";
import { toFarmSubscriptionDto } from "../mappers/subscriptions.mapper.js";
import {
  subscriptionsRepository,
  type SubscriptionsRepository,
} from "../repositories/subscriptions.repository.js";

export class SubscriptionsService {
  constructor(
    private readonly repo: SubscriptionsRepository = subscriptionsRepository
  ) {}

  async getFarmSubscription(
    farmId: string
  ): Promise<FarmSubscriptionDto | null> {
    const sub = await this.repo.findByFarmId(farmId);
    return sub ? toFarmSubscriptionDto(sub) : null;
  }
}

export const subscriptionsService = new SubscriptionsService();
