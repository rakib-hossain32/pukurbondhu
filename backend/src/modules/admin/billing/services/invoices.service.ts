import { randomUUID } from "node:crypto";
import {
  Prisma,
  type BillingInterval,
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
import type { InvoiceSummaryDto } from "../dto/billing-common.dto.js";
import type { InvoiceDetailDto } from "../dto/invoices.dto.js";
import {
  toInvoiceDetailDto,
  toInvoiceSummaryDto,
} from "../mappers/billing.mapper.js";
import {
  billingInvoicesRepository,
  type BillingInvoicesRepository,
} from "../repositories/invoices.repository.js";
import {
  billingPlansRepository,
  type BillingPlansRepository,
} from "../repositories/plans.repository.js";
import type {
  CreateInvoiceInput,
  ListInvoicesQuery,
  VoidInvoiceInput,
} from "../validations/invoices.validation.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const YEARLY_PERIOD_THRESHOLD_DAYS = 300;

type MutationContext = {
  requestId: string;
  ip?: string;
  idempotencyKey?: string;
};

export class BillingInvoicesService {
  constructor(
    private readonly repo: BillingInvoicesRepository = billingInvoicesRepository,
    private readonly plansRepo: BillingPlansRepository = billingPlansRepository
  ) {}

  async listInvoices(query: ListInvoicesQuery): Promise<{
    invoices: InvoiceSummaryDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    await this.repo.markOverdueInvoices({
      farmId: query.farmId,
      take: 200,
    });
    const { total, invoices } = await this.repo.searchInvoices(query);
    return {
      invoices: invoices.map(toInvoiceSummaryDto),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async getInvoiceDetail(invoiceId: string): Promise<InvoiceDetailDto> {
    await this.repo.markOverdueInvoices({ invoiceId, take: 1 });
    const invoice = await this.repo.findInvoiceDetailById(invoiceId);
    if (!invoice) {
      throw new NotFoundError("Invoice not found.");
    }
    return toInvoiceDetailDto(invoice);
  }

  async createInvoice(
    body: CreateInvoiceInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<InvoiceSummaryDto> {
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `billing_invoice_create:${body.farmId}`,
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const locked = await this.repo.lockSubscriptionByFarmIdTx(
            tx,
            body.farmId
          );
          if (!locked) {
            throw new NotFoundError("Farm subscription not found.");
          }

          const subscription = await this.repo.findSubscriptionByFarmIdTx(
            tx,
            body.farmId
          );
          if (!subscription) {
            throw new NotFoundError("Farm subscription not found.");
          }

          if (body.currency && body.currency !== subscription.currency) {
            throw new CurrencyMismatchError(
              `Invoice currency ${body.currency} does not match subscription currency ${subscription.currency}.`
            );
          }

          const periodStart = new Date(body.periodStart);
          const periodEnd = new Date(body.periodEnd);
          const dueAt = new Date(body.dueAt);
          const currency = subscription.currency;
          const amount = await this.resolveInvoiceAmountTx(tx, {
            plan: subscription.plan,
            currency,
            monthlyPrice: subscription.monthlyPriceBdt,
            periodStart,
            periodEnd,
            requestedAmount: body.amount,
          });

          const existingPeriod = await this.repo.findBillingPeriodByRangeTx(
            tx,
            {
              subscriptionId: subscription.id,
              periodStart,
              periodEnd,
            }
          );

          let billingPeriodId: string;
          if (existingPeriod) {
            if (existingPeriod.invoice) {
              throw new DomainConflictError(
                "BILLING_PERIOD_ALREADY_INVOICED",
                "This billing period already has an invoice.",
                {
                  billingPeriodId: existingPeriod.id,
                  invoiceId: existingPeriod.invoice.id,
                }
              );
            }
            if (existingPeriod.status === "VOID") {
              throw new DomainConflictError(
                "BILLING_PERIOD_VOID",
                "This billing period is void and cannot be invoiced.",
                { billingPeriodId: existingPeriod.id }
              );
            }
          }

          const overlappingPeriod = await this.repo.findOverlappingBillingPeriodTx(
            tx,
            {
              subscriptionId: subscription.id,
              periodStart,
              periodEnd,
              ...(existingPeriod ? { excludeId: existingPeriod.id } : {}),
            }
          );
          if (overlappingPeriod) {
            throw new DomainConflictError(
              "BILLING_PERIOD_OVERLAP",
              "The billing period overlaps an existing billing period for this subscription.",
              {
                billingPeriodId: overlappingPeriod.id,
                periodStart: overlappingPeriod.periodStart.toISOString(),
                periodEnd: overlappingPeriod.periodEnd.toISOString(),
              }
            );
          }

          if (existingPeriod) {
            const updatedPeriod = await this.repo.updateBillingPeriodTx(
              tx,
              existingPeriod.id,
              {
                currency,
                amountDue: new Prisma.Decimal(amount),
                status: "INVOICED",
              }
            );
            billingPeriodId = updatedPeriod.id;
          } else {
            const period = await this.repo.createBillingPeriodTx(tx, {
              subscriptionId: subscription.id,
              farmId: subscription.farmId,
              periodStart,
              periodEnd,
              currency,
              amountDue: new Prisma.Decimal(amount),
              status: "INVOICED",
            });
            billingPeriodId = period.id;
          }

          const now = new Date();
          const invoice = await this.repo.createInvoiceTx(tx, {
            invoiceNumber: this.generateInvoiceNumber(now),
            subscriptionId: subscription.id,
            farmId: subscription.farmId,
            billingPeriodId,
            status: "ISSUED",
            currency,
            totalAmount: new Prisma.Decimal(amount),
            issuedAt: now,
            dueAt,
            createdByAdminId: actor.id,
          });

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "INVOICE_CREATED",
              targetType: "invoice",
              targetId: invoice.id,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              after: {
                invoiceNumber: invoice.invoiceNumber,
                farmId: invoice.farmId,
                subscriptionId: invoice.subscriptionId,
                billingPeriodId: invoice.billingPeriodId,
                status: invoice.status,
                currency: invoice.currency,
                totalAmount: invoice.totalAmount.toString(),
                periodStart: periodStart.toISOString(),
                periodEnd: periodEnd.toISOString(),
                dueAt: dueAt.toISOString(),
              },
            },
            tx
          );

          return { statusCode: 201, body: toInvoiceSummaryDto(invoice) };
        },
      })
    );
    return result.body;
  }

  async voidInvoice(
    invoiceId: string,
    body: VoidInvoiceInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<InvoiceSummaryDto> {
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `billing_invoice_void:${invoiceId}`,
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const locked = await this.repo.lockInvoiceTx(tx, invoiceId);
          if (!locked) {
            throw new NotFoundError("Invoice not found.");
          }

          const invoice = await this.repo.findInvoiceByIdTx(tx, invoiceId);
          if (!invoice) {
            throw new NotFoundError("Invoice not found.");
          }
          if (invoice.status === "VOID") {
            throw new DomainConflictError(
              "INVOICE_ALREADY_VOID",
              "Invoice is already void."
            );
          }
          if (
            invoice.status === "PAID" ||
            parseDecimalToMinorUnits(invoice.amountPaid.toString(), 2) > 0n ||
            parseDecimalToMinorUnits(invoice.amountRefunded.toString(), 2) > 0n
          ) {
            throw new DomainConflictError(
              "INVOICE_HAS_PAYMENTS",
              "Invoices with recorded payments or refunds cannot be voided.",
              { invoiceId }
            );
          }

          const now = new Date();
          const updated = await this.repo.updateInvoiceTx(tx, invoiceId, {
            status: "VOID",
            voidedAt: now,
          });
          if (invoice.billingPeriodId) {
            await this.repo.updateBillingPeriodStatusTx(
              tx,
              invoice.billingPeriodId,
              "VOID"
            );
          }

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "INVOICE_VOIDED",
              targetType: "invoice",
              targetId: invoiceId,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              before: {
                status: invoice.status,
                amountPaid: invoice.amountPaid.toString(),
                amountRefunded: invoice.amountRefunded.toString(),
              },
              after: {
                status: updated.status,
                voidedAt: now.toISOString(),
              },
            },
            tx
          );

          return { statusCode: 200, body: toInvoiceSummaryDto(updated) };
        },
      })
    );
    return result.body;
  }

  private async resolveInvoiceAmountTx(
    tx: Prisma.TransactionClient,
    params: {
      plan: "FREE" | "TRIAL" | "STANDARD" | "PRO" | "TEAM";
      currency: string;
      monthlyPrice: { toString(): string };
      periodStart: Date;
      periodEnd: Date;
      requestedAmount?: string;
    }
  ): Promise<string> {
    if (params.requestedAmount !== undefined) {
      const minor = parseDecimalToMinorUnits(params.requestedAmount, 2);
      if (minor <= 0n) {
        throw new ValidationError("Invoice amount must be greater than zero.", {
          amount: "Amount must be greater than zero.",
        });
      }
      return formatMinorUnits(minor, 2);
    }

    const durationMs = params.periodEnd.getTime() - params.periodStart.getTime();
    const billingInterval: BillingInterval =
      durationMs > YEARLY_PERIOD_THRESHOLD_DAYS * DAY_MS ? "YEARLY" : "MONTHLY";

    const planPrice = await this.plansRepo.findApplicablePriceTx(tx, {
      planCode: params.plan,
      currency: params.currency,
      billingInterval,
      effectiveFrom: params.periodStart,
    });
    if (planPrice) {
      const minor = parseDecimalToMinorUnits(planPrice.amount.toString(), 2);
      if (minor > 0n) {
        return formatMinorUnits(minor, 2);
      }
    }

    if (billingInterval === "MONTHLY" && params.currency === "BDT") {
      const legacyMinor = parseDecimalToMinorUnits(
        params.monthlyPrice.toString(),
        2
      );
      if (legacyMinor > 0n) {
        return formatMinorUnits(legacyMinor, 2);
      }
    }

    throw new ValidationError(
      "Invoice amount is required when no applicable plan price exists.",
      {
        amount:
          "Provide an explicit amount or configure an applicable plan price.",
      }
    );
  }

  private generateInvoiceNumber(now: Date): string {
    const stamp = `${now.getUTCFullYear()}${String(
      now.getUTCMonth() + 1
    ).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}`;
    const suffix = randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
    return `INV-${stamp}-${suffix}`;
  }
}

export const billingInvoicesService = new BillingInvoicesService();
