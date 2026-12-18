import type { Payment, Sale } from "../../../../generated/prisma/client.js";
import type { PaymentSummaryDto, SaleDto } from "../dto/sales.dto.js";

export function toSaleDto(sale: Sale): SaleDto {
  return {
    id: sale.id,
    farmId: sale.farmId,
    pondId: sale.pondId,
    cycleId: sale.cycleId,
    harvestId: sale.harvestId,
    buyerNameBn: sale.buyerNameBn,
    buyerPhone: sale.buyerPhone,
    speciesBn: sale.speciesBn,
    fishCount: sale.fishCount,
    weightKg: Number(sale.weightKg),
    pricePerKg: Number(sale.pricePerKg),
    grossAmount: Number(sale.grossAmount),
    deductions: Number(sale.deductions),
    netTotal: Number(sale.netTotal),
    receivedAmount: Number(sale.receivedAmount),
    dueAmount: Number(sale.dueAmount),
    saleDate: sale.saleDate,
    dueDate: sale.dueDate,
    notesBn: sale.notesBn,
    voided: sale.voided,
    voidedAt: sale.voidedAt,
    voidReasonBn: sale.voidReasonBn,
    version: sale.version,
    createdAt: sale.createdAt,
    updatedAt: sale.updatedAt,
  };
}

export function toPaymentDto(payment: Payment): PaymentSummaryDto {
  return {
    id: payment.id,
    farmId: payment.farmId,
    saleId: payment.saleId,
    amount: Number(payment.amount),
    currency: payment.currency,
    paymentDate: payment.paymentDate,
    method: payment.method,
    referenceNo: payment.referenceNo,
    notesBn: payment.notesBn,
    recordedByUserId: payment.recordedByUserId,
    recordedByBn: payment.recordedByBn,
    voided: payment.voided,
    createdAt: payment.createdAt,
  };
}
