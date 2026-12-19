import {
  Prisma,
  type BillingPeriodStatus,
  type InvoiceStatus,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type { ListInvoicesQuery } from "../validations/invoices.validation.js";

const invoiceListInclude = {
  farm: {
    select: {
      id: true,
      nameBn: true,
      nameEn: true,
      districtBn: true,
      currency: true,
      status: true,
    },
  },
  subscription: {
    select: {
      id: true,
      plan: true,
      status: true,
      currency: true,
      startAt: true,
      endAt: true,
    },
  },
} satisfies Prisma.InvoiceInclude;

const invoiceDetailInclude = {
  ...invoiceListInclude,
  billingPeriod: true,
  paymentAttempts: {
    orderBy: { attemptNumber: "desc" },
    take: 100,
    include: {
      requestedByAdmin: { select: { id: true, displayName: true } },
    },
  },
  payments: {
    orderBy: { paidAt: "desc" },
    take: 100,
    include: {
      verifiedByAdmin: { select: { id: true, displayName: true } },
    },
  },
  refunds: {
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      requestedByAdmin: { select: { id: true, displayName: true } },
      reviewedByAdmin: { select: { id: true, displayName: true } },
      executedByAdmin: { select: { id: true, displayName: true } },
    },
  },
} satisfies Prisma.InvoiceInclude;

export class BillingInvoicesRepository {
  withTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  async markOverdueInvoices(params: {
    farmId?: string;
    invoiceId?: string;
    take?: number;
  }): Promise<number> {
    const prisma = getPrisma();
    const dueRows = await prisma.invoice.findMany({
      where: {
        status: { in: ["ISSUED", "PARTIALLY_PAID"] },
        dueAt: { lt: new Date() },
        ...(params.farmId ? { farmId: params.farmId } : {}),
        ...(params.invoiceId ? { id: params.invoiceId } : {}),
      },
      select: { id: true, billingPeriodId: true },
      orderBy: { dueAt: "asc" },
      take: params.take ?? 200,
    });

    if (dueRows.length === 0) {
      return 0;
    }

    const billingPeriodIds = dueRows
      .map((row) => row.billingPeriodId)
      .filter((id): id is string => id !== null);
    const [result] = await prisma.$transaction([
      prisma.invoice.updateMany({
        where: {
          id: { in: dueRows.map((row) => row.id) },
          status: { in: ["ISSUED", "PARTIALLY_PAID"] },
        },
        data: { status: "OVERDUE" },
      }),
      ...(billingPeriodIds.length > 0
        ? [
            prisma.billingPeriod.updateMany({
              where: {
                id: { in: billingPeriodIds },
                status: { in: ["OPEN", "INVOICED", "PARTIALLY_PAID"] },
              },
              data: { status: "OVERDUE" },
            }),
          ]
        : []),
    ]);
    return result.count;
  }

  async searchInvoices(query: ListInvoicesQuery) {
    const prisma = getPrisma();
    const where: Prisma.InvoiceWhereInput = {
      ...(query.farmId ? { farmId: query.farmId } : {}),
      ...(query.status ? { status: query.status as InvoiceStatus } : {}),
    };

    const [total, invoices] = await Promise.all([
      prisma.invoice.count({ where }),
      prisma.invoice.findMany({
        where,
        include: invoiceListInclude,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return { total, invoices };
  }

  findInvoiceDetailById(invoiceId: string) {
    return getPrisma().invoice.findUnique({
      where: { id: invoiceId },
      include: invoiceDetailInclude,
    });
  }

  findInvoiceById(invoiceId: string) {
    return getPrisma().invoice.findUnique({ where: { id: invoiceId } });
  }

  findInvoiceByIdTx(tx: Prisma.TransactionClient, invoiceId: string) {
    return tx.invoice.findUnique({ where: { id: invoiceId } });
  }

  async lockInvoiceTx(
    tx: Prisma.TransactionClient,
    invoiceId: string
  ): Promise<boolean> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "invoices" WHERE "id" = ${invoiceId}::uuid FOR UPDATE
    `;
    return rows.length > 0;
  }

  async lockSubscriptionByFarmIdTx(
    tx: Prisma.TransactionClient,
    farmId: string
  ): Promise<boolean> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "subscriptions" WHERE "farmId" = ${farmId}::uuid FOR UPDATE
    `;
    return rows.length > 0;
  }

  findSubscriptionByFarmIdTx(tx: Prisma.TransactionClient, farmId: string) {
    return tx.subscription.findUnique({ where: { farmId } });
  }

  findBillingPeriodByRangeTx(
    tx: Prisma.TransactionClient,
    params: {
      subscriptionId: string;
      periodStart: Date;
      periodEnd: Date;
    }
  ) {
    return tx.billingPeriod.findUnique({
      where: {
        subscriptionId_periodStart_periodEnd: {
          subscriptionId: params.subscriptionId,
          periodStart: params.periodStart,
          periodEnd: params.periodEnd,
        },
      },
      include: { invoice: { select: { id: true, status: true } } },
    });
  }

  findOverlappingBillingPeriodTx(
    tx: Prisma.TransactionClient,
    params: {
      subscriptionId: string;
      periodStart: Date;
      periodEnd: Date;
      excludeId?: string;
    }
  ) {
    return tx.billingPeriod.findFirst({
      where: {
        subscriptionId: params.subscriptionId,
        status: { not: "VOID" },
        periodStart: { lt: params.periodEnd },
        periodEnd: { gt: params.periodStart },
        ...(params.excludeId ? { id: { not: params.excludeId } } : {}),
      },
      select: { id: true, periodStart: true, periodEnd: true, status: true },
    });
  }

  createBillingPeriodTx(
    tx: Prisma.TransactionClient,
    data: {
      subscriptionId: string;
      farmId: string;
      periodStart: Date;
      periodEnd: Date;
      currency: string;
      amountDue: Prisma.Decimal;
      status: BillingPeriodStatus;
    }
  ) {
    return tx.billingPeriod.create({ data });
  }

  updateBillingPeriodTx(
    tx: Prisma.TransactionClient,
    billingPeriodId: string,
    data: {
      currency?: string;
      amountDue?: Prisma.Decimal;
      status?: BillingPeriodStatus;
    }
  ) {
    return tx.billingPeriod.update({
      where: { id: billingPeriodId },
      data,
    });
  }

  updateBillingPeriodStatusTx(
    tx: Prisma.TransactionClient,
    billingPeriodId: string,
    status: BillingPeriodStatus
  ) {
    return tx.billingPeriod.update({
      where: { id: billingPeriodId },
      data: { status },
    });
  }

  createInvoiceTx(
    tx: Prisma.TransactionClient,
    data: {
      invoiceNumber: string;
      subscriptionId: string;
      farmId: string;
      billingPeriodId: string;
      status: InvoiceStatus;
      currency: string;
      totalAmount: Prisma.Decimal;
      issuedAt: Date;
      dueAt: Date;
      createdByAdminId: string;
    }
  ) {
    return tx.invoice.create({ data });
  }

  updateInvoiceTx(
    tx: Prisma.TransactionClient,
    invoiceId: string,
    data: {
      status?: InvoiceStatus;
      amountPaid?: Prisma.Decimal;
      amountRefunded?: Prisma.Decimal;
      paidAt?: Date | null;
      voidedAt?: Date | null;
    }
  ) {
    return tx.invoice.update({
      where: { id: invoiceId },
      data,
    });
  }
}

export const billingInvoicesRepository = new BillingInvoicesRepository();
