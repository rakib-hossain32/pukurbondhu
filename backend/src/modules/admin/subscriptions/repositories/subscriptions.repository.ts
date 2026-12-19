import {
  Prisma,
  type SubscriptionPlan,
  type SubscriptionStatus,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type { ListSubscriptionsQuery } from "../validations/subscriptions.validation.js";

export interface SubscriptionEventWriteData {
  subscriptionId: string;
  farmId: string;
  eventType: string;
  fromPlan?: SubscriptionPlan | null;
  toPlan?: SubscriptionPlan | null;
  fromStatus?: SubscriptionStatus | null;
  toStatus?: SubscriptionStatus | null;
  fromAmount?: Prisma.Decimal | null;
  toAmount?: Prisma.Decimal | null;
  currency?: string | null;
  actorAdminId?: string | null;
  reason: string;
  metadata?: Prisma.InputJsonValue;
}

export interface SubscriptionBillingSummaryRow {
  invoiceCount: number;
  openInvoiceCount: number;
  outstandingAmount: string;
  collectedGross: string;
  refundedExecuted: string;
}

export class AdminSubscriptionsRepository {
  async searchSubscriptions(query: ListSubscriptionsQuery) {
    const prisma = getPrisma();
    const where: Prisma.SubscriptionWhereInput = {
      ...(query.plan ? { plan: query.plan as SubscriptionPlan } : {}),
      ...(query.status ? { status: query.status as SubscriptionStatus } : {}),
      ...(query.q
        ? {
            farm: {
              is: {
                OR: [
                  { nameBn: { contains: query.q, mode: "insensitive" } },
                  { nameEn: { contains: query.q, mode: "insensitive" } },
                ],
              },
            },
          }
        : {}),
    };

    const [total, subscriptions] = await Promise.all([
      prisma.subscription.count({ where }),
      prisma.subscription.findMany({
        where,
        include: {
          farm: {
            select: { id: true, nameBn: true, nameEn: true, districtBn: true },
          },
        },
        orderBy: { updatedAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return { total, subscriptions };
  }

  findByFarmId(farmId: string) {
    return getPrisma().subscription.findUnique({ where: { farmId } });
  }

  findDetailByFarmId(farmId: string) {
    return getPrisma().subscription.findUnique({
      where: { farmId },
      include: {
        farm: {
          select: {
            id: true,
            nameBn: true,
            nameEn: true,
            districtBn: true,
            currency: true,
            status: true,
            ownerUserId: true,
          },
        },
      },
    });
  }

  findPlanCatalogEntry(code: SubscriptionPlan) {
    return getPrisma().billingPlan.findUnique({ where: { code } });
  }

  findPlanCatalogEntryTx(
    tx: Prisma.TransactionClient,
    code: SubscriptionPlan
  ) {
    return tx.billingPlan.findUnique({ where: { code } });
  }

  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) {
    return getPrisma().$transaction(fn);
  }

  async lockSubscriptionByFarmId(
    tx: Prisma.TransactionClient,
    farmId: string
  ): Promise<boolean> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "subscriptions" WHERE "farmId" = ${farmId}::uuid FOR UPDATE
    `;
    return rows.length > 0;
  }

  findByFarmIdTx(tx: Prisma.TransactionClient, farmId: string) {
    return tx.subscription.findUnique({
      where: { farmId },
      include: {
        farm: {
          select: {
            id: true,
            nameBn: true,
            nameEn: true,
            districtBn: true,
            currency: true,
            status: true,
            ownerUserId: true,
          },
        },
      },
    });
  }

  updateByFarmIdTx(
    tx: Prisma.TransactionClient,
    farmId: string,
    adminId: string,
    body: {
      plan?: SubscriptionPlan;
      status?: SubscriptionStatus;
      endAt?: Date | null;
      monthlyPriceBdt?: Prisma.Decimal;
    }
  ) {
    return tx.subscription.update({
      where: { farmId },
      data: {
        ...(body.plan !== undefined ? { plan: body.plan } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.endAt !== undefined ? { endAt: body.endAt } : {}),
        ...(body.monthlyPriceBdt !== undefined
          ? { monthlyPriceBdt: body.monthlyPriceBdt }
          : {}),
        updatedByAdminId: adminId,
      },
      include: {
        farm: {
          select: { id: true, nameBn: true, nameEn: true, districtBn: true },
        },
      },
    });
  }

  createSubscriptionEvent(
    tx: Prisma.TransactionClient,
    data: SubscriptionEventWriteData
  ) {
    return tx.subscriptionEvent.create({ data });
  }

  countEvents(subscriptionId: string) {
    return getPrisma().subscriptionEvent.count({ where: { subscriptionId } });
  }

  findEvents(subscriptionId: string, params: { skip: number; take: number }) {
    return getPrisma().subscriptionEvent.findMany({
      where: { subscriptionId },
      include: {
        actorAdmin: { select: { id: true, displayName: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: params.skip,
      take: params.take,
    });
  }

  async getBillingSummary(
    subscriptionId: string
  ): Promise<SubscriptionBillingSummaryRow> {
    const rows = await getPrisma().$queryRaw<SubscriptionBillingSummaryRow[]>`
      SELECT
        (SELECT COUNT(*)::int FROM "invoices" WHERE "subscriptionId" = ${subscriptionId}::uuid) AS "invoiceCount",
        (
          SELECT COUNT(*)::int FROM "invoices"
          WHERE "subscriptionId" = ${subscriptionId}::uuid
            AND "status" IN ('ISSUED', 'PARTIALLY_PAID', 'OVERDUE')
        ) AS "openInvoiceCount",
        (
          SELECT COALESCE(SUM("totalAmount" - "amountPaid"), 0)::text
          FROM "invoices"
          WHERE "subscriptionId" = ${subscriptionId}::uuid AND "status" <> 'VOID'
        ) AS "outstandingAmount",
        (
          SELECT COALESCE(SUM("amount"), 0)::text
          FROM "billing_payments"
          WHERE "subscriptionId" = ${subscriptionId}::uuid
        ) AS "collectedGross",
        (
          SELECT COALESCE(SUM("amount"), 0)::text
          FROM "refund_requests"
          WHERE "subscriptionId" = ${subscriptionId}::uuid AND "status" = 'EXECUTED'
        ) AS "refundedExecuted"
    `;
    return (
      rows[0] ?? {
        invoiceCount: 0,
        openInvoiceCount: 0,
        outstandingAmount: "0",
        collectedGross: "0",
        refundedExecuted: "0",
      }
    );
  }
}

export const adminSubscriptionsRepository = new AdminSubscriptionsRepository();
