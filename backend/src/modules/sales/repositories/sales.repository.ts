import { PaymentMethod, type Prisma } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";
import type { CreateSaleInput } from "../validations/sales.validation.js";

export class SalesRepository {
  withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  findHarvestByIdTx(tx: Prisma.TransactionClient, harvestId: string) {
    return tx.harvest.findUnique({ where: { id: harvestId } });
  }

  createSaleTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      pondId: string;
      cycleId: string;
      harvestId: string;
      grossAmount: string;
      deductions: string;
      netTotal: string;
      receivedAmount: string;
      dueAmount: string;
      body: CreateSaleInput;
    }
  ) {
    return tx.sale.create({
      data: {
        farmId: params.farmId,
        pondId: params.pondId,
        cycleId: params.cycleId,
        harvestId: params.harvestId,
        buyerNameBn: params.body.buyerNameBn,
        buyerPhone: params.body.buyerPhone,
        speciesBn: params.body.speciesBn,
        fishCount: params.body.fishCount,
        weightKg: params.body.weightKg,
        pricePerKg: params.body.pricePerKg,
        grossAmount: params.grossAmount,
        deductions: params.deductions,
        netTotal: params.netTotal,
        receivedAmount: params.receivedAmount,
        dueAmount: params.dueAmount,
        saleDate: new Date(params.body.saleDate),
        dueDate: params.body.dueDate ? new Date(params.body.dueDate) : undefined,
        notesBn: params.body.notesBn,
      },
    });
  }

  createInitialPaymentTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      saleId: string;
      amount: string;
      paymentDate: Date;
      method: PaymentMethod;
      referenceNo: string;
      recordedByUserId: string;
      recordedByBn: string;
    }
  ) {
    return tx.payment.create({
      data: {
        farmId: params.farmId,
        saleId: params.saleId,
        amount: params.amount,
        paymentDate: params.paymentDate,
        method: params.method,
        referenceNo: params.referenceNo,
        notesBn: "Sale initial receipt",
        recordedByUserId: params.recordedByUserId,
        recordedByBn: params.recordedByBn,
      },
    });
  }

  createSaleAuditEventTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      saleId: string;
      actorUserId: string;
      actorNameBn: string;
      nextJson: Prisma.InputJsonValue;
      requestId: string;
    }
  ) {
    return tx.auditEvent.create({
      data: {
        farmId: params.farmId,
        entityType: "SALE",
        entityId: params.saleId,
        actionBn: "বিক্রি রেকর্ড",
        actorUserId: params.actorUserId,
        actorNameBn: params.actorNameBn,
        reasonBn: "Sale created",
        nextJson: params.nextJson,
        requestId: params.requestId,
      },
    });
  }
}

export const salesRepository = new SalesRepository();
