import { NotFoundError } from "../../../../common/errors/app-error.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import type { AdminSubscriptionDto } from "../dto/subscriptions.dto.js";
import { toAdminSubscriptionDto } from "../mappers/subscriptions.mapper.js";
import {
  adminSubscriptionsRepository,
  type AdminSubscriptionsRepository,
} from "../repositories/subscriptions.repository.js";
import type { UpdateSubscriptionInput } from "../validations/subscriptions.validation.js";

export class AdminSubscriptionsService {
  constructor(
    private readonly repo: AdminSubscriptionsRepository = adminSubscriptionsRepository
  ) {}

  async listSubscriptions(): Promise<AdminSubscriptionDto[]> {
    const subs = await this.repo.findAll();
    return subs.map(toAdminSubscriptionDto);
  }

  async updateSubscription(
    farmId: string,
    body: UpdateSubscriptionInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string }
  ): Promise<AdminSubscriptionDto> {
    const existing = await this.repo.findByFarmId(farmId);
    if (!existing) {
      throw new NotFoundError("Farm subscription not found.");
    }

    const updated = await this.repo.updateByFarmId(farmId, actor.id, body);

    await writeAdminAuditLog({
      adminId: actor.id,
      action: "SUBSCRIPTION_UPDATED",
      targetType: "subscription",
      targetId: existing.id,
      reason: body.reason,
      requestId: context.requestId,
      ip: context.ip,
      before: { plan: existing.plan, status: existing.status },
      after: { plan: updated.plan, status: updated.status },
    });

    return toAdminSubscriptionDto(updated);
  }
}

export const adminSubscriptionsService = new AdminSubscriptionsService();
