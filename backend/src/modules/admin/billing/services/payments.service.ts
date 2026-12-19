import {
  Prisma,
  type InvoiceStatus,
  type PaymentAttemptStatus,
} from "../../../../../generated/prisma/client.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import {
  formatMinorUnits,
  parseDecimalToMinorUnits,
} from "../../../../common/domain/money.js";
import {
  CurrencyMismatchError,
  DomainConflictError,
  NotFoundError,
  ValidationError,
} from "../../../../common/errors/app-error.js";
import { runWithIdempotency } from "../../../../database/transactions/idempotency.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import type {
  BillingPaymentDto,
  PaymentAttemptDto,
  RecordPaymentResultDto,
} from "../dto/payments.dto.js";
import {
  toBillingPaymentDto,
  toInvoiceSummaryDto,
  toPaymentAttemptDto,
} from "../mappers/billing.mapper.js";
import {
  billingInvoicesRepository,
  type BillingInvoicesRepository,
} from "../repositories/invoices.repository.js";
import {
  billingPaymentsRepository,
  type BillingPaymentsRepository,
} from "../repositories/payments.repository.js";
import type {
  CreatePaymentAttemptInput,
  ListPaymentsQuery,
  RecordPaymentInput,
  UpdatePaymentAttemptInput,
} from "../validations/payments.validation.js";

const ALLOWED_ATTEMPT_TRANSITIONS: Record<
  PaymentAttemptStatus,
  readonly PaymentAttemptStatus[]
> = {
  INITIATED: ["PENDING", "SUCCEEDED", "FAILED", "CANCELED"],
  PENDING: ["SUCCEEDED", "FAILED", "CANCELED"],
  SUCCEEDED: [],
  FAILED: [],
  CANCELED: [],
};

const TERMINAL_ATTEMPT_STATUSES = new Set<PaymentAttemptStatus>([
  "SUCCEEDED",
  "FAILED",
  "CANCELED",
]);

type MutationContext = {
  requestId: string;
  ip?: string;
  idempotencyKey?: string;
};

export class BillingPaymentsService {
  constructor(
    private readonly repo: BillingPaymentsRepository = billingPaymentsRepository,
    private readonly invoicesRepo: BillingInvoicesRepository = billingInvoicesRepository
  ) {}

