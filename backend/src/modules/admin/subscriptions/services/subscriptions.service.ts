import {
  Prisma,
  type SubscriptionStatus,
} from "../../../../../generated/prisma/client.js";
import {
  formatMinorUnits,
  normalizeDecimalString,
  parseDecimalToMinorUnits,
} from "../../../../common/domain/money.js";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../../../common/errors/app-error.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import { runWithIdempotency } from "../../../../database/transactions/idempotency.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import type {
  AdminSubscriptionDetailDto,
  AdminSubscriptionDto,
  SubscriptionEventDto,
} from "../dto/subscriptions.dto.js";
import {
  toAdminSubscriptionDto,
  toSubscriptionBillingSummaryDto,
  toSubscriptionEventDto,
  toSubscriptionPlanSummaryDto,
} from "../mappers/subscriptions.mapper.js";
import {
  adminSubscriptionsRepository,
  type AdminSubscriptionsRepository,
} from "../repositories/subscriptions.repository.js";
import type {
  ListSubscriptionsQuery,
  SubscriptionEventsQuery,
  UpdateSubscriptionInput,
} from "../validations/subscriptions.validation.js";

const ALLOWED_STATUS_TRANSITIONS: Record<
  SubscriptionStatus,
  readonly SubscriptionStatus[]
> = {
  TRIALING: ["ACTIVE", "PAST_DUE", "CANCELED", "EXPIRED"],
  ACTIVE: ["PAST_DUE", "CANCELED", "EXPIRED"],
  PAST_DUE: ["ACTIVE", "CANCELED", "EXPIRED"],
  CANCELED: ["ACTIVE", "EXPIRED"],
  EXPIRED: ["ACTIVE", "CANCELED"],
};

const DEFAULT_EVENT_LIMIT = 50;

export class AdminSubscriptionsService {
  constructor(
    private readonly repo: AdminSubscriptionsRepository = adminSubscriptionsRepository
  ) {}

