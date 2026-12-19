import { Prisma } from "../../../../../generated/prisma/client.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import {
  parseDecimalToMinorUnits,
} from "../../../../common/domain/money.js";
import {
  DomainConflictError,
  NotFoundError,
} from "../../../../common/errors/app-error.js";
import { sha256Hex } from "../../../../common/security/crypto.js";
import { runWithIdempotency } from "../../../../database/transactions/idempotency.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import type { BillingProviderEventDto } from "../dto/reconciliation.dto.js";
import { toBillingProviderEventDto } from "../mappers/billing.mapper.js";
import {
  billingReconciliationRepository,
  type BillingReconciliationRepository,
} from "../repositories/reconciliation.repository.js";
import type {
  ImportProviderEventInput,
  ListProviderEventsQuery,
  ResolveProviderEventInput,
} from "../validations/reconciliation.validation.js";

const TERMINAL_EVENT_STATUSES = new Set(["MATCHED", "IGNORED"]);

type MutationContext = {
  requestId: string;
  ip?: string;
  idempotencyKey?: string;
};

type EventMatchInput = {
  id: string;
  provider: string;
  providerTransactionId: string;
  providerReference: string | null;
  invoiceNumber: string | null;
  amount: { toString(): string };
  currency: string;
};

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    const serialized = JSON.stringify(value);
    return serialized === undefined ? "null" : serialized;
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(
    ([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)
  );
  return `{${entries
    .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
    .join(",")}}`;
}

export class BillingReconciliationService {
  constructor(
    private readonly repo: BillingReconciliationRepository = billingReconciliationRepository
  ) {}

