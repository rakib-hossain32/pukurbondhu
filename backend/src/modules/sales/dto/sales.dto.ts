export interface SaleDto {
  id: string;
  farmId: string;
  pondId: string | null;
  cycleId: string | null;
  harvestId: string | null;
  buyerNameBn: string;
  buyerPhone: string;
  speciesBn: string;
  fishCount: number;
  weightKg: number;
  pricePerKg: number;
  grossAmount: number;
  deductions: number;
  netTotal: number;
  receivedAmount: number;
  dueAmount: number;
  saleDate: Date;
  dueDate: Date | null;
  notesBn: string;
  voided: boolean;
  voidedAt: Date | null;
  voidReasonBn: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentSummaryDto {
  id: string;
  farmId: string;
  saleId: string;
  amount: number;
  currency: string;
  paymentDate: Date;
  method: string;
  referenceNo: string;
  notesBn: string;
  recordedByUserId: string;
  recordedByBn: string;
  voided: boolean;
  createdAt: Date;
}
