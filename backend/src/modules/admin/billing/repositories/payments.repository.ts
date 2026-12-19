import {
  Prisma,
  type BillingEvidenceType,
  type PaymentAttemptStatus,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type { ListPaymentsQuery } from "../validations/payments.validation.js";

const attemptInclude = {
  requestedByAdmin: { select: { id: true, displayName: true } },
} satisfies Prisma.PaymentAttemptInclude;

export class BillingPaymentsRepository {
  withTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  async searchPayments(query: ListPaymentsQuery) {
    const prisma = getPrisma();
    const where: Prisma.BillingPaymentWhereInput = {
      ...(query.farmId ? { farmId: query.farmId } : {}),
      ...(query.invoiceId ? { invoiceId: query.invoiceId } : {}),
      ...(query.provider ? { provider: query.provider } : {}),
    };

    const [total, payments] = await Promise.all([
      prisma.billingPayment.count({ where }),
      prisma.billingPayment.findMany({
        where,
        include: {
          verifiedByAdmin: { select: { id: true, displayName: true } },
          invoice: {
            select: { id: true, invoiceNumber: true, status: true },
          },
        },
        orderBy: { paidAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return { total, payments };
  }

  findPaymentByProviderTransactionTx(
    tx: Prisma.TransactionClient,
    provider: string,
    providerTransactionId: string
  ) {
    return tx.billingPayment.findUnique({
      where: {
        provider_providerTransactionId: { provider, providerTransactionId },
      },
    });
  }

  findPaymentByAttemptIdTx(
    tx: Prisma.TransactionClient,
    paymentAttemptId: string
  ) {
    return tx.billingPayment.findFirst({ where: { paymentAttemptId } });
  }

  createPaymentTx(
    tx: Prisma.TransactionClient,
    data: {
      invoiceId: string;
      subscriptionId: string;
      farmId: string;
      paymentAttemptId?: string;
      provider: string;
      providerTransactionId: string;
      providerReference?: string;
      amount: Prisma.Decimal;
      currency: string;
      evidenceType: BillingEvidenceType;
      evidenceReference: string;
      paidAt: Date;
      verifiedAt: Date;
      verifiedByAdminId: string;
    }
  ) {
    return tx.billingPayment.create({
      data,
      include: {
        verifiedByAdmin: { select: { id: true, displayName: true } },
      },
    });
  }

  findAttemptByIdTx(tx: Prisma.TransactionClient, attemptId: string) {
    return tx.paymentAttempt.findUnique({
      where: { id: attemptId },
      include: attemptInclude,
    });
  }

  async lockAttemptTx(
    tx: Prisma.TransactionClient,
    attemptId: string
  ): Promise<boolean> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "payment_attempts" WHERE "id" = ${attemptId}::uuid FOR UPDATE
    `;
    return rows.length > 0;
  }

  async getNextAttemptNumberTx(
    tx: Prisma.TransactionClient,
    invoiceId: string
  ): Promise<number> {
    const aggregate = await tx.paymentAttempt.aggregate({
      where: { invoiceId },
      _max: { attemptNumber: true },
    });
    return (aggregate._max.attemptNumber ?? 0) + 1;
  }

  createAttemptTx(
    tx: Prisma.TransactionClient,
    data: {
      invoiceId: string;
      subscriptionId: string;
      farmId: string;
      attemptNumber: number;
      provider: string;
      providerReference?: string;
      amount: Prisma.Decimal;
      currency: string;
      status: PaymentAttemptStatus;
      requestedByAdminId: string;
    }
  ) {
    return tx.paymentAttempt.create({
      data,
      include: attemptInclude,
    });
  }

  updateAttemptTx(
    tx: Prisma.TransactionClient,
    attemptId: string,
    data: {
      status?: PaymentAttemptStatus;
      providerReference?: string;
      failureCode?: string | null;
      failureMessage?: string | null;
      completedAt?: Date | null;
    }
  ) {
    return tx.paymentAttempt.update({
      where: { id: attemptId },
      data,
      include: attemptInclude,
    });
  }
}

export const billingPaymentsRepository = new BillingPaymentsRepository();
