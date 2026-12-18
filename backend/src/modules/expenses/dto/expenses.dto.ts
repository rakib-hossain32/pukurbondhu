export interface ExpenseDto {
  id: string;
  farmId: string;
  pondId: string | null;
  cycleId: string | null;
  categoryBn: string;
  amount: number;
  currency: string;
  expenseDate: Date;
  paymentDate: Date | null;
  supplierBn: string;
  paymentStatus: string;
  isInventoryPurchase: boolean;
  notesBn: string;
  createdById: string;
  createdByBn: string;
  voided: boolean;
  voidedAt: Date | null;
  voidedById: string | null;
  voidedByBn: string | null;
  voidReasonBn: string | null;
  version: number;
  clientMutationId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
