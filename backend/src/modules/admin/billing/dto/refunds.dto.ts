import type { BillingAdminRefDto } from "./billing-common.dto.js";

export interface RefundRequestDto {
  id: string;
  invoiceId: string;
  billingPaymentId: string;
  subscriptionId: string;
  farmId: string;
  amount: string;
  currency: string;
  reason: string;
  status: string;
  requestedByAdminId: string;
  requestedByAdmin: BillingAdminRefDto | null;
  requestedAt: string;
  reviewedByAdminId: string | null;
  reviewedByAdmin: BillingAdminRefDto | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  executedByAdminId: string | null;
  executedByAdmin: BillingAdminRefDto | null;
  executedAt: string | null;
  providerRefundReference: string | null;
  createdAt: string;
  updatedAt: string;
  invoice?: {
    id: string;
    invoiceNumber: string;
    status: string;
  };
  billingPayment?: {
    id: string;
    provider: string;
    providerTransactionId: string;
    amount: string;
    currency: string;
  };
}
