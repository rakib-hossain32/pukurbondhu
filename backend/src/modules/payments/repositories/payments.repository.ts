import { PaymentMethod, type Prisma } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";
import type { RecordPaymentInput } from "../validations/payments.validation.js";

export class PaymentsRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findSaleByIdTx(tx: Prisma.TransactionClient, saleId: string) {
    return tx.sale.findUnique({ where: { id: saleId } });
  }

  createPaymentTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      saleId: string;
      amount: string;
      recordedByUserId: string;
      recordedByBn: string;
      body: RecordPaymentInput;
    }
  ) {
    return tx.payment.create({
      data: {
        farmId: params.farmId,
        saleId: params.saleId,
        amount: params.amount,
        paymentDate: new Date(params.body.paymentDate),
        method: params.body.method as PaymentMethod,
        referenceNo: params.body.referenceNo,
        notesBn: params.body.notesBn,
        recordedByUserId: params.recordedByUserId,
        recordedByBn: params.recordedByBn,
      },
    });
  }

  async applySalePaymentAtomicTx(
    tx: Prisma.TransactionClient,
    params: {
      saleId: string;
      expectedVersion: number;
      paymentAmount: string;
      nextReceived: string;
      nextDue: string;
    }
  ) {
    const res = await tx.sale.updateMany({
      where: {
        id: params.saleId,
        voided: false,
        version: params.expectedVersion,
        dueAmount: { gte: params.paymentAmount },
      },
      data: {
        receivedAmount: params.nextReceived,
        dueAmount: params.nextDue,
        version: { increment: 1 },
      },
    });
    if (res.count === 0) {
      return null;
    }
    return tx.sale.findUniqueOrThrow({ where: { id: params.saleId } });
  }

  createPaymentAuditEventTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      paymentId: string;
      actorUserId: string;
      actorNameBn: string;
      previousDue: number;
      amount: number;
      nextDue: number;
      requestId: string;
    }
  ) {
    return tx.auditEvent.create({
      data: {
        farmId: params.farmId,
        entityType: "PAYMENT",
        entityId: params.paymentId,
        actionBn: "বিক্রি পেমেন্ট আদায়",
        actorUserId: params.actorUserId,
        actorNameBn: params.actorNameBn,
        reasonBn: "Payment recorded",
        previousJson: { dueAmount: params.previousDue },
        nextJson: { amount: params.amount, dueAmount: params.nextDue },
        requestId: params.requestId,
      },
    });
  }
}

export const paymentsRepository = new PaymentsRepository();
