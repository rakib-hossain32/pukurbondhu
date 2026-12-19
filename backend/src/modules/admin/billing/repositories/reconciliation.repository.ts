import {
  Prisma,
  type ProviderEventStatus,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type { ListProviderEventsQuery } from "../validations/reconciliation.validation.js";

const eventInclude = {
  processedByAdmin: { select: { id: true, displayName: true } },
} satisfies Prisma.BillingProviderEventInclude;

export class BillingReconciliationRepository {
  withTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  async searchEvents(query: ListProviderEventsQuery) {
    const prisma = getPrisma();
    const where: Prisma.BillingProviderEventWhereInput = {
      ...(query.status ? { status: query.status as ProviderEventStatus } : {}),
      ...(query.provider ? { provider: query.provider } : {}),
    };

    const [total, events] = await Promise.all([
      prisma.billingProviderEvent.count({ where }),
      prisma.billingProviderEvent.findMany({
        where,
        include: eventInclude,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return { total, events };
  }

  findEventById(eventId: string) {
    return getPrisma().billingProviderEvent.findUnique({
      where: { id: eventId },
      include: eventInclude,
    });
  }

  findEventByIdTx(tx: Prisma.TransactionClient, eventId: string) {
    return tx.billingProviderEvent.findUnique({
      where: { id: eventId },
      include: eventInclude,
    });
  }

  async lockEventTx(
    tx: Prisma.TransactionClient,
    eventId: string
  ): Promise<boolean> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "billing_provider_events" WHERE "id" = ${eventId}::uuid FOR UPDATE
    `;
    return rows.length > 0;
  }

  findEventByUniqueTx(
    tx: Prisma.TransactionClient,
    params: {
      provider: string;
      providerTransactionId: string;
      eventType: string;
    }
  ) {
    return tx.billingProviderEvent.findUnique({
      where: {
        provider_providerTransactionId_eventType: params,
      },
      include: eventInclude,
    });
  }

  createEventTx(
    tx: Prisma.TransactionClient,
    data: {
      provider: string;
      providerTransactionId: string;
      eventType: string;
      providerReference?: string;
      invoiceNumber?: string;
      amount: Prisma.Decimal;
      currency: string;
      occurredAt: Date;
      payloadHash: string;
      evidenceReference: string;
      status: ProviderEventStatus;
    }
  ) {
    return tx.billingProviderEvent.create({
      data,
      include: eventInclude,
    });
  }

  updateEventTx(
    tx: Prisma.TransactionClient,
    eventId: string,
    data: {
      status?: ProviderEventStatus;
      matchedPaymentId?: string | null;
      matchedRefundId?: string | null;
      matchedAttemptId?: string | null;
      resolutionNote?: string | null;
      processedByAdminId?: string;
      processedAt?: Date;
    }
  ) {
    return tx.billingProviderEvent.update({
      where: { id: eventId },
      data,
      include: eventInclude,
    });
  }

  findPaymentForReconciliationTx(
    tx: Prisma.TransactionClient,
    paymentId: string
  ) {
    return tx.billingPayment.findUnique({
      where: { id: paymentId },
      include: {
        invoice: { select: { id: true, invoiceNumber: true } },
      },
    });
  }

  findRefundForReconciliationTx(
    tx: Prisma.TransactionClient,
    refundId: string
  ) {
    return tx.refundRequest.findUnique({
      where: { id: refundId },
      include: { billingPayment: true },
    });
  }

  findAttemptForReconciliationTx(
    tx: Prisma.TransactionClient,
    attemptId: string
  ) {
    return tx.paymentAttempt.findUnique({ where: { id: attemptId } });
  }
}

export const billingReconciliationRepository =
  new BillingReconciliationRepository();