  async listEvents(query: ListProviderEventsQuery): Promise<{
    events: BillingProviderEventDto[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const { total, events } = await this.repo.searchEvents(query);
    return {
      events: events.map(toBillingProviderEventDto),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async getEventDetail(eventId: string): Promise<BillingProviderEventDto> {
    const event = await this.repo.findEventById(eventId);
    if (!event) {
      throw new NotFoundError("Provider event not found.");
    }
    return toBillingProviderEventDto(event);
  }

  async importEvent(
    body: ImportProviderEventInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<{ event: BillingProviderEventDto; replayed: boolean }> {
    const payloadHash = sha256Hex(canonicalJson(body.payload));
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `billing_provider_event_import:${body.provider}:${body.providerTransactionId}:${body.eventType}`,
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const existing = await this.repo.findEventByUniqueTx(tx, {
            provider: body.provider,
            providerTransactionId: body.providerTransactionId,
            eventType: body.eventType,
          });
          if (existing) {
            if (existing.payloadHash !== payloadHash) {
              throw new DomainConflictError(
                "PROVIDER_EVENT_CONFLICT",
                "A provider event with the same identity was imported with different payload content.",
                { eventId: existing.id }
              );
            }
            return {
              statusCode: 200,
              body: {
                event: toBillingProviderEventDto(existing),
                replayed: true,
              },
            };
          }

          const event = await this.repo.createEventTx(tx, {
            provider: body.provider,
            providerTransactionId: body.providerTransactionId,
            eventType: body.eventType,
            ...(body.providerReference !== undefined
              ? { providerReference: body.providerReference }
              : {}),
            ...(body.invoiceNumber !== undefined
              ? { invoiceNumber: body.invoiceNumber }
              : {}),
            amount: new Prisma.Decimal(body.amount),
            currency: body.currency,
            occurredAt: new Date(body.occurredAt),
            payloadHash,
            evidenceReference: body.evidenceReference,
            status: "UNPROCESSED",
          });

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: "PROVIDER_EVENT_IMPORTED",
              targetType: "provider_event",
              targetId: event.id,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              after: {
                provider: event.provider,
                providerTransactionId: event.providerTransactionId,
                eventType: event.eventType,
                amount: event.amount.toString(),
                currency: event.currency,
                payloadHash,
                evidenceReference: event.evidenceReference,
                status: event.status,
              },
            },
            tx
          );

          return {
            statusCode: 201,
            body: { event: toBillingProviderEventDto(event), replayed: false },
          };
        },
      })
    );
    return result.body;
  }

  async resolveEvent(
    eventId: string,
    body: ResolveProviderEventInput,
    actor: AuthenticatedAdminUser,
    context: MutationContext
  ): Promise<BillingProviderEventDto> {
    const result = await this.repo.withTransaction((tx) =>
      runWithIdempotency(tx, {
        scopeKey: `billing_provider_event_resolve:${eventId}`,
        idempotencyKey: context.idempotencyKey,
        payload: body,
        execute: async () => {
          const locked = await this.repo.lockEventTx(tx, eventId);
          if (!locked) {
            throw new NotFoundError("Provider event not found.");
          }
          const event = await this.repo.findEventByIdTx(tx, eventId);
          if (!event) {
            throw new NotFoundError("Provider event not found.");
          }
          if (TERMINAL_EVENT_STATUSES.has(event.status)) {
            throw new DomainConflictError(
              "PROVIDER_EVENT_TERMINAL",
              "Matched or ignored provider events cannot be re-resolved."
            );
          }

          const now = new Date();
          let updated;
          let auditAction: string;

          if (body.decision === "MATCH") {
            if (body.matchedPaymentId) {
              await this.assertPaymentMatchTx(
                tx,
                event,
                body.matchedPaymentId
              );
            } else if (body.matchedRefundId) {
              await this.assertRefundMatchTx(tx, event, body.matchedRefundId);
            } else if (body.matchedAttemptId) {
              await this.assertAttemptMatchTx(tx, event, body.matchedAttemptId);
            }

            updated = await this.repo.updateEventTx(tx, eventId, {
              status: "MATCHED",
              matchedPaymentId: body.matchedPaymentId ?? null,
              matchedRefundId: body.matchedRefundId ?? null,
              matchedAttemptId: body.matchedAttemptId ?? null,
              resolutionNote: body.resolutionNote,
              processedByAdminId: actor.id,
              processedAt: now,
            });
            auditAction = "PROVIDER_EVENT_MATCHED";
          } else if (body.decision === "MISMATCH") {
            updated = await this.repo.updateEventTx(tx, eventId, {
              status: "MISMATCH",
              matchedPaymentId: null,
              matchedRefundId: null,
              matchedAttemptId: null,
              resolutionNote: body.resolutionNote,
              processedByAdminId: actor.id,
              processedAt: now,
            });
            auditAction = "PROVIDER_EVENT_MISMATCHED";
          } else {
            updated = await this.repo.updateEventTx(tx, eventId, {
              status: "IGNORED",
              matchedPaymentId: null,
              matchedRefundId: null,
              matchedAttemptId: null,
              resolutionNote: body.resolutionNote,
              processedByAdminId: actor.id,
              processedAt: now,
            });
            auditAction = "PROVIDER_EVENT_IGNORED";
          }

          await writeAdminAuditLog(
            {
              adminId: actor.id,
              action: auditAction,
              targetType: "provider_event",
              targetId: eventId,
              reason: body.reason,
              requestId: context.requestId,
              ip: context.ip,
              before: { status: event.status },
              after: {
                status: updated.status,
                matchedPaymentId: updated.matchedPaymentId,
                matchedRefundId: updated.matchedRefundId,
                matchedAttemptId: updated.matchedAttemptId,
                resolutionNote: updated.resolutionNote,
              },
            },
            tx
          );

          return { statusCode: 200, body: toBillingProviderEventDto(updated) };
        },
      })
    );
    return result.body;
  }

  private async assertPaymentMatchTx(
    tx: Prisma.TransactionClient,
    event: EventMatchInput,
    paymentId: string
  ): Promise<void> {
    const payment = await this.repo.findPaymentForReconciliationTx(
      tx,
      paymentId
    );
    if (!payment) {
      throw new NotFoundError("Matched billing payment not found.");
    }
    const amountMatches =
      parseDecimalToMinorUnits(event.amount.toString(), 2) ===
      parseDecimalToMinorUnits(payment.amount.toString(), 2);
    const invoiceMatches =
      event.invoiceNumber === null ||
      event.invoiceNumber === payment.invoice.invoiceNumber;

    if (
      payment.provider !== event.provider ||
      payment.providerTransactionId !== event.providerTransactionId ||
      payment.currency !== event.currency ||
      !amountMatches ||
      !invoiceMatches
    ) {
      throw new DomainConflictError(
        "PROVIDER_EVENT_MISMATCH",
        "Provider event does not match the selected billing payment.",
        {
          provider: event.provider,
          providerTransactionId: event.providerTransactionId,
          paymentId,
        }
      );
    }
  }

  private async assertRefundMatchTx(
    tx: Prisma.TransactionClient,
    event: EventMatchInput,
    refundId: string
  ): Promise<void> {
    const refund = await this.repo.findRefundForReconciliationTx(tx, refundId);
    if (!refund) {
      throw new NotFoundError("Matched refund request not found.");
    }
    const amountMatches =
      parseDecimalToMinorUnits(event.amount.toString(), 2) ===
      parseDecimalToMinorUnits(refund.amount.toString(), 2);
    const reference = refund.providerRefundReference;
    const referenceMatches =
      reference !== null &&
      (reference === event.providerTransactionId ||
        (event.providerReference !== null &&
          reference === event.providerReference));

    if (
      refund.status !== "EXECUTED" ||
      refund.billingPayment.provider !== event.provider ||
      refund.currency !== event.currency ||
      !amountMatches ||
      !referenceMatches
    ) {
      throw new DomainConflictError(
        "PROVIDER_EVENT_MISMATCH",
        "Provider event does not match the selected refund request.",
        { refundId }
      );
    }
  }

  private async assertAttemptMatchTx(
    tx: Prisma.TransactionClient,
    event: EventMatchInput,
    attemptId: string
  ): Promise<void> {
    const attempt = await this.repo.findAttemptForReconciliationTx(
      tx,
      attemptId
    );
    if (!attempt) {
      throw new NotFoundError("Matched payment attempt not found.");
    }
    const amountMatches =
      parseDecimalToMinorUnits(event.amount.toString(), 2) ===
      parseDecimalToMinorUnits(attempt.amount.toString(), 2);
    const referenceConflict =
      event.providerReference !== null &&
      attempt.providerReference !== null &&
      event.providerReference !== attempt.providerReference;

    if (
      attempt.provider !== event.provider ||
      attempt.currency !== event.currency ||
      !amountMatches ||
      referenceConflict ||
      attempt.status === "FAILED" ||
      attempt.status === "CANCELED"
    ) {
      throw new DomainConflictError(
        "PROVIDER_EVENT_MISMATCH",
        "Provider event does not match the selected payment attempt.",
        { attemptId }
      );
    }
  }
}

export const billingReconciliationService =
  new BillingReconciliationService();
