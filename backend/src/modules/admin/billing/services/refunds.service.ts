import {
  Prisma,
  type RefundStatus,
} from "../../../../../generated/prisma/client.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import {
  formatMinorUnits,
  parseDecimalToMinorUnits,
} from "../../../../common/domain/money.js";
import {
  CurrencyMismatchError,
  DomainConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../../../common/errors/app-error.js";
import { runWithIdempotency } from "../../../../database/transactions/idempotency.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import type { RefundRequestDto } from "../dto/refunds.dto.js";
import { toRefundRequestDto } from "../mappers/billing.mapper.js";
import {
  billingInvoicesRepository,
  type BillingInvoicesRepository,
} from "../repositories/invoices.repository.js";
import {
  billingRefundsRepository,
  type BillingRefundsRepository,
} from "../repositories/refunds.repository.js";
import type {
  CreateRefundInput,
  ExecuteRefundInput,
  ListRefundsQuery,
  ReviewRefundInput,
} from "../validations/refunds.validation.js";

type MutationContext = {
  requestId: string;
  ip?: string;
  idempotencyKey?: string;
};

export class BillingRefundsService {
  constructor(
    private readonly repo: BillingRefundsRepository = billingRefundsRepository,
    private readonly invoicesRepo: BillingInvoicesRepository = billingInvoicesRepository
  ) {}

  async listRefunds(query: ListRefundsQuery): Promise<{
    refunds: RefundRequestDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const { total, refunds } = await this.repo.searchRefunds(query);
    return {
      refunds: refunds.map(toRefundRequestDto),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async getRefundDetail(refundId: string): Promise<RefundRequestDto> {
    const refund = await this.repo.findRefundById(refundId);
    if (!refund) {
      throw new NotFoundError("Refund request not found.");
    }
    return toRefundRequestDto(refund);
  }

  async createRefund(
    invoiceId: string,
    body: CreateRefundInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<RefundRequestDto> {
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `billing_refund_request:${invoiceId}`,
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const locked = await this.repo.lockBillingPaymentTx(
            tx,
            body.billingPaymentId
          );
          if (!locked) {
            throw new NotFoundError("Billing payment not found.");
          }
          const payment = await this.repo.findBillingPaymentByIdTx(
            tx,
            body.billingPaymentId
          );
          if (!payment || payment.invoiceId !== invoiceId) {
            throw new NotFoundError(
              "Billing payment not found for this invoice."
            );
          }
          if (body.currency && body.currency !== payment.currency) {
            throw new CurrencyMismatchError(
              `Refund currency ${body.currency} does not match payment currency ${payment.currency}.`
            );
          }

          const paymentMinor = parseDecimalToMinorUnits(
            payment.amount.toString(),
            2
          );
          const activeRefundMinor = parseDecimalToMinorUnits(
            await this.repo.sumActiveRefundsForPaymentTx(tx, payment.id),
            2
          );
          const refundableMinor = paymentMinor - activeRefundMinor;
          const amountMinor = parseDecimalToMinorUnits(body.amount, 2);
          if (amountMinor > refundableMinor) {
            throw new ValidationError(
              "Refund amount exceeds the refundable balance for this payment.",
              {
                amount: `Maximum refundable amount is ${formatMinorUnits(
                  refundableMinor,
                  2
                )} ${payment.currency}.`,
              }
            );
          }

          const amount = formatMinorUnits(amountMinor, 2);
          const refund = await this.repo.createRefundTx(tx, {
            invoiceId,
            billingPaymentId: payment.id,
            subscriptionId: payment.subscriptionId,
            farmId: payment.farmId,
            amount: new Prisma.Decimal(amount),
            currency: payment.currency,
            reason: body.reason,
            status: "PENDING",
            requestedByAdminId: actor.id,
          });

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "REFUND_REQUESTED",
              targetType: "refund_request",
              targetId: refund.id,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              after: {
                invoiceId,
                billingPaymentId: payment.id,
                amount,
                currency: payment.currency,
                status: refund.status,
                requestedByAdminId: actor.id,
              },
            },
            tx
          );

          return { statusCode: 201, body: toRefundRequestDto(refund) };
        },
      })
    );
    return result.body;
  }

  async approveRefund(
    refundId: string,
    body: ReviewRefundInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<RefundRequestDto> {
    return this.reviewRefund(refundId, "APPROVED", body, actor, context);
  }

  async rejectRefund(
    refundId: string,
    body: ReviewRefundInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<RefundRequestDto> {
    return this.reviewRefund(refundId, "REJECTED", body, actor, context);
  }

  async executeRefund(
    refundId: string,
    body: ExecuteRefundInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<RefundRequestDto> {
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `billing_refund_execute:${refundId}`,
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const locked = await this.repo.lockRefundTx(tx, refundId);
          if (!locked) {
            throw new NotFoundError("Refund request not found.");
          }
          const refund = await this.repo.findRefundByIdTx(tx, refundId);
          if (!refund) {
            throw new NotFoundError("Refund request not found.");
          }
          if (refund.status !== "APPROVED") {
            throw new DomainConflictError(
              "REFUND_NOT_APPROVED",
              "Only approved refund requests can be executed."
            );
          }
          if (refund.requestedByAdminId === actor.id) {
            throw new ForbiddenError(
              "The administrator who requested a refund cannot execute it.",
              "REFUND_SELF_EXECUTION"
            );
          }

          const invoiceLocked = await this.invoicesRepo.lockInvoiceTx(
            tx,
            refund.invoiceId
          );
          if (!invoiceLocked) {
            throw new NotFoundError("Invoice not found.");
          }
          const invoice = await this.invoicesRepo.findInvoiceByIdTx(
            tx,
            refund.invoiceId
          );
          if (!invoice) {
            throw new NotFoundError("Invoice not found.");
          }

          const refundMinor = parseDecimalToMinorUnits(
            refund.amount.toString(),
            2
          );
          const refundedMinor = parseDecimalToMinorUnits(
            invoice.amountRefunded.toString(),
            2
          );
          const paidMinor = parseDecimalToMinorUnits(
            invoice.amountPaid.toString(),
            2
          );
          if (refundedMinor + refundMinor > paidMinor) {
            throw new DomainConflictError(
              "REFUND_EXCEEDS_PAID_AMOUNT",
              "Refund would exceed the invoice paid amount."
            );
          }

          const duplicateReference =
            await this.repo.findExecutedRefundByProviderReferenceTx(
              tx,
              body.providerRefundReference
            );
          if (duplicateReference && duplicateReference.id !== refund.id) {
            throw new DomainConflictError(
              "DUPLICATE_PROVIDER_REFUND_REFERENCE",
              "This provider refund reference has already been recorded.",
              { refundId: duplicateReference.id }
            );
          }

          const now = new Date();
          const updated = await this.repo.updateRefundTx(tx, refundId, {
            status: "EXECUTED",
            executedByAdminId: actor.id,
            executedAt: now,
            providerRefundReference: body.providerRefundReference,
          });
          const updatedInvoice = await this.invoicesRepo.updateInvoiceTx(
            tx,
            refund.invoiceId,
            {
              amountRefunded: new Prisma.Decimal(
                formatMinorUnits(refundedMinor + refundMinor, 2)
              ),
            }
          );

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "REFUND_EXECUTED",
              targetType: "refund_request",
              targetId: refundId,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              before: {
                status: refund.status,
                invoiceAmountRefunded: invoice.amountRefunded.toString(),
              },
              after: {
                status: updated.status,
                providerRefundReference: updated.providerRefundReference,
                executedByAdminId: actor.id,
                invoiceAmountRefunded: updatedInvoice.amountRefunded.toString(),
              },
            },
            tx
          );

          return { statusCode: 200, body: toRefundRequestDto(updated) };
        },
      })
    );
    return result.body;
  }

  private async reviewRefund(
    refundId: string,
    decision: Extract<RefundStatus, "APPROVED" | "REJECTED">,
    body: ReviewRefundInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<RefundRequestDto> {
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `billing_refund_${decision.toLowerCase()}:${refundId}`,
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const locked = await this.repo.lockRefundTx(tx, refundId);
          if (!locked) {
            throw new NotFoundError("Refund request not found.");
          }
          const refund = await this.repo.findRefundByIdTx(tx, refundId);
          if (!refund) {
            throw new NotFoundError("Refund request not found.");
          }
          if (refund.status !== "PENDING") {
            throw new DomainConflictError(
              "REFUND_NOT_PENDING",
              "Only pending refund requests can be reviewed."
            );
          }
          if (refund.requestedByAdminId === actor.id) {
            throw new ForbiddenError(
              "The administrator who requested a refund cannot review it.",
              "REFUND_SELF_REVIEW"
            );
          }

          const now = new Date();
          const updated = await this.repo.updateRefundTx(tx, refundId, {
            status: decision,
            reviewedByAdminId: actor.id,
            reviewedAt: now,
            reviewNote: body.reviewNote ?? null,
          });

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action:
                decision === "APPROVED"
                  ? "REFUND_APPROVED"
                  : "REFUND_REJECTED",
              targetType: "refund_request",
              targetId: refundId,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              before: { status: refund.status },
              after: {
                status: updated.status,
                reviewedByAdminId: actor.id,
                reviewNote: updated.reviewNote,
              },
            },
            tx
          );

          return { statusCode: 200, body: toRefundRequestDto(updated) };
        },
      })
    );
    return result.body;
  }
}

export const billingRefundsService = new BillingRefundsService();
