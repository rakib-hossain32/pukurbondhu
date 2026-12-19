import type { BillingAdminRefDto } from "./billing-common.dto.js";

export interface BillingProviderEventDto {
  id: string;
  provider: string;
  providerTransactionId: string;
  eventType: string;
  providerReference: string | null;
  invoiceNumber: string | null;
  amount: string;
  currency: string;
  occurredAt: string;
  payloadHash: string;
  evidenceReference: string;
  status: string;
  matchedPaymentId: string | null;
  matchedRefundId: string | null;
  matchedAttemptId: string | null;
  resolutionNote: string | null;
  processedByAdminId: string | null;
  processedByAdmin: BillingAdminRefDto | null;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