  async listSubscriptions(
    query: ListSubscriptionsQuery,
    actor: AuthenticatedAdminUser
  ): Promise<{
    subscriptions: AdminSubscriptionDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const { total, subscriptions } = await this.repo.searchSubscriptions(query);
    const includeBilling = actor.permissions.has("platform.billing.read");
    return {
      subscriptions: subscriptions.map((sub) =>
        toAdminSubscriptionDto(sub, { includeBilling })
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async getSubscriptionDetail(
    farmId: string,
    actor: AuthenticatedAdminUser
  ): Promise<AdminSubscriptionDetailDto> {
    const sub = await this.repo.findDetailByFarmId(farmId);
    if (!sub) {
      throw new NotFoundError("Farm subscription not found.");
    }

    const includeBilling = actor.permissions.has("platform.billing.read");
    const [planCatalog, events, billingSummaryRow] = await Promise.all([
      this.repo.findPlanCatalogEntry(sub.plan),
      this.repo.findEvents(sub.id, { skip: 0, take: DEFAULT_EVENT_LIMIT }),
      includeBilling ? this.repo.getBillingSummary(sub.id) : Promise.resolve(null),
    ]);

    const billingSummary = billingSummaryRow
      ? toSubscriptionBillingSummaryDto({
          currency: sub.currency,
          invoiceCount: Number(billingSummaryRow.invoiceCount),
          openInvoiceCount: Number(billingSummaryRow.openInvoiceCount),
          outstandingAmount: normalizeDecimalString(
            billingSummaryRow.outstandingAmount,
            2
          ),
          collectedGross: normalizeDecimalString(
            billingSummaryRow.collectedGross,
            2
          ),
          refundedExecuted: normalizeDecimalString(
            billingSummaryRow.refundedExecuted,
            2
          ),
          netCollected: formatMinorUnits(
            parseDecimalToMinorUnits(billingSummaryRow.collectedGross, 2) -
              parseDecimalToMinorUnits(billingSummaryRow.refundedExecuted, 2),
            2
          ),
        })
      : undefined;

    return {
      subscription: toAdminSubscriptionDto(sub, { includeBilling }),
      farm: sub.farm,
      planCatalog: planCatalog ? toSubscriptionPlanSummaryDto(planCatalog) : null,
      history: events.map((event) =>
        toSubscriptionEventDto(event, { includeBilling })
      ),
      ...(billingSummary ? { billingSummary } : {}),
    };
  }

  async listSubscriptionEvents(
    farmId: string,
    query: SubscriptionEventsQuery,
    actor: AuthenticatedAdminUser
  ): Promise<{
    events: SubscriptionEventDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const sub = await this.repo.findByFarmId(farmId);
    if (!sub) {
      throw new NotFoundError("Farm subscription not found.");
    }
    const includeBilling = actor.permissions.has("platform.billing.read");
    const [total, events] = await Promise.all([
      this.repo.countEvents(sub.id),
      this.repo.findEvents(sub.id, {
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    return {
      events: events.map((event) =>
        toSubscriptionEventDto(event, { includeBilling })
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async updateSubscription(
    farmId: string,
    body: UpdateSubscriptionInput,
    actor: AuthenticatedAdminUser,
    context: { requestId: string; ip?: string; idempotencyKey?: string }
  ): Promise<AdminSubscriptionDto> {
    const includeBilling = actor.permissions.has("platform.billing.read");

    return this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `admin_subscription_update:${farmId}`,
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const locked = await this.repo.lockSubscriptionByFarmId(tx, farmId);
          if (!locked) {
            throw new NotFoundError("Farm subscription not found.");
          }

          const existing = await this.repo.findByFarmIdTx(tx, farmId);
          if (!existing) {
            throw new NotFoundError("Farm subscription not found.");
          }

          if (body.plan && body.plan !== existing.plan) {
            const plan = await this.repo.findPlanCatalogEntryTx(tx, body.plan);
            if (!plan || !plan.isActive) {
              throw new ValidationError(
                "Subscription plan is not active in the billing catalog.",
                { plan: "Plan must exist and be active." }
              );
            }
          }

          if (body.status && body.status !== existing.status) {
            const allowed = ALLOWED_STATUS_TRANSITIONS[existing.status] ?? [];
            if (!allowed.includes(body.status)) {
              throw new ConflictError(
                `Invalid subscription status transition: ${existing.status} -> ${body.status}.`,
                { from: existing.status, to: body.status }
              );
            }
          }

          let nextEndAt: Date | null | undefined;
          if (body.endAt !== undefined) {
            nextEndAt = body.endAt ? new Date(body.endAt) : null;
            if (nextEndAt && nextEndAt <= existing.startAt) {
              throw new ValidationError(
                "Subscription end date must be after the start date.",
                { endAt: "Must be after startAt." }
              );
            }
          }

          const nextPrice =
            body.monthlyPriceBdt !== undefined
              ? new Prisma.Decimal(body.monthlyPriceBdt)
              : undefined;

          const updated = await this.repo.updateByFarmIdTx(tx, farmId, actor.id, {
            ...(body.plan ? { plan: body.plan } : {}),
            ...(body.status ? { status: body.status } : {}),
            ...(nextEndAt !== undefined ? { endAt: nextEndAt } : {}),
            ...(nextPrice !== undefined ? { monthlyPriceBdt: nextPrice } : {}),
          });

          const changedFields: string[] = [];
          if (body.plan && body.plan !== existing.plan) changedFields.push("plan");
          if (body.status && body.status !== existing.status) changedFields.push("status");
          if (nextPrice !== undefined) changedFields.push("monthlyPriceBdt");
          if (nextEndAt !== undefined) changedFields.push("endAt");

          const eventType =
            changedFields.length === 1
              ? `${changedFields[0]!.toUpperCase()}_CHANGED`
              : changedFields.length > 1
                ? "SUBSCRIPTION_UPDATED"
                : "SUBSCRIPTION_TOUCHED";

          await this.repo.createSubscriptionEvent(tx, {
            subscriptionId: existing.id,
            farmId: existing.farmId,
            eventType,
            fromPlan: existing.plan,
            toPlan: updated.plan,
            fromStatus: existing.status,
            toStatus: updated.status,
            fromAmount: existing.monthlyPriceBdt,
            toAmount: updated.monthlyPriceBdt,
            currency: updated.currency,
            actorAdminId: actor.id,
            reason: body.reason,
            metadata: {
              changedFields,
              endAtFrom: existing.endAt ? existing.endAt.toISOString() : null,
              endAtTo: updated.endAt ? updated.endAt.toISOString() : null,
            },
          });

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "SUBSCRIPTION_UPDATED",
              targetType: "subscription",
              targetId: existing.id,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              before: {
                plan: existing.plan,
                status: existing.status,
                monthlyPriceBdt: existing.monthlyPriceBdt.toString(),
                currency: existing.currency,
                endAt: existing.endAt ? existing.endAt.toISOString() : null,
              },
              after: {
                plan: updated.plan,
                status: updated.status,
                monthlyPriceBdt: updated.monthlyPriceBdt.toString(),
                currency: updated.currency,
                endAt: updated.endAt ? updated.endAt.toISOString() : null,
              },
            },
            tx
          );

          return {
            statusCode: 200,
            body: toAdminSubscriptionDto(updated, { includeBilling }),
          };
        },
      })
    ).then((result) => result.body);
  }
}

export const adminSubscriptionsService = new AdminSubscriptionsService();
