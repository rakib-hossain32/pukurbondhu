import {
  formatMinorUnits,
  normalizeDecimalString,
  parseDecimalToMinorUnits,
} from "../../../../common/domain/money.js";
import type {
  BillingAdminRefDto,
  InvoiceSummaryDto,
} from "../dto/billing-common.dto.js";
import type { BillingPlanDto, BillingPlanPriceDto } from "../dto/plans.dto.js";
import type {
  BillingPaymentDto,
  PaymentAttemptDto,
} from "../dto/payments.dto.js";
import type { RefundRequestDto } from "../dto/refunds.dto.js";
import type { BillingProviderEventDto } from "../dto/reconciliation.dto.js";
import type {
  BillingPeriodDto,
  InvoiceDetailDto,
} from "../dto/invoices.dto.js";

type DecimalLike = { toString(): string };
type AdminRefRecord = { id: string; displayName: string } | null;

type BillingPlanPriceRecord = {
  id: string;
  planId: string;
  currency: string;
  amount: DecimalLike;
  billingInterval: string;
  effectiveFrom: Date;
  createdByAdminId: string | null;
  createdByAdmin?: AdminRefRecord;
  createdAt: Date;
};

type BillingPlanRecord = {
  id: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  entitlements: unknown;
  createdAt: Date;
  updatedAt: Date;
  prices: BillingPlanPriceRecord[];
};

