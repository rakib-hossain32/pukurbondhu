export interface BillingAdminRefDto {
  id: string;
  displayName: string;
}

export interface InvoiceSummaryDto {
  id: string;
  invoiceNumber: string;
  subscriptionId: string;
  farmId: string;
  billingPeriodId: string | null;
  status: string;
  currency: string;
  totalAmount: string;
  amountPaid: string;
  amountRefunded: string;
  outstandingAmount: string;
  issuedAt: string | null;
  dueAt: string;
  paidAt: string | null;
  voidedAt: string | null;
  createdByAdminId: string | null;
  createdAt: string;
  updatedAt: string;
  isOverdue: boolean;
}
