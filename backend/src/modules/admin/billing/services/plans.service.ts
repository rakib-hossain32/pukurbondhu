import {
  Prisma,
  type SubscriptionPlan,
} from "../../../../../generated/prisma/client.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import {
  DomainConflictError,
  NotFoundError,
} from "../../../../common/errors/app-error.js";
import { runWithIdempotency } from "../../../../database/transactions/idempotency.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import type { BillingPlanDto, BillingPlanPriceDto } from "../dto/plans.dto.js";
import {
  toBillingPlanDto,
  toBillingPlanPriceDto,
} from "../mappers/billing.mapper.js";
import {
  billingPlansRepository,
  type BillingPlansRepository,
} from "../repositories/plans.repository.js";
import type {
  AddPlanPriceInput,
  CreatePlanInput,
  UpdatePlanInput,
} from "../validations/plans.validation.js";

type MutationContext = {
  requestId: string;
  ip?: string;
  idempotencyKey?: string;
};

export class BillingPlansService {
  constructor(
    private readonly repo: BillingPlansRepository = billingPlansRepository
  ) {}

  async listPlans(
    includeInactive: boolean
  ): Promise<{ plans: BillingPlanDto[] }> {
    const plans = await this.repo.listPlans(includeInactive);
    return { plans: plans.map(toBillingPlanDto) };
  }

  async createPlan(
    body: CreatePlanInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<BillingPlanDto> {
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: "billing_plan_create",
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const existing = await this.repo.findPlanByCodeTx(tx, body.code);
          if (existing) {
            throw new DomainConflictError(
              "PLAN_ALREADY_EXISTS",
              "A billing plan with this code already exists.",
              { code: body.code }
            );
          }

          const created = await this.repo.createPlanTx(tx, {
            code: body.code,
            name: body.name,
            description: body.description,
            isActive: body.isActive,
            entitlements: body.entitlements as Prisma.InputJsonValue,
          });

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "PLAN_CREATED",
              targetType: "billing_plan",
              targetId: created.id,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              after: {
                code: created.code,
                name: created.name,
                description: created.description,
                isActive: created.isActive,
                entitlements: created.entitlements,
              },
            },
            tx
          );

          return { statusCode: 201, body: toBillingPlanDto(created) };
        },
      })
    );
    return result.body;
  }

  async updatePlan(
    code: SubscriptionPlan,
    body: UpdatePlanInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<BillingPlanDto> {
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `billing_plan_update:${code}`,
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const existing = await this.repo.findPlanByCodeTx(tx, code);
          if (!existing) {
            throw new NotFoundError("Billing plan not found.");
          }

          const updated = await this.repo.updatePlanTx(tx, code, {
            ...(body.name !== undefined ? { name: body.name } : {}),
            ...(body.description !== undefined
              ? { description: body.description }
              : {}),
            ...(body.isActive !== undefined
              ? { isActive: body.isActive }
              : {}),
            ...(body.entitlements !== undefined
              ? {
                  entitlements: body.entitlements as Prisma.InputJsonValue,
                }
              : {}),
          });

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "PLAN_UPDATED",
              targetType: "billing_plan",
              targetId: existing.id,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              before: {
                name: existing.name,
                description: existing.description,
                isActive: existing.isActive,
                entitlements: existing.entitlements,
              },
              after: {
                name: updated.name,
                description: updated.description,
                isActive: updated.isActive,
                entitlements: updated.entitlements,
              },
            },
            tx
          );

          return { statusCode: 200, body: toBillingPlanDto(updated) };
        },
      })
    );
    return result.body;
  }

  async addPlanPrice(
    code: SubscriptionPlan,
    body: AddPlanPriceInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<BillingPlanPriceDto> {
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `billing_plan_price_add:${code}`,
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const plan = await this.repo.findPlanByCodeTx(tx, code);
          if (!plan) {
            throw new NotFoundError("Billing plan not found.");
          }

          const effectiveFrom = new Date(body.effectiveFrom);
          const existingPrice = await this.repo.findPriceByUniqueTx(tx, {
            planId: plan.id,
            currency: body.currency,
            billingInterval: body.billingInterval,
            effectiveFrom,
          });
          if (existingPrice) {
            throw new DomainConflictError(
              "PLAN_PRICE_EXISTS",
              "A price already exists for this plan, currency, interval and effective date.",
              {
                planCode: code,
                currency: body.currency,
                billingInterval: body.billingInterval,
                effectiveFrom: effectiveFrom.toISOString(),
              }
            );
          }

          const price = await this.repo.createPriceTx(tx, {
            planId: plan.id,
            currency: body.currency,
            amount: new Prisma.Decimal(body.amount),
            billingInterval: body.billingInterval,
            effectiveFrom,
            createdByAdminId: actor.id,
          });

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "PLAN_PRICE_ADDED",
              targetType: "billing_plan",
              targetId: plan.id,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              after: {
                priceId: price.id,
                code: plan.code,
                currency: price.currency,
                amount: price.amount.toString(),
                billingInterval: price.billingInterval,
                effectiveFrom: price.effectiveFrom.toISOString(),
              },
            },
            tx
          );

          return { statusCode: 201, body: toBillingPlanPriceDto(price) };
        },
      })
    );
    return result.body;
  }
}

export const billingPlansService = new BillingPlansService();
