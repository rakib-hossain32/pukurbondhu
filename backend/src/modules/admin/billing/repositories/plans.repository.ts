import {
  Prisma,
  type BillingInterval,
  type SubscriptionPlan,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";

const planInclude = {
  prices: {
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
    take: 100,
    include: {
      createdBy: { select: { id: true, displayName: true } },
    },
  },
} satisfies Prisma.BillingPlanInclude;

export class BillingPlansRepository {
  withTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  listPlans(includeInactive: boolean) {
    return getPrisma().billingPlan.findMany({
      where: includeInactive ? undefined : { isActive: true },
      include: planInclude,
      orderBy: { code: "asc" },
    });
  }

  findPlanByCode(code: SubscriptionPlan) {
    return getPrisma().billingPlan.findUnique({
      where: { code },
      include: planInclude,
    });
  }

  findPlanByCodeTx(tx: Prisma.TransactionClient, code: SubscriptionPlan) {
    return tx.billingPlan.findUnique({
      where: { code },
      include: planInclude,
    });
  }

  createPlanTx(
    tx: Prisma.TransactionClient,
    data: {
      code: SubscriptionPlan;
      name: string;
      description: string;
      isActive: boolean;
      entitlements: Prisma.InputJsonValue;
    }
  ) {
    return tx.billingPlan.create({
      data,
      include: planInclude,
    });
  }

  updatePlanTx(
    tx: Prisma.TransactionClient,
    code: SubscriptionPlan,
    data: {
      name?: string;
      description?: string;
      isActive?: boolean;
      entitlements?: Prisma.InputJsonValue;
    }
  ) {
    return tx.billingPlan.update({
      where: { code },
      data,
      include: planInclude,
    });
  }

  findPriceByUniqueTx(
    tx: Prisma.TransactionClient,
    params: {
      planId: string;
      currency: string;
      billingInterval: BillingInterval;
      effectiveFrom: Date;
    }
  ) {
    return tx.billingPlanPrice.findUnique({
      where: {
        planId_currency_billingInterval_effectiveFrom: params,
      },
    });
  }

  createPriceTx(
    tx: Prisma.TransactionClient,
    data: {
      planId: string;
      currency: string;
      amount: Prisma.Decimal;
      billingInterval: BillingInterval;
      effectiveFrom: Date;
      createdByAdminId: string;
    }
  ) {
    return tx.billingPlanPrice.create({
      data,
      include: {
        createdBy: { select: { id: true, displayName: true } },
      },
    });
  }

  findApplicablePriceTx(
    tx: Prisma.TransactionClient,
    params: {
      planCode: SubscriptionPlan;
      currency: string;
      billingInterval: BillingInterval;
      effectiveFrom: Date;
    }
  ) {
    return tx.billingPlanPrice.findFirst({
      where: {
        plan: { code: params.planCode },
        currency: params.currency,
        billingInterval: params.billingInterval,
        effectiveFrom: { lte: params.effectiveFrom },
      },
      orderBy: { effectiveFrom: "desc" },
    });
  }
}

export const billingPlansRepository = new BillingPlansRepository();
