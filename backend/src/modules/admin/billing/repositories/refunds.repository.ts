import {
  Prisma,
  type RefundStatus,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type { ListRefundsQuery } from "../validations/refunds.validation.js";

const refundInclude = {
  invoice: { select: { id: true, invoiceNumber: true, status: true } },
  billingPayment: {
    select: {
      id: true,
      provider: true,
      providerTransactionId: true,
      amount: true,
      currency: true,
    },
  },
  requestedByAdmin: { select: { id: true, displayName: true } },
  reviewedByAdmin: { select: { id: true, displayName: true } },
  executedByAdmin: { select: { id: true, displayName: true } },
} satisfies Prisma.RefundRequestInclude;

export class BillingRefundsRepository {
  withTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  async searchRefunds(query: ListRefundsQuery) {
    const prisma = getPrisma();
    const where: Prisma.RefundRequestWhereInput = {
      ...(query.status ? { status: query.status as RefundStatus } : {}),
      ...(query.farmId ? { farmId: query.farmId } : {}),
      ...(query.invoiceId ? { invoiceId: query.invoiceId } : {}),
    };

    const [total, refunds] = await Promise.all([
      prisma.refundRequest.count({ where }),
      prisma.refundRequest.findMany({
        where,
        include: refundInclude,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return { total, refunds };
  }

  findRefundById(refundId: string) {
    return getPrisma().refundRequest.findUnique({
      where: { id: refundId },
      include: refundInclude,
    });
  }

  findRefundByIdTx(tx: Prisma.TransactionClient, refundId: string) {
    return tx.refundRequest.findUnique({
      where: { id: refundId },
      include: refundInclude,
    });
  }

  async lockRefundTx(
    tx: Prisma.TransactionClient,
    refundId: string
  ): Promise<boolean> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "refund_requests" WHERE "id" = ${refundId}::uuid FOR UPDATE
    `;
    return rows.length > 0;
  }

  async lockBillingPaymentTx(
    tx: Prisma.TransactionClient,
    billingPaymentId: string
  ): Promise<boolean> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "billing_payments" WHERE "id" = ${billingPaymentId}::uuid FOR UPDATE
    `;
    return rows.length > 0;
  }

  findBillingPaymentByIdTx(
    tx: Prisma.TransactionClient,
    billingPaymentId: string
  ) {
    return tx.billingPayment.findUnique({
      where: { id: billingPaymentId },
    });
  }

  async sumActiveRefundsForPaymentTx(
    tx: Prisma.TransactionClient,
    billingPaymentId: string
  ): Promise<string> {
    const result = await tx.refundRequest.aggregate({
      where: {
        billingPaymentId,
        status: { in: ["PENDING", "APPROVED", "EXECUTED"] as RefundStatus[] },
      },
      _sum: { amount: true },
    });
    return result._sum.amount ? result._sum.amount.toString() : "0";
  }

  findExecutedRefundByProviderReferenceTx(
    tx: Prisma.TransactionClient,
    providerRefundReference: string
  ) {
    return tx.refundRequest.findFirst({
      where: { providerRefundReference, status: "EXECUTED" },
    });
  }

  createRefundTx(
    tx: Prisma.TransactionClient,
    data: {
      invoiceId: string;
      billingPaymentId: string;
      subscriptionId: string;
      farmId: string;
      amount: Prisma.Decimal;
      currency: string;
      reason: string;
      status: RefundStatus;
      requestedByAdminId: string;
    }
  ) {
    return tx.refundRequest.create({
      data,
      include: refundInclude,
    });
  }

  updateRefundTx(
    tx: Prisma.TransactionClient,
    refundId: string,
    data: {
      status?: RefundStatus;
      reviewedByAdminId?: string;
      reviewedAt?: Date;
      reviewNote?: string | null;
      executedByAdminId?: string;
      executedAt?: Date;
      providerRefundReference?: string;
    }
  ) {
    return tx.refundRequest.update({
      where: { id: refundId },
      data,
      include: refundInclude,
    });
  }
}

export const billingRefundsRepository = new BillingRefundsRepository();