  async listPayments(query: ListPaymentsQuery): Promise<{
    payments: BillingPaymentDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const { total, payments } = await this.repo.searchPayments(query);
    return {
      payments: payments.map(toBillingPaymentDto),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async createPaymentAttempt(
    invoiceId: string,
    body: CreatePaymentAttemptInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<PaymentAttemptDto> {
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `billing_payment_attempt_create:${invoiceId}`,
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const locked = await this.invoicesRepo.lockInvoiceTx(tx, invoiceId);
          if (!locked) {
            throw new NotFoundError("Invoice not found.");
          }
          const invoice = await this.invoicesRepo.findInvoiceByIdTx(tx, invoiceId);
          if (!invoice) {
            throw new NotFoundError("Invoice not found.");
          }
          if (invoice.status === "VOID") {
            throw new DomainConflictError(
              "INVOICE_VOID",
              "Payment attempts cannot be created for a void invoice."
            );
          }
          if (invoice.status === "PAID") {
            throw new DomainConflictError(
              "INVOICE_FULLY_PAID",
              "Payment attempts cannot be created for a fully paid invoice."
            );
          }

          const totalMinor = parseDecimalToMinorUnits(
            invoice.totalAmount.toString(),
            2
          );
          const paidMinor = parseDecimalToMinorUnits(
            invoice.amountPaid.toString(),
            2
          );
          const outstandingMinor = totalMinor - paidMinor;
          if (outstandingMinor <= 0n) {
            throw new DomainConflictError(
              "INVOICE_FULLY_PAID",
              "Invoice has no outstanding balance."
            );
          }

          if (body.currency && body.currency !== invoice.currency) {
            throw new CurrencyMismatchError(
              `Payment attempt currency ${body.currency} does not match invoice currency ${invoice.currency}.`
            );
          }

          const amountMinor =
            body.amount !== undefined
              ? parseDecimalToMinorUnits(body.amount, 2)
              : outstandingMinor;
          if (amountMinor <= 0n) {
            throw new ValidationError("Payment attempt amount must be positive.", {
              amount: "Amount must be greater than zero.",
            });
          }
          if (amountMinor > outstandingMinor) {
            throw new ValidationError(
              "Payment attempt cannot exceed the outstanding invoice balance.",
              {
                amount: `Maximum amount is ${formatMinorUnits(
                  outstandingMinor,
                  2
                )} ${invoice.currency}.`,
              }
            );
          }

          const attemptNumber = await this.repo.getNextAttemptNumberTx(
            tx,
            invoiceId
          );
          const amount = formatMinorUnits(amountMinor, 2);
          const attempt = await this.repo.createAttemptTx(tx, {
            invoiceId,
            subscriptionId: invoice.subscriptionId,
            farmId: invoice.farmId,
            attemptNumber,
            provider: body.provider,
            ...(body.providerReference !== undefined
              ? { providerReference: body.providerReference }
              : {}),
            amount: new Prisma.Decimal(amount),
            currency: invoice.currency,
            status: "INITIATED",
            requestedByAdminId: actor.id,
          });

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "PAYMENT_ATTEMPT_CREATED",
              targetType: "payment_attempt",
              targetId: attempt.id,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              after: {
                invoiceId,
                attemptNumber,
                provider: attempt.provider,
                providerReference: attempt.providerReference,
                amount,
                currency: attempt.currency,
                status: attempt.status,
              },
            },
            tx
          );

          return { statusCode: 201, body: toPaymentAttemptDto(attempt) };
        },
      })
    );
    return result.body;
  }

  async updatePaymentAttempt(
    attemptId: string,
    body: UpdatePaymentAttemptInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<PaymentAttemptDto> {
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `billing_payment_attempt_update:${attemptId}`,
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const locked = await this.repo.lockAttemptTx(tx, attemptId);
          if (!locked) {
            throw new NotFoundError("Payment attempt not found.");
          }
          const attempt = await this.repo.findAttemptByIdTx(tx, attemptId);
          if (!attempt) {
            throw new NotFoundError("Payment attempt not found.");
          }
          if (TERMINAL_ATTEMPT_STATUSES.has(attempt.status)) {
            throw new DomainConflictError(
              "PAYMENT_ATTEMPT_TERMINAL",
              "Terminal payment attempts cannot be modified."
            );
          }

          if (body.status && body.status !== attempt.status) {
            const allowed = ALLOWED_ATTEMPT_TRANSITIONS[attempt.status];
            if (!allowed.includes(body.status)) {
              throw new DomainConflictError(
                "INVALID_PAYMENT_ATTEMPT_TRANSITION",
                `Invalid payment attempt status transition: ${attempt.status} -> ${body.status}.`,
                { from: attempt.status, to: body.status }
              );
            }
          }

          const now = new Date();
          const nextStatus = body.status ?? attempt.status;
          const completedAt =
            body.status === undefined
              ? undefined
              : nextStatus === "PENDING"
                ? null
                : now;

          const updated = await this.repo.updateAttemptTx(tx, attemptId, {
            ...(body.status !== undefined ? { status: body.status } : {}),
            ...(body.providerReference !== undefined
              ? { providerReference: body.providerReference }
              : {}),
            ...(body.status !== undefined && nextStatus !== "FAILED"
              ? { failureCode: null, failureMessage: null }
              : {}),
            ...(body.status === "FAILED"
              ? {
                  failureCode: body.failureCode ?? null,
                  failureMessage: body.failureMessage ?? null,
                }
              : {}),
            ...(completedAt !== undefined ? { completedAt } : {}),
          });

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "PAYMENT_ATTEMPT_UPDATED",
              targetType: "payment_attempt",
              targetId: attemptId,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              before: {
                status: attempt.status,
                providerReference: attempt.providerReference,
                failureCode: attempt.failureCode,
                failureMessage: attempt.failureMessage,
              },
              after: {
                status: updated.status,
                providerReference: updated.providerReference,
                failureCode: updated.failureCode,
                failureMessage: updated.failureMessage,
                completedAt: updated.completedAt?.toISOString() ?? null,
              },
            },
            tx
          );

          return { statusCode: 200, body: toPaymentAttemptDto(updated) };
        },
      })
    );
    return result.body;
  }

  async recordPayment(
    invoiceId: string,
    body: RecordPaymentInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<RecordPaymentResultDto> {
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `billing_payment_record:${invoiceId}`,
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const locked = await this.invoicesRepo.lockInvoiceTx(tx, invoiceId);
          if (!locked) {
            throw new NotFoundError("Invoice not found.");
          }
          const invoice = await this.invoicesRepo.findInvoiceByIdTx(tx, invoiceId);
          if (!invoice) {
            throw new NotFoundError("Invoice not found.");
          }
          if (invoice.status === "VOID") {
            throw new DomainConflictError(
              "INVOICE_VOID",
              "Payments cannot be recorded against a void invoice."
            );
          }
          if (invoice.status === "PAID") {
            throw new DomainConflictError(
              "INVOICE_FULLY_PAID",
              "Invoice is already fully paid."
            );
          }
          if (body.currency !== invoice.currency) {
            throw new CurrencyMismatchError(
              `Payment currency ${body.currency} does not match invoice currency ${invoice.currency}.`
            );
          }

          const amountMinor = parseDecimalToMinorUnits(body.amount, 2);
          if (amountMinor <= 0n) {
            throw new ValidationError("Payment amount must be positive.", {
              amount: "Amount must be greater than zero.",
            });
          }

          const totalMinor = parseDecimalToMinorUnits(
            invoice.totalAmount.toString(),
            2
          );
          const paidMinor = parseDecimalToMinorUnits(
            invoice.amountPaid.toString(),
            2
          );
          const outstandingMinor = totalMinor - paidMinor;
          if (amountMinor > outstandingMinor) {
            throw new ValidationError(
              "Payment exceeds the outstanding invoice balance.",
              {
                amount: `Maximum amount is ${formatMinorUnits(
                  outstandingMinor,
                  2
                )} ${invoice.currency}.`,
              }
            );
          }

          const now = new Date();
          if (body.paymentAttemptId) {
            const attemptLocked = await this.repo.lockAttemptTx(
              tx,
              body.paymentAttemptId
            );
            if (!attemptLocked) {
              throw new NotFoundError(
                "Payment attempt not found for this invoice."
              );
            }
            const attempt = await this.repo.findAttemptByIdTx(
              tx,
              body.paymentAttemptId
            );
            if (!attempt || attempt.invoiceId !== invoiceId) {
              throw new NotFoundError(
                "Payment attempt not found for this invoice."
              );
            }
            if (attempt.currency !== body.currency) {
              throw new CurrencyMismatchError(
                `Payment attempt currency ${attempt.currency} does not match payment currency ${body.currency}.`
              );
            }
            if (attempt.provider !== body.provider) {
              throw new DomainConflictError(
                "PAYMENT_ATTEMPT_PROVIDER_MISMATCH",
                "Payment provider does not match the referenced payment attempt.",
                {
                  attemptId: attempt.id,
                  attemptProvider: attempt.provider,
                  paymentProvider: body.provider,
                }
              );
            }
            if (
              parseDecimalToMinorUnits(attempt.amount.toString(), 2) !==
              amountMinor
            ) {
              throw new ValidationError(
                "Payment amount must equal the referenced payment attempt amount.",
                { amount: "Must equal the payment attempt amount." }
              );
            }
            if (attempt.status === "FAILED" || attempt.status === "CANCELED") {
              throw new DomainConflictError(
                "PAYMENT_ATTEMPT_TERMINAL",
                "A failed or canceled payment attempt cannot be recorded as paid."
              );
            }
            const existingForAttempt = await this.repo.findPaymentByAttemptIdTx(
              tx,
              attempt.id
            );
            if (existingForAttempt) {
              throw new DomainConflictError(
                "PAYMENT_ATTEMPT_ALREADY_PAID",
                "This payment attempt already has a recorded payment.",
                { paymentId: existingForAttempt.id }
              );
            }
            if (attempt.status !== "SUCCEEDED") {
              await this.repo.updateAttemptTx(tx, attempt.id, {
                status: "SUCCEEDED",
                failureCode: null,
                failureMessage: null,
                completedAt: now,
              });
            }
          }

          const duplicate = await this.repo.findPaymentByProviderTransactionTx(
            tx,
            body.provider,
            body.providerTransactionId
          );
          if (duplicate) {
            throw new DomainConflictError(
              "DUPLICATE_PROVIDER_TRANSACTION",
              "A billing payment with this provider transaction already exists.",
              {
                provider: body.provider,
                providerTransactionId: body.providerTransactionId,
                paymentId: duplicate.id,
              }
            );
          }

          const amount = formatMinorUnits(amountMinor, 2);
          const payment = await this.repo.createPaymentTx(tx, {
            invoiceId,
            subscriptionId: invoice.subscriptionId,
            farmId: invoice.farmId,
            ...(body.paymentAttemptId
              ? { paymentAttemptId: body.paymentAttemptId }
              : {}),
            provider: body.provider,
            providerTransactionId: body.providerTransactionId,
            ...(body.providerReference !== undefined
              ? { providerReference: body.providerReference }
              : {}),
            amount: new Prisma.Decimal(amount),
            currency: invoice.currency,
            evidenceType: body.evidenceType,
            evidenceReference: body.evidenceReference,
            paidAt: new Date(body.paidAt),
            verifiedAt: now,
            verifiedByAdminId: actor.id,
          });

          const newPaidMinor = paidMinor + amountMinor;
          const isPastDue = invoice.dueAt.getTime() < now.getTime();
          const nextStatus: InvoiceStatus =
            newPaidMinor >= totalMinor
              ? "PAID"
              : isPastDue
                ? "OVERDUE"
                : "PARTIALLY_PAID";
          const updatedInvoice = await this.invoicesRepo.updateInvoiceTx(
            tx,
            invoiceId,
            {
              amountPaid: new Prisma.Decimal(formatMinorUnits(newPaidMinor, 2)),
              status: nextStatus,
              ...(nextStatus === "PAID" ? { paidAt: now } : {}),
            }
          );
          if (invoice.billingPeriodId) {
            await this.invoicesRepo.updateBillingPeriodStatusTx(
              tx,
              invoice.billingPeriodId,
              nextStatus === "PAID"
                ? "PAID"
                : nextStatus === "OVERDUE"
                  ? "OVERDUE"
                  : "PARTIALLY_PAID"
            );
          }

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "PAYMENT_RECORDED",
              targetType: "invoice",
              targetId: invoiceId,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              before: {
                status: invoice.status,
                amountPaid: invoice.amountPaid.toString(),
                outstandingAmount: formatMinorUnits(outstandingMinor, 2),
              },
              after: {
                status: nextStatus,
                amountPaid: formatMinorUnits(newPaidMinor, 2),
                outstandingAmount: formatMinorUnits(
                  totalMinor - newPaidMinor,
                  2
                ),
                paymentId: payment.id,
                provider: payment.provider,
                providerTransactionId: payment.providerTransactionId,
                amount: payment.amount.toString(),
                currency: payment.currency,
                evidenceType: payment.evidenceType,
                evidenceReference: payment.evidenceReference,
              },
            },
            tx
          );

          return {
            statusCode: 201,
            body: {
              payment: toBillingPaymentDto(payment),
              invoice: toInvoiceSummaryDto(updatedInvoice),
            },
          };
        },
      })
    );
    return result.body;
  }
}

export const billingPaymentsService = new BillingPaymentsService();
