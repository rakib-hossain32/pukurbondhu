import type { InvoiceSummaryDto } from "./billing-common.dto.js";
import type { BillingPaymentDto, PaymentAttemptDto } from "./payments.dto.js";
import type { RefundRequestDto } from "./refunds.dto.js";

export interface BillingPeriodDto {
  id: string;
  subscriptionId: string;
  farmId: string;
  periodStart: string;
  periodEnd: string;
  currency: string;
  amountDue: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceFarmSummaryDto {
  id: string;
  nameBn: string;
  nameEn: string;
  districtBn: string;
  currency: string;
  status: string;
}

export interface InvoiceSubscriptionSummaryDto {
  id: string;
  plan: string;
  status: string;
  currency: string;
  startAt: string;
  endAt: string | null;
}

export interface InvoiceDetailDto extends InvoiceSummaryDto {
  billingPeriod: BillingPeriodDto | null;
  farm: InvoiceFarmSummaryDto;
  subscription: InvoiceSubscriptionSummaryDto;
  paymentAttempts: PaymentAttemptDto[];
  payments: BillingPaymentDto[];
  refunds: RefundRequestDto[];
}
