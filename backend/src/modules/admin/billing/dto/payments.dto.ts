import type {
  BillingAdminRefDto,
  InvoiceSummaryDto,
} from "./billing-common.dto.js";

export interface PaymentAttemptDto {
  id: string;
  invoiceId: string;
  subscriptionId: string;
  farmId: string;
  attemptNumber: number;
  provider: string;
  providerReference: string | null;
  amount: string;
  currency: string;
  status: string;
  failureCode: string | null;
  failureMessage: string | null;
  requestedByAdminId: string | null;
  requestedByAdmin: BillingAdminRefDto | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface BillingPaymentDto {
  id: string;
  invoiceId: string;
  subscriptionId: string;
  farmId: string;
  paymentAttemptId: string | null;
  provider: string;
  providerTransactionId: string;
  providerReference: string | null;
  amount: string;
  currency: string;
  evidenceType: string;
  evidenceReference: string;
  paidAt: string;
  verifiedAt: string;
  verifiedByAdminId: string | null;
  verifiedByAdmin: BillingAdminRefDto | null;
  createdAt: string;
  invoice?: {
    id: string;
    invoiceNumber: string;
    status: string;
  };
}

export interface RecordPaymentResultDto {
  payment: BillingPaymentDto;
  invoice: InvoiceSummaryDto;
}