type InvoiceRecord = {
  id: string;
  invoiceNumber: string;
  subscriptionId: string;
  farmId: string;
  billingPeriodId: string | null;
  status: string;
  currency: string;
  totalAmount: DecimalLike;
  amountPaid: DecimalLike;
  amountRefunded: DecimalLike;
  issuedAt: Date | null;
  dueAt: Date;
  paidAt: Date | null;
  voidedAt: Date | null;
  createdByAdminId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type BillingPeriodRecord = {
  id: string;
  subscriptionId: string;
  farmId: string;
  periodStart: Date;
  periodEnd: Date;
  currency: string;
  amountDue: DecimalLike;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

type PaymentAttemptRecord = {
  id: string;
  invoiceId: string;
  subscriptionId: string;
  farmId: string;
  attemptNumber: number;
  provider: string;
  providerReference: string | null;
  amount: DecimalLike;
  currency: string;
  status: string;
  failureCode: string | null;
  failureMessage: string | null;
  requestedByAdminId: string | null;
  requestedByAdmin?: AdminRefRecord;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
};

type BillingPaymentRecord = {
  id: string;
  invoiceId: string;
  subscriptionId: string;
  farmId: string;
  paymentAttemptId: string | null;
  provider: string;
  providerTransactionId: string;
  providerReference: string | null;
  amount: DecimalLike;
  currency: string;
  evidenceType: string;
  evidenceReference: string;
  paidAt: Date;
  verifiedAt: Date;
  verifiedByAdminId: string | null;
  verifiedByAdmin?: AdminRefRecord;
  createdAt: Date;
  invoice?: { id: string; invoiceNumber: string; status: string };
};

type RefundRequestRecord = {
  id: string;
  invoiceId: string;
  billingPaymentId: string;
  subscriptionId: string;
  farmId: string;
  amount: DecimalLike;
  currency: string;
  reason: string;
  status: string;
  requestedByAdminId: string;
  requestedByAdmin?: AdminRefRecord;
  requestedAt: Date;
  reviewedByAdminId: string | null;
  reviewedByAdmin?: AdminRefRecord;
  reviewedAt: Date | null;
  reviewNote: string | null;
  executedByAdminId: string | null;
  executedByAdmin?: AdminRefRecord;
  executedAt: Date | null;
  providerRefundReference: string | null;
  createdAt: Date;
  updatedAt: Date;
  invoice?: { id: string; invoiceNumber: string; status: string };
  billingPayment?: {
    id: string;
    provider: string;
    providerTransactionId: string;
    amount: DecimalLike;
    currency: string;
  };
};

type ProviderEventRecord = {
  id: string;
  provider: string;
  providerTransactionId: string;
  eventType: string;
  providerReference: string | null;
  invoiceNumber: string | null;
  amount: DecimalLike;
  currency: string;
  occurredAt: Date;
  payloadHash: string;
  evidenceReference: string;
  status: string;
  matchedPaymentId: string | null;
  matchedRefundId: string | null;
  matchedAttemptId: string | null;
  resolutionNote: string | null;
  processedByAdminId: string | null;
  processedByAdmin?: AdminRefRecord;
  processedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type InvoiceDetailRecord = InvoiceRecord & {
  billingPeriod: BillingPeriodRecord | null;
  farm: {
    id: string;
    nameBn: string;
    nameEn: string;
    districtBn: string;
    currency: string;
    status: string;
  };
  subscription: {
    id: string;
    plan: string;
    status: string;
    currency: string;
    startAt: Date;
    endAt: Date | null;
  };
  paymentAttempts: PaymentAttemptRecord[];
  payments: BillingPaymentRecord[];
  refunds: RefundRequestRecord[];
};

function toMoney(value: DecimalLike | string | number): string {
  return normalizeDecimalString(value.toString(), 2);
}

function toIso(value: Date): string {
  return value.toISOString();
}

function toIsoOrNull(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function toAdminRef(
  admin: AdminRefRecord | undefined
): BillingAdminRefDto | null {
  return admin ? { id: admin.id, displayName: admin.displayName } : null;
}

export function toBillingPlanPriceDto(
  price: BillingPlanPriceRecord
): BillingPlanPriceDto {
  return {
    id: price.id,
    planId: price.planId,
    currency: price.currency,
    amount: toMoney(price.amount),
    billingInterval: price.billingInterval,
    effectiveFrom: toIso(price.effectiveFrom),
    createdByAdminId: price.createdByAdminId,
    createdByAdmin: toAdminRef(price.createdByAdmin),
    createdAt: toIso(price.createdAt),
  };
}

export function toBillingPlanDto(plan: BillingPlanRecord): BillingPlanDto {
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    isActive: plan.isActive,
    entitlements: plan.entitlements,
    createdAt: toIso(plan.createdAt),
    updatedAt: toIso(plan.updatedAt),
    prices: plan.prices.map(toBillingPlanPriceDto),
  };
}

export function toBillingPeriodDto(
  period: BillingPeriodRecord
): BillingPeriodDto {
  return {
    id: period.id,
    subscriptionId: period.subscriptionId,
    farmId: period.farmId,
    periodStart: toIso(period.periodStart),
    periodEnd: toIso(period.periodEnd),
    currency: period.currency,
    amountDue: toMoney(period.amountDue),
    status: period.status,
    createdAt: toIso(period.createdAt),
    updatedAt: toIso(period.updatedAt),
  };
}

export function toInvoiceSummaryDto(invoice: InvoiceRecord): InvoiceSummaryDto {
  const totalMinor = parseDecimalToMinorUnits(invoice.totalAmount.toString(), 2);
  const paidMinor = parseDecimalToMinorUnits(invoice.amountPaid.toString(), 2);
  const isPastDue =
    (invoice.status === "ISSUED" || invoice.status === "PARTIALLY_PAID") &&
    invoice.dueAt.getTime() < Date.now();

  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    subscriptionId: invoice.subscriptionId,
    farmId: invoice.farmId,
    billingPeriodId: invoice.billingPeriodId,
    status: invoice.status,
    currency: invoice.currency,
    totalAmount: toMoney(invoice.totalAmount),
    amountPaid: toMoney(invoice.amountPaid),
    amountRefunded: toMoney(invoice.amountRefunded),
    outstandingAmount: formatMinorUnits(totalMinor - paidMinor, 2),
    issuedAt: toIsoOrNull(invoice.issuedAt),
    dueAt: toIso(invoice.dueAt),
    paidAt: toIsoOrNull(invoice.paidAt),
    voidedAt: toIsoOrNull(invoice.voidedAt),
    createdByAdminId: invoice.createdByAdminId,
    createdAt: toIso(invoice.createdAt),
    updatedAt: toIso(invoice.updatedAt),
    isOverdue: invoice.status === "OVERDUE" || isPastDue,
  };
}

export function toPaymentAttemptDto(
  attempt: PaymentAttemptRecord
): PaymentAttemptDto {
  return {
    id: attempt.id,
    invoiceId: attempt.invoiceId,
    subscriptionId: attempt.subscriptionId,
    farmId: attempt.farmId,
    attemptNumber: attempt.attemptNumber,
    provider: attempt.provider,
    providerReference: attempt.providerReference,
    amount: toMoney(attempt.amount),
    currency: attempt.currency,
    status: attempt.status,
    failureCode: attempt.failureCode,
    failureMessage: attempt.failureMessage,
    requestedByAdminId: attempt.requestedByAdminId,
    requestedByAdmin: toAdminRef(attempt.requestedByAdmin),
    createdAt: toIso(attempt.createdAt),
    updatedAt: toIso(attempt.updatedAt),
    completedAt: toIsoOrNull(attempt.completedAt),
  };
}

export function toBillingPaymentDto(
  payment: BillingPaymentRecord
): BillingPaymentDto {
  return {
    id: payment.id,
    invoiceId: payment.invoiceId,
    subscriptionId: payment.subscriptionId,
    farmId: payment.farmId,
    paymentAttemptId: payment.paymentAttemptId,
    provider: payment.provider,
    providerTransactionId: payment.providerTransactionId,
    providerReference: payment.providerReference,
    amount: toMoney(payment.amount),
    currency: payment.currency,
    evidenceType: payment.evidenceType,
    evidenceReference: payment.evidenceReference,
    paidAt: toIso(payment.paidAt),
    verifiedAt: toIso(payment.verifiedAt),
    verifiedByAdminId: payment.verifiedByAdminId,
    verifiedByAdmin: toAdminRef(payment.verifiedByAdmin),
    createdAt: toIso(payment.createdAt),
    ...(payment.invoice ? { invoice: payment.invoice } : {}),
  };
}

export function toRefundRequestDto(
  refund: RefundRequestRecord
): RefundRequestDto {
  return {
    id: refund.id,
    invoiceId: refund.invoiceId,
    billingPaymentId: refund.billingPaymentId,
    subscriptionId: refund.subscriptionId,
    farmId: refund.farmId,
    amount: toMoney(refund.amount),
    currency: refund.currency,
    reason: refund.reason,
    status: refund.status,
    requestedByAdminId: refund.requestedByAdminId,
    requestedByAdmin: toAdminRef(refund.requestedByAdmin),
    requestedAt: toIso(refund.requestedAt),
    reviewedByAdminId: refund.reviewedByAdminId,
    reviewedByAdmin: toAdminRef(refund.reviewedByAdmin),
    reviewedAt: toIsoOrNull(refund.reviewedAt),
    reviewNote: refund.reviewNote,
    executedByAdminId: refund.executedByAdminId,
    executedByAdmin: toAdminRef(refund.executedByAdmin),
    executedAt: toIsoOrNull(refund.executedAt),
    providerRefundReference: refund.providerRefundReference,
    createdAt: toIso(refund.createdAt),
    updatedAt: toIso(refund.updatedAt),
    ...(refund.invoice ? { invoice: refund.invoice } : {}),
    ...(refund.billingPayment
      ? {
          billingPayment: {
            id: refund.billingPayment.id,
            provider: refund.billingPayment.provider,
            providerTransactionId:
              refund.billingPayment.providerTransactionId,
            amount: toMoney(refund.billingPayment.amount),
            currency: refund.billingPayment.currency,
          },
        }
      : {}),
  };
}

export function toBillingProviderEventDto(
  event: ProviderEventRecord
): BillingProviderEventDto {
  return {
    id: event.id,
    provider: event.provider,
    providerTransactionId: event.providerTransactionId,
    eventType: event.eventType,
    providerReference: event.providerReference,
    invoiceNumber: event.invoiceNumber,
    amount: toMoney(event.amount),
    currency: event.currency,
    occurredAt: toIso(event.occurredAt),
    payloadHash: event.payloadHash,
    evidenceReference: event.evidenceReference,
    status: event.status,
    matchedPaymentId: event.matchedPaymentId,
    matchedRefundId: event.matchedRefundId,
    matchedAttemptId: event.matchedAttemptId,
    resolutionNote: event.resolutionNote,
    processedByAdminId: event.processedByAdminId,
    processedByAdmin: toAdminRef(event.processedByAdmin),
    processedAt: toIsoOrNull(event.processedAt),
    createdAt: toIso(event.createdAt),
    updatedAt: toIso(event.updatedAt),
  };
}

export function toInvoiceDetailDto(
  invoice: InvoiceDetailRecord
): InvoiceDetailDto {
  return {
    ...toInvoiceSummaryDto(invoice),
    billingPeriod: invoice.billingPeriod
      ? toBillingPeriodDto(invoice.billingPeriod)
      : null,
    farm: invoice.farm,
    subscription: {
      id: invoice.subscription.id,
      plan: invoice.subscription.plan,
      status: invoice.subscription.status,
      currency: invoice.subscription.currency,
      startAt: toIso(invoice.subscription.startAt),
      endAt: toIsoOrNull(invoice.subscription.endAt),
    },
    paymentAttempts: invoice.paymentAttempts.map(toPaymentAttemptDto),
    payments: invoice.payments.map(toBillingPaymentDto),
    refunds: invoice.refunds.map(toRefundRequestDto),
  };
}
