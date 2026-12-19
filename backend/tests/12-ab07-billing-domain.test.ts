import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AdminRoleCode } from "../generated/prisma/client.js";
import {
  createBackendTestHarness,
  type TestHarness,
} from "./helpers/test-harness.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const PASSWORD = "Ab07BillingPass123!";

type AdminActor = Awaited<
  ReturnType<TestHarness["createAndAuthenticateAdmin"]>
>;

type FarmFixture = {
  userId: string;
  accessToken: string;
  farmId: string;
  phone: string;
};

let phoneSequence = 0;
let periodSequence = 0;

function bearer(actor: AdminActor): { Authorization: string } {
  return { Authorization: `Bearer ${actor.accessToken}` };
}

async function createActor(
  h: TestHarness,
  roleCode: AdminRoleCode,
  label: string
): Promise<AdminActor> {
  return h.createAndAuthenticateAdmin({
    email: `ab07-${label}-${randomUUID().slice(0, 8)}-${roleCode.toLowerCase()}@pukurbondhu.test`,
    displayName: `AB-07 ${label} ${roleCode}`,
    password: PASSWORD,
    roleCode,
  });
}

async function createFarm(h: TestHarness, label: string): Promise<FarmFixture> {
  phoneSequence += 1;
  const phone = `+88018${String(phoneSequence).padStart(8, "0")}`;
  const mobile = await h.loginMobileUser({
    phone,
    displayNameBn: `AB07 Farmer ${label}`,
    displayNameEn: `AB07 Farmer ${label}`,
  });
  const res = await request(h.app)
    .post("/api/v1/farms")
    .set("Authorization", `Bearer ${mobile.accessToken}`)
    .send({
      nameBn: `AB07 Farm ${label}`,
      nameEn: `AB07 Farm ${label}`,
      districtBn: "Dhaka",
      upazilaBn: "Savar",
    });
  if (res.status !== 201) {
    throw new Error(`Failed to create AB-07 farm: ${res.status} ${res.text}`);
  }
  return {
    userId: mobile.user.id,
    accessToken: mobile.accessToken,
    farmId: res.body.farm.id as string,
    phone,
  };
}

function nextPeriod(): {
  periodStart: string;
  periodEnd: string;
  dueAt: string;
} {
  const index = periodSequence;
  periodSequence += 1;
  const start = new Date(Date.UTC(2025, 0, 1) + index * 40 * DAY_MS);
  const end = new Date(start.getTime() + 30 * DAY_MS);
  const dueAt = new Date(Date.now() + 7 * DAY_MS);
  return {
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
    dueAt: dueAt.toISOString(),
  };
}

async function createInvoice(
  h: TestHarness,
  actor: AdminActor,
  farmId: string,
  overrides: Record<string, unknown> = {}
) {
  const body = {
    farmId,
    ...nextPeriod(),
    amount: "100.00",
    reason: "AB-07 invoice test",
    ...overrides,
  };
  const res = await request(h.app)
    .post("/api/v1/admin/billing/invoices")
    .set(bearer(actor))
    .send(body);
  return { res, body };
}

async function recordPayment(
  h: TestHarness,
  actor: AdminActor,
  invoiceId: string,
  overrides: Record<string, unknown> = {}
) {
  const body = {
    provider: "MANUAL",
    providerTransactionId: `AB07-TX-${randomUUID()}`,
    amount: "100.00",
    currency: "BDT",
    evidenceType: "MANUAL_VERIFICATION",
    evidenceReference: `EVID-${randomUUID()}`,
    paidAt: new Date().toISOString(),
    reason: "AB-07 payment test",
    ...overrides,
  };
  return request(h.app)
    .post(`/api/v1/admin/billing/invoices/${invoiceId}/payments`)
    .set(bearer(actor))
    .send(body);
}

async function setStepUpFresh(
  h: TestHarness,
  actor: AdminActor,
  fresh = true
): Promise<void> {
  await h.prisma.adminSession.update({
    where: { id: actor.sessionId },
    data: {
      stepUpVerifiedAt: fresh
        ? new Date()
        : new Date(Date.now() - 11 * 60 * 1000),
    },
  });
}

describe("AB-07 Platform Subscription and Billing Domain", () => {
  let h: TestHarness;
  let financeA: AdminActor;
  let financeB: AdminActor;
  let operations: AdminActor;
  let support: AdminActor;
  let content: AdminActor;

  beforeAll(async () => {
    h = await createBackendTestHarness();
    financeA = await createActor(h, "FINANCE_ADMIN", "finance-a");
    financeB = await createActor(h, "FINANCE_ADMIN", "finance-b");
    operations = await createActor(h, "OPERATIONS_ADMIN", "operations");
    support = await createActor(h, "SUPPORT_AGENT", "support");
    content = await createActor(h, "CONTENT_MANAGER", "content");
    await setStepUpFresh(h, financeA, true);
    await setStepUpFresh(h, financeB, true);
  });

  afterAll(async () => {
    await h.cleanup();
  });

  it("applies the AB-07 migration, seeds the plan catalog without invented prices, and initializes subscription currency/events", async () => {
    expect(h.appliedMigrations).toContain("0006_ab07_billing_domain");

    const plans = await h.prisma.billingPlan.findMany({
      include: { prices: true },
      orderBy: { code: "asc" },
    });
    expect(plans.map((plan) => plan.code).sort()).toEqual([
      "FREE",
      "PRO",
      "STANDARD",
      "TEAM",
      "TRIAL",
    ]);
    for (const plan of plans) {
      expect(plan.prices).toHaveLength(0);
      expect(plan.entitlements).toEqual({});
    }

    const farm = await createFarm(h, "Migration");
    const subscription = await h.prisma.subscription.findUniqueOrThrow({
      where: { farmId: farm.farmId },
    });
    expect(subscription.currency).toBe("BDT");
    expect(subscription.plan).toBe("TRIAL");
    expect(subscription.status).toBe("TRIALING");

    const events = await h.prisma.subscriptionEvent.findMany({
      where: { subscriptionId: subscription.id },
    });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      eventType: "INITIALIZED",
      toPlan: "TRIAL",
      toStatus: "TRIALING",
      currency: "BDT",
    });
  });

  it("manages plan catalog and pricing history with RBAC, currency validation, and step-up", async () => {
    const financeList = await request(h.app)
      .get("/api/v1/admin/billing/plans")
      .set(bearer(financeA))
      .expect(200);
    expect(financeList.body.plans).toHaveLength(5);

    await request(h.app)
      .get("/api/v1/admin/billing/plans")
      .set(bearer(content))
      .expect(403);
    await request(h.app)
      .get("/api/v1/admin/billing/plans")
      .set(bearer(operations))
      .expect(403);

    const duplicatePlan = await request(h.app)
      .post("/api/v1/admin/billing/plans")
      .set(bearer(financeA))
      .send({
        code: "PRO",
        name: "Duplicate Pro",
        description: "Must conflict",
        isActive: true,
        entitlements: {},
        reason: "Duplicate plan check",
      });
    expect(duplicatePlan.status).toBe(409);
    expect(duplicatePlan.body.code).toBe("PLAN_ALREADY_EXISTS");

    const updatedPlan = await request(h.app)
      .patch("/api/v1/admin/billing/plans/PRO")
      .set(bearer(financeA))
      .send({
        name: "Professional Plan",
        entitlements: { maxPonds: 20, prioritySupport: true },
        reason: "Configure professional plan entitlements",
      })
      .expect(200);
    expect(updatedPlan.body.plan.name).toBe("Professional Plan");
    expect(updatedPlan.body.plan.entitlements).toEqual({
      maxPonds: 20,
      prioritySupport: true,
    });
    const proPlanId = updatedPlan.body.plan.id as string;

    const monthlyPrice = await request(h.app)
      .post("/api/v1/admin/billing/plans/PRO/prices")
      .set(bearer(financeA))
      .send({
        currency: "USD",
        amount: "19.99",
        billingInterval: "MONTHLY",
        effectiveFrom: "2026-01-01T00:00:00.000Z",
        reason: "Publish USD monthly price",
      })
      .expect(201);
    expect(monthlyPrice.body.price.amount).toBe("19.99");
    expect(monthlyPrice.body.price.currency).toBe("USD");

    const duplicatePrice = await request(h.app)
      .post("/api/v1/admin/billing/plans/PRO/prices")
      .set(bearer(financeA))
      .send({
        currency: "USD",
        amount: "21.99",
        billingInterval: "MONTHLY",
        effectiveFrom: "2026-01-01T00:00:00.000Z",
        reason: "Duplicate effective price check",
      });
    expect(duplicatePrice.status).toBe(409);
    expect(duplicatePrice.body.code).toBe("PLAN_PRICE_EXISTS");

    const yearlyPrice = await request(h.app)
      .post("/api/v1/admin/billing/plans/PRO/prices")
      .set(bearer(financeA))
      .send({
        currency: "USD",
        amount: "199.99",
        billingInterval: "YEARLY",
        effectiveFrom: "2026-01-01T00:00:00.000Z",
        reason: "Publish USD yearly price",
      })
      .expect(201);
    expect(yearlyPrice.body.price.amount).toBe("199.99");
    expect(yearlyPrice.body.price.billingInterval).toBe("YEARLY");

    const invalidCurrency = await request(h.app)
      .post("/api/v1/admin/billing/plans/PRO/prices")
      .set(bearer(financeA))
      .send({
        currency: "US",
        amount: "5.00",
        billingInterval: "MONTHLY",
        effectiveFrom: "2026-02-01T00:00:00.000Z",
        reason: "Invalid currency check",
      });
    expect(invalidCurrency.status).toBe(422);

    await setStepUpFresh(h, financeA, false);
    const staleStepUp = await request(h.app)
      .patch("/api/v1/admin/billing/plans/PRO")
      .set(bearer(financeA))
      .send({
        description: "Requires fresh step-up",
        reason: "Step-up enforcement check",
      });
    expect(staleStepUp.status).toBe(403);
    expect(staleStepUp.body.code).toBe("STEP_UP_REQUIRED");
    await setStepUpFresh(h, financeA, true);

    const audit = await h.prisma.adminAuditLog.findFirst({
      where: {
        adminId: financeA.adminAccount.id,
        action: "PLAN_PRICE_ADDED",
        targetId: proPlanId,
      },
    });
    expect(audit).not.toBeNull();
  });

  it("creates invoices transactionally with currency, idempotency, overdue, void, and subscription compatibility", async () => {
    const farm = await createFarm(h, "Invoice");
    const period = nextPeriod();
    const invoicePayload = {
      farmId: farm.farmId,
      ...period,
      amount: "100.00",
      reason: "Create idempotent invoice",
    };

    const created = await request(h.app)
      .post("/api/v1/admin/billing/invoices")
      .set(bearer(financeA))
      .set("Idempotency-Key", "ab07-invoice-idem-1")
      .send(invoicePayload)
      .expect(201);
    expect(created.body.invoice).toMatchObject({
      farmId: farm.farmId,
      status: "ISSUED",
      currency: "BDT",
      totalAmount: "100.00",
      amountPaid: "0.00",
      outstandingAmount: "100.00",
    });
    expect(created.body.invoice.invoiceNumber).toMatch(/^INV-\d{8}-[A-Z0-9]+$/);
    const invoiceId = created.body.invoice.id as string;

    const replay = await request(h.app)
      .post("/api/v1/admin/billing/invoices")
      .set(bearer(financeA))
      .set("Idempotency-Key", "ab07-invoice-idem-1")
      .send(invoicePayload)
      .expect(201);
    expect(replay.body.invoice.id).toBe(invoiceId);
    expect(
      await h.prisma.invoice.count({ where: { farmId: farm.farmId } })
    ).toBe(1);

    const duplicatePeriod = await request(h.app)
      .post("/api/v1/admin/billing/invoices")
      .set(bearer(financeA))
      .set("Idempotency-Key", "ab07-invoice-duplicate-period")
      .send({ ...invoicePayload, reason: "Duplicate period check" });
    expect(duplicatePeriod.status).toBe(409);
    expect(duplicatePeriod.body.code).toBe("BILLING_PERIOD_ALREADY_INVOICED");

    const overlapStart = new Date(
      new Date(period.periodStart).getTime() + 10 * DAY_MS
    ).toISOString();
    const overlapEnd = new Date(
      new Date(period.periodEnd).getTime() + 10 * DAY_MS
    ).toISOString();
    const overlappingPeriod = await createInvoice(h, financeA, farm.farmId, {
      periodStart: overlapStart,
      periodEnd: overlapEnd,
      dueAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
      amount: "50.00",
    });
    expect(overlappingPeriod.res.status).toBe(409);
    expect(overlappingPeriod.res.body.code).toBe("BILLING_PERIOD_OVERLAP");

    const mismatch = await createInvoice(h, financeA, farm.farmId, {
      currency: "USD",
    });
    expect(mismatch.res.status).toBe(422);
    expect(mismatch.res.body.code).toBe("CURRENCY_MISMATCH");

    const noAmount = await createInvoice(h, financeA, farm.farmId, {
      amount: undefined,
    });
    expect(noAmount.res.status).toBe(422);
    expect(noAmount.res.body.code).toBe("VALIDATION_ERROR");

    const updatedSubscription = await request(h.app)
      .patch(`/api/v1/admin/subscriptions/${farm.farmId}`)
      .set(bearer(financeA))
      .send({
        monthlyPriceBdt: "50.00",
        reason: "Store subscription monthly price",
      })
      .expect(200);
    expect(updatedSubscription.body.subscription.monthlyPriceBdt).toBe(50);

    const derived = await createInvoice(h, financeA, farm.farmId, {
      amount: undefined,
    });
    expect(derived.res.status).toBe(201);
    expect(derived.res.body.invoice.totalAmount).toBe("50.00");

    const zeroAmount = await createInvoice(h, financeA, farm.farmId, {
      amount: "0",
    });
    expect(zeroAmount.res.status).toBe(422);

    for (const actor of [operations, support, content]) {
      const denied = await request(h.app)
        .post("/api/v1/admin/billing/invoices")
        .set(bearer(actor))
        .send({
          farmId: farm.farmId,
          ...nextPeriod(),
          amount: "10.00",
          reason: "Role boundary check",
        });
      expect(denied.status).toBe(403);
    }

    await setStepUpFresh(h, financeA, false);
    const stale = await createInvoice(h, financeA, farm.farmId);
    expect(stale.res.status).toBe(403);
    expect(stale.res.body.code).toBe("STEP_UP_REQUIRED");
    await setStepUpFresh(h, financeA, true);

    const overdueStart = new Date(Date.now() - 40 * DAY_MS).toISOString();
    const overdueEnd = new Date(Date.now() - 10 * DAY_MS).toISOString();
    const overdueDue = new Date(Date.now() - 5 * DAY_MS).toISOString();
    const overdueCreated = await createInvoice(h, financeA, farm.farmId, {
      periodStart: overdueStart,
      periodEnd: overdueEnd,
      dueAt: overdueDue,
      amount: "12.00",
    });
    expect(overdueCreated.res.status).toBe(201);
    expect(overdueCreated.res.body.invoice.status).toBe("ISSUED");
    const overdueDetail = await request(h.app)
      .get(`/api/v1/admin/billing/invoices/${overdueCreated.res.body.invoice.id}`)
      .set(bearer(financeA))
      .expect(200);
    expect(overdueDetail.body.invoice.status).toBe("OVERDUE");
    expect(overdueDetail.body.invoice.isOverdue).toBe(true);
    expect(overdueDetail.body.invoice.billingPeriod.status).toBe("OVERDUE");

    const overduePartial = await recordPayment(
      h,
      financeA,
      overdueCreated.res.body.invoice.id as string,
      { amount: "2.00" }
    );
    expect(overduePartial.status).toBe(201);
    expect(overduePartial.body.invoice.status).toBe("OVERDUE");
    expect(overduePartial.body.invoice.outstandingAmount).toBe("10.00");

    const overdueList = await request(h.app)
      .get(
        `/api/v1/admin/billing/invoices?farmId=${farm.farmId}&status=OVERDUE`
      )
      .set(bearer(financeA))
      .expect(200);
    expect(
      overdueList.body.invoices.some(
        (invoice: { id: string }) => invoice.id === overdueCreated.res.body.invoice.id
      )
    ).toBe(true);

    const voidable = await createInvoice(h, financeA, farm.farmId, {
      amount: "10.00",
    });
    expect(voidable.res.status).toBe(201);
    const voided = await request(h.app)
      .post(
        `/api/v1/admin/billing/invoices/${voidable.res.body.invoice.id}/void`
      )
      .set(bearer(financeA))
      .send({ reason: "Void unused invoice" })
      .expect(200);
    expect(voided.body.invoice.status).toBe("VOID");
    expect(voided.body.invoice.voidedAt).not.toBeNull();

    const attemptOnVoid = await request(h.app)
      .post(
        `/api/v1/admin/billing/invoices/${voidable.res.body.invoice.id}/payment-attempts`
      )
      .set(bearer(financeA))
      .send({ provider: "MANUAL", reason: "Attempt on void invoice" });
    expect(attemptOnVoid.status).toBe(409);
    expect(attemptOnVoid.body.code).toBe("INVOICE_VOID");

    const detail = await request(h.app)
      .get(`/api/v1/admin/billing/invoices/${invoiceId}`)
      .set(bearer(financeA))
      .expect(200);
    expect(detail.body.invoice.billingPeriod).not.toBeNull();
    expect(detail.body.invoice.farm.id).toBe(farm.farmId);
    expect(detail.body.invoice.subscription.plan).toBe("TRIAL");
  });

  it("records payment attempts and verified ledger payments with exact monetary precision and rollback safety", async () => {
    const farm = await createFarm(h, "Payments");
    const invoice = await createInvoice(h, financeA, farm.farmId, {
      amount: "100.00",
    });
    expect(invoice.res.status).toBe(201);
    const invoiceId = invoice.res.body.invoice.id as string;

    const attemptOne = await request(h.app)
      .post(`/api/v1/admin/billing/invoices/${invoiceId}/payment-attempts`)
      .set(bearer(financeA))
      .send({ provider: "MANUAL", reason: "Create initial attempt" })
      .expect(201);
    expect(attemptOne.body.attempt).toMatchObject({
      attemptNumber: 1,
      amount: "100.00",
      currency: "BDT",
      status: "INITIATED",
    });
    const attemptOneId = attemptOne.body.attempt.id as string;

    await request(h.app)
      .patch(`/api/v1/admin/billing/payment-attempts/${attemptOneId}`)
      .set(bearer(financeA))
      .send({ status: "PENDING", reason: "Mark attempt pending" })
      .expect(200);

    const failedAttempt = await request(h.app)
      .patch(`/api/v1/admin/billing/payment-attempts/${attemptOneId}`)
      .set(bearer(financeA))
      .send({
        status: "FAILED",
        failureCode: "DECLINED",
        failureMessage: "Issuer declined",
        reason: "Record failed attempt",
      })
      .expect(200);
    expect(failedAttempt.body.attempt.status).toBe("FAILED");
    expect(failedAttempt.body.attempt.completedAt).not.toBeNull();

    const terminalUpdate = await request(h.app)
      .patch(`/api/v1/admin/billing/payment-attempts/${attemptOneId}`)
      .set(bearer(financeA))
      .send({ status: "SUCCEEDED", reason: "Terminal mutation must fail" });
    expect(terminalUpdate.status).toBe(409);
    expect(terminalUpdate.body.code).toBe("PAYMENT_ATTEMPT_TERMINAL");

    const attemptTwo = await request(h.app)
      .post(`/api/v1/admin/billing/invoices/${invoiceId}/payment-attempts`)
      .set(bearer(financeA))
      .send({
        provider: "MANUAL",
        amount: "60.00",
        reason: "Create partial attempt",
      })
      .expect(201);
    expect(attemptTwo.body.attempt.attemptNumber).toBe(2);
    const attemptTwoId = attemptTwo.body.attempt.id as string;

    await request(h.app)
      .patch(`/api/v1/admin/billing/payment-attempts/${attemptTwoId}`)
      .set(bearer(financeA))
      .send({ status: "SUCCEEDED", reason: "Provider reports attempt success" })
      .expect(200);

    const providerMismatch = await recordPayment(h, financeA, invoiceId, {
      paymentAttemptId: attemptTwoId,
      provider: "BKASH",
      amount: "60.00",
    });
    expect(providerMismatch.status).toBe(409);
    expect(providerMismatch.body.code).toBe(
      "PAYMENT_ATTEMPT_PROVIDER_MISMATCH"
    );

    const afterAttemptSuccess = await request(h.app)
      .get(`/api/v1/admin/billing/invoices/${invoiceId}`)
      .set(bearer(financeA))
      .expect(200);
    expect(afterAttemptSuccess.body.invoice.status).toBe("ISSUED");
    expect(afterAttemptSuccess.body.invoice.amountPaid).toBe("0.00");

    const farmSalesPaymentsBefore = await h.prisma.payment.count();
    const txOne = `AB07-TX-${randomUUID()}`;
    const firstPayment = await recordPayment(h, financeA, invoiceId, {
      paymentAttemptId: attemptTwoId,
      providerTransactionId: txOne,
      amount: "60.00",
    });
    expect(firstPayment.status).toBe(201);
    expect(firstPayment.body.payment).toMatchObject({
      invoiceId,
      paymentAttemptId: attemptTwoId,
      provider: "MANUAL",
      providerTransactionId: txOne,
      amount: "60.00",
      currency: "BDT",
      evidenceType: "MANUAL_VERIFICATION",
    });
    expect(firstPayment.body.invoice).toMatchObject({
      status: "PARTIALLY_PAID",
      amountPaid: "60.00",
      outstandingAmount: "40.00",
    });
    expect(await h.prisma.payment.count()).toBe(farmSalesPaymentsBefore);

    const attemptAfterPayment = await request(h.app)
      .get(`/api/v1/admin/billing/invoices/${invoiceId}`)
      .set(bearer(financeA))
      .expect(200);
    expect(attemptAfterPayment.body.invoice.paymentAttempts[0].status).toBe(
      "SUCCEEDED"
    );

    const paymentCountBeforeDuplicate = await h.prisma.billingPayment.count();
    const auditCountBeforeDuplicate = await h.prisma.adminAuditLog.count({
      where: { action: "PAYMENT_RECORDED", targetId: invoiceId },
    });
    const duplicatePayment = await recordPayment(h, financeA, invoiceId, {
      providerTransactionId: txOne,
      amount: "40.00",
    });
    expect(duplicatePayment.status).toBe(409);
    expect(duplicatePayment.body.code).toBe("DUPLICATE_PROVIDER_TRANSACTION");
    expect(await h.prisma.billingPayment.count()).toBe(
      paymentCountBeforeDuplicate
    );
    expect(
      await h.prisma.adminAuditLog.count({
        where: { action: "PAYMENT_RECORDED", targetId: invoiceId },
      })
    ).toBe(auditCountBeforeDuplicate);

    const currencyMismatch = await recordPayment(h, financeA, invoiceId, {
      amount: "40.00",
      currency: "USD",
    });
    expect(currencyMismatch.status).toBe(422);
    expect(currencyMismatch.body.code).toBe("CURRENCY_MISMATCH");

    const overpayment = await recordPayment(h, financeA, invoiceId, {
      amount: "50.00",
    });
    expect(overpayment.status).toBe(422);
    expect(overpayment.body.code).toBe("VALIDATION_ERROR");

    const secondPayment = await recordPayment(h, financeA, invoiceId, {
      amount: "40.00",
      providerTransactionId: `AB07-TX-${randomUUID()}`,
    });
    expect(secondPayment.status).toBe(201);
    expect(secondPayment.body.invoice).toMatchObject({
      status: "PAID",
      amountPaid: "100.00",
      outstandingAmount: "0.00",
    });
    expect(secondPayment.body.invoice.paidAt).not.toBeNull();

    const voidPaid = await request(h.app)
      .post(`/api/v1/admin/billing/invoices/${invoiceId}/void`)
      .set(bearer(financeA))
      .send({ reason: "Paid invoice must not void" });
    expect(voidPaid.status).toBe(409);
    expect(voidPaid.body.code).toBe("INVOICE_HAS_PAYMENTS");

    const paidAgain = await recordPayment(h, financeA, invoiceId, {
      amount: "1.00",
    });
    expect(paidAgain.status).toBe(409);
    expect(paidAgain.body.code).toBe("INVOICE_FULLY_PAID");

    const attemptOnOtherInvoice = await createInvoice(
      h,
      financeA,
      farm.farmId,
      { amount: "30.00" }
    );
    const otherInvoiceId = attemptOnOtherInvoice.res.body.invoice.id as string;
    const badCurrencyAttempt = await request(h.app)
      .post(
        `/api/v1/admin/billing/invoices/${otherInvoiceId}/payment-attempts`
      )
      .set(bearer(financeA))
      .send({
        provider: "MANUAL",
        currency: "USD",
        reason: "Currency mismatch attempt",
      });
    expect(badCurrencyAttempt.status).toBe(422);
    expect(badCurrencyAttempt.body.code).toBe("CURRENCY_MISMATCH");

    const overAttempt = await request(h.app)
      .post(
        `/api/v1/admin/billing/invoices/${otherInvoiceId}/payment-attempts`
      )
      .set(bearer(financeA))
      .send({
        provider: "MANUAL",
        amount: "31.00",
        reason: "Over-outstanding attempt",
      });
    expect(overAttempt.status).toBe(422);

    const precisionInvoice = await createInvoice(h, financeA, farm.farmId, {
      amount: "999999999999.99",
    });
    expect(precisionInvoice.res.status).toBe(201);
    const precisionInvoiceId = precisionInvoice.res.body.invoice.id as string;
    const tinyPayment = await recordPayment(h, financeA, precisionInvoiceId, {
      amount: "0.01",
    });
    expect(tinyPayment.status).toBe(201);
    expect(tinyPayment.body.invoice).toMatchObject({
      amountPaid: "0.01",
      outstandingAmount: "999999999999.98",
    });
    const restPayment = await recordPayment(h, financeA, precisionInvoiceId, {
      amount: "999999999999.98",
    });
    expect(restPayment.status).toBe(201);
    expect(restPayment.body.invoice).toMatchObject({
      status: "PAID",
      amountPaid: "999999999999.99",
      outstandingAmount: "0.00",
    });

    for (const action of [
      "PAYMENT_ATTEMPT_CREATED",
      "PAYMENT_ATTEMPT_UPDATED",
      "PAYMENT_RECORDED",
    ]) {
      const audit = await h.prisma.adminAuditLog.findFirst({
        where: { adminId: financeA.adminAccount.id, action },
      });
      expect(audit).not.toBeNull();
    }
  });

  it("enforces refund four-eyes approval, execution evidence, over-refund bounds, and audit consistency", async () => {
    const farm = await createFarm(h, "Refunds");
    const invoice = await createInvoice(h, financeA, farm.farmId, {
      amount: "100.00",
    });
    const invoiceId = invoice.res.body.invoice.id as string;
    const payment = await recordPayment(h, financeA, invoiceId, {
      amount: "100.00",
    });
    expect(payment.status).toBe(201);
    const paymentId = payment.body.payment.id as string;

    const refundOne = await request(h.app)
      .post(`/api/v1/admin/billing/invoices/${invoiceId}/refunds`)
      .set(bearer(financeA))
      .send({
        billingPaymentId: paymentId,
        amount: "25.00",
        reason: "Customer requested partial refund",
      })
      .expect(201);
    expect(refundOne.body.refund).toMatchObject({
      status: "PENDING",
      amount: "25.00",
      currency: "BDT",
      requestedByAdminId: financeA.adminAccount.id,
    });
    const refundOneId = refundOne.body.refund.id as string;

    const selfApprove = await request(h.app)
      .post(`/api/v1/admin/billing/refunds/${refundOneId}/approve`)
      .set(bearer(financeA))
      .send({ reviewNote: "Self approval must fail", reason: "Self review" });
    expect(selfApprove.status).toBe(403);
    expect(selfApprove.body.code).toBe("REFUND_SELF_REVIEW");

    const approved = await request(h.app)
      .post(`/api/v1/admin/billing/refunds/${refundOneId}/approve`)
      .set(bearer(financeB))
      .send({
        reviewNote: "Verified customer request",
        reason: "Independent refund approval",
      })
      .expect(200);
    expect(approved.body.refund.status).toBe("APPROVED");
    expect(approved.body.refund.reviewedByAdminId).toBe(
      financeB.adminAccount.id
    );

    const selfExecute = await request(h.app)
      .post(`/api/v1/admin/billing/refunds/${refundOneId}/execute`)
      .set(bearer(financeA))
      .send({
        providerRefundReference: "AB07-RFD-SELF",
        reason: "Requester must not execute",
      });
    expect(selfExecute.status).toBe(403);
    expect(selfExecute.body.code).toBe("REFUND_SELF_EXECUTION");

    const refundRefOne = `AB07-RFD-${randomUUID()}`;
    const executed = await request(h.app)
      .post(`/api/v1/admin/billing/refunds/${refundOneId}/execute`)
      .set(bearer(financeB))
      .send({
        providerRefundReference: refundRefOne,
        reason: "Execute approved refund",
      })
      .expect(200);
    expect(executed.body.refund.status).toBe("EXECUTED");
    expect(executed.body.refund.providerRefundReference).toBe(refundRefOne);

    const afterExecute = await request(h.app)
      .get(`/api/v1/admin/billing/invoices/${invoiceId}`)
      .set(bearer(financeA))
      .expect(200);
    expect(afterExecute.body.invoice.amountRefunded).toBe("25.00");

    const refundsBeforeOver = await h.prisma.refundRequest.count({
      where: { invoiceId },
    });
    const overRefund = await request(h.app)
      .post(`/api/v1/admin/billing/invoices/${invoiceId}/refunds`)
      .set(bearer(financeA))
      .set("Idempotency-Key", "ab07-refund-over")
      .send({
        billingPaymentId: paymentId,
        amount: "80.00",
        reason: "Over-refund must be rejected",
      });
    expect(overRefund.status).toBe(422);
    expect(overRefund.body.code).toBe("VALIDATION_ERROR");
    expect(
      await h.prisma.refundRequest.count({ where: { invoiceId } })
    ).toBe(refundsBeforeOver);
    expect(
      await h.prisma.idempotencyRecord.findUnique({
        where: {
          idempotencyKey: `billing_refund_request:${invoiceId}:ab07-refund-over`,
        },
      })
    ).toBeNull();

    const rejectedRequest = await request(h.app)
      .post(`/api/v1/admin/billing/invoices/${invoiceId}/refunds`)
      .set(bearer(financeA))
      .send({
        billingPaymentId: paymentId,
        amount: "35.00",
        reason: "Refund to be rejected",
      })
      .expect(201);
    const rejectedId = rejectedRequest.body.refund.id as string;
    const rejected = await request(h.app)
      .post(`/api/v1/admin/billing/refunds/${rejectedId}/reject`)
      .set(bearer(financeB))
      .send({
        reviewNote: "Insufficient documentation",
        reason: "Reject refund request",
      })
      .expect(200);
    expect(rejected.body.refund.status).toBe("REJECTED");

    const executeRejected = await request(h.app)
      .post(`/api/v1/admin/billing/refunds/${rejectedId}/execute`)
      .set(bearer(financeB))
      .send({
        providerRefundReference: "AB07-RFD-REJECTED",
        reason: "Rejected refund must not execute",
      });
    expect(executeRejected.status).toBe(409);
    expect(executeRejected.body.code).toBe("REFUND_NOT_APPROVED");

    const refundTwo = await request(h.app)
      .post(`/api/v1/admin/billing/invoices/${invoiceId}/refunds`)
      .set(bearer(financeA))
      .send({
        billingPaymentId: paymentId,
        amount: "40.00",
        reason: "Second approved refund",
      })
      .expect(201);
    const refundTwoId = refundTwo.body.refund.id as string;
    await request(h.app)
      .post(`/api/v1/admin/billing/refunds/${refundTwoId}/approve`)
      .set(bearer(financeB))
      .send({
        reviewNote: "Approved second refund",
        reason: "Approve second refund",
      })
      .expect(200);

    const duplicateReference = await request(h.app)
      .post(`/api/v1/admin/billing/refunds/${refundTwoId}/execute`)
      .set(bearer(financeB))
      .send({
        providerRefundReference: refundRefOne,
        reason: "Duplicate refund reference check",
      });
    expect(duplicateReference.status).toBe(409);
    expect(duplicateReference.body.code).toBe(
      "DUPLICATE_PROVIDER_REFUND_REFERENCE"
    );

    await request(h.app)
      .post(`/api/v1/admin/billing/refunds/${refundTwoId}/execute`)
      .set(bearer(financeB))
      .send({
        providerRefundReference: `AB07-RFD-${randomUUID()}`,
        reason: "Execute second approved refund",
      })
      .expect(200);

    const finalInvoice = await request(h.app)
      .get(`/api/v1/admin/billing/invoices/${invoiceId}`)
      .set(bearer(financeA))
      .expect(200);
    expect(finalInvoice.body.invoice.amountRefunded).toBe("65.00");

    const remainingOver = await request(h.app)
      .post(`/api/v1/admin/billing/invoices/${invoiceId}/refunds`)
      .set(bearer(financeA))
      .send({
        billingPaymentId: paymentId,
        amount: "36.00",
        reason: "Remaining refundable is 35",
      });
    expect(remainingOver.status).toBe(422);

    for (const action of [
      "REFUND_REQUESTED",
      "REFUND_APPROVED",
      "REFUND_REJECTED",
      "REFUND_EXECUTED",
    ]) {
      const audit = await h.prisma.adminAuditLog.findFirst({
        where: { adminId: financeA.adminAccount.id, action },
      });
      const reviewerAudit = await h.prisma.adminAuditLog.findFirst({
        where: { adminId: financeB.adminAccount.id, action },
      });
      expect(audit ?? reviewerAudit).not.toBeNull();
    }
  });

  it("imports and reconciles provider events idempotently with mismatch resolution", async () => {
    const farm = await createFarm(h, "Reconciliation");
    const invoice = await createInvoice(h, financeA, farm.farmId, {
      amount: "60.00",
    });
    const invoiceId = invoice.res.body.invoice.id as string;
    const invoiceNumber = invoice.res.body.invoice.invoiceNumber as string;
    const payment = await recordPayment(h, financeA, invoiceId, {
      provider: "BKASH",
      providerTransactionId: `BKASH-TX-${randomUUID()}`,
      amount: "60.00",
      evidenceType: "PROVIDER_EVENT",
    });
    expect(payment.status).toBe(201);
    const paymentId = payment.body.payment.id as string;
    const providerTransactionId = payment.body.payment
      .providerTransactionId as string;

    const eventPayload = {
      provider: "BKASH",
      providerTransactionId,
      eventType: "payment_succeeded",
      providerReference: `BKASH-REF-${randomUUID()}`,
      invoiceNumber,
      amount: "60.00",
      currency: "BDT",
      occurredAt: new Date().toISOString(),
      evidenceReference: `GATEWAY-EXPORT-${randomUUID()}`,
      payload: { z: 1, a: { y: 2, b: 3 } },
      reason: "Import provider settlement event",
    };

    const imported = await request(h.app)
      .post("/api/v1/admin/billing/reconciliation/events")
      .set(bearer(financeA))
      .send(eventPayload)
      .expect(201);
    expect(imported.body.event).toMatchObject({
      provider: "BKASH",
      providerTransactionId,
      eventType: "PAYMENT_SUCCEEDED",
      status: "UNPROCESSED",
      amount: "60.00",
      currency: "BDT",
    });
    expect(imported.body.event.payloadHash).toHaveLength(64);
    const eventId = imported.body.event.id as string;

    const reorderedReplay = await request(h.app)
      .post("/api/v1/admin/billing/reconciliation/events")
      .set(bearer(financeA))
      .send({
        ...eventPayload,
        payload: { a: { b: 3, y: 2 }, z: 1 },
      });
    expect(reorderedReplay.status).toBe(200);
    expect(reorderedReplay.body.replayed).toBe(true);
    expect(reorderedReplay.body.event.id).toBe(eventId);
    expect(
      await h.prisma.billingProviderEvent.count({
        where: { provider: "BKASH", providerTransactionId },
      })
    ).toBe(1);

    const conflictingReplay = await request(h.app)
      .post("/api/v1/admin/billing/reconciliation/events")
      .set(bearer(financeA))
      .send({
        ...eventPayload,
        payload: { z: 2 },
      });
    expect(conflictingReplay.status).toBe(409);
    expect(conflictingReplay.body.code).toBe("PROVIDER_EVENT_CONFLICT");

    const paymentCountBeforeMatch = await h.prisma.billingPayment.count();
    const matched = await request(h.app)
      .post(
        `/api/v1/admin/billing/reconciliation/events/${eventId}/match`
      )
      .set(bearer(financeA))
      .send({
        decision: "MATCH",
        matchedPaymentId: paymentId,
        resolutionNote: "Gateway settlement matches recorded payment",
        reason: "Reconcile verified payment",
      })
      .expect(200);
    expect(matched.body.event).toMatchObject({
      status: "MATCHED",
      matchedPaymentId: paymentId,
      processedByAdminId: financeA.adminAccount.id,
    });
    expect(await h.prisma.billingPayment.count()).toBe(paymentCountBeforeMatch);

    const rematch = await request(h.app)
      .post(
        `/api/v1/admin/billing/reconciliation/events/${eventId}/match`
      )
      .set(bearer(financeA))
      .send({
        decision: "MATCH",
        matchedPaymentId: paymentId,
        resolutionNote: "Matched event is terminal",
        reason: "Rematch must fail",
      });
    expect(rematch.status).toBe(409);
    expect(rematch.body.code).toBe("PROVIDER_EVENT_TERMINAL");

    const secondEvent = await request(h.app)
      .post("/api/v1/admin/billing/reconciliation/events")
      .set(bearer(financeA))
      .send({
        ...eventPayload,
        providerTransactionId: `BKASH-TX-${randomUUID()}`,
        amount: "99.00",
        evidenceReference: `GATEWAY-EXPORT-${randomUUID()}`,
        payload: { mismatch: true },
        reason: "Import mismatched provider event",
      })
      .expect(201);
    const secondEventId = secondEvent.body.event.id as string;

    const mismatchAttempt = await request(h.app)
      .post(
        `/api/v1/admin/billing/reconciliation/events/${secondEventId}/match`
      )
      .set(bearer(financeA))
      .send({
        decision: "MATCH",
        matchedPaymentId: paymentId,
        resolutionNote: "This match must fail",
        reason: "Mismatched event check",
      });
    expect(mismatchAttempt.status).toBe(409);
    expect(mismatchAttempt.body.code).toBe("PROVIDER_EVENT_MISMATCH");

    const markedMismatch = await request(h.app)
      .post(
        `/api/v1/admin/billing/reconciliation/events/${secondEventId}/match`
      )
      .set(bearer(financeA))
      .send({
        decision: "MISMATCH",
        resolutionNote: "Amount does not match any payment",
        reason: "Record reconciliation mismatch",
      })
      .expect(200);
    expect(markedMismatch.body.event.status).toBe("MISMATCH");

    const ignored = await request(h.app)
      .post(
        `/api/v1/admin/billing/reconciliation/events/${secondEventId}/match`
      )
      .set(bearer(financeA))
      .send({
        decision: "IGNORE",
        resolutionNote: "Duplicate settlement line from provider export",
        reason: "Ignore duplicate provider line",
      })
      .expect(200);
    expect(ignored.body.event.status).toBe("IGNORED");

    const ignoredList = await request(h.app)
      .get("/api/v1/admin/billing/reconciliation/events?status=IGNORED")
      .set(bearer(financeA))
      .expect(200);
    expect(
      ignoredList.body.events.some(
        (event: { id: string }) => event.id === secondEventId
      )
    ).toBe(true);

    for (const action of [
      "PROVIDER_EVENT_IMPORTED",
      "PROVIDER_EVENT_MATCHED",
      "PROVIDER_EVENT_MISMATCHED",
      "PROVIDER_EVENT_IGNORED",
    ]) {
      const audit = await h.prisma.adminAuditLog.findFirst({
        where: { adminId: financeA.adminAccount.id, action },
      });
      expect(audit).not.toBeNull();
    }
  });

  it("enforces database checks and append-only billing ledgers", async () => {
    const farm = await createFarm(h, "Constraints");
    const subscription = await h.prisma.subscription.findUniqueOrThrow({
      where: { farmId: farm.farmId },
    });
    const invoice = await createInvoice(h, financeA, farm.farmId, {
      amount: "100.00",
    });
    const invoiceId = invoice.res.body.invoice.id as string;
    const payment = await recordPayment(h, financeA, invoiceId, {
      amount: "10.00",
    });
    const paymentId = payment.body.payment.id as string;
    const unpaidInvoice = await createInvoice(h, financeA, farm.farmId, {
      amount: "20.00",
    });
    const unpaidInvoiceId = unpaidInvoice.res.body.invoice.id as string;

    await expect(
      h.pglite.query(
        `UPDATE "billing_payments" SET "amount" = 1 WHERE "id" = $1`,
        [paymentId]
      )
    ).rejects.toThrow(/append-only/i);
    await expect(
      h.pglite.query(`DELETE FROM "billing_payments" WHERE "id" = $1`, [
        paymentId,
      ])
    ).rejects.toThrow(/append-only/i);

    const event = await h.prisma.subscriptionEvent.findFirstOrThrow({
      where: { subscriptionId: subscription.id },
    });
    await expect(
      h.pglite.query(
        `UPDATE "subscription_events" SET "reason" = 'tampered' WHERE "id" = $1`,
        [event.id]
      )
    ).rejects.toThrow(/append-only/i);

    await expect(
      h.pglite.query(
        `UPDATE "subscriptions" SET "currency" = 'usd' WHERE "farmId" = $1`,
        [farm.farmId]
      )
    ).rejects.toThrow();

    await expect(
      h.pglite.query(
        `UPDATE "invoices" SET "status" = 'PAID' WHERE "id" = $1`,
        [unpaidInvoiceId]
      )
    ).rejects.toThrow();

    await expect(
      h.pglite.query(
        `UPDATE "invoices" SET "amountRefunded" = 1.00 WHERE "id" = $1`,
        [unpaidInvoiceId]
      )
    ).rejects.toThrow();

    await expect(
      h.pglite.query(
        `INSERT INTO "billing_payments"
          ("id","invoiceId","subscriptionId","farmId","provider","providerTransactionId","amount","currency","evidenceType","evidenceReference","paidAt","verifiedAt","createdAt")
         VALUES
          (gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, 'MANUAL', $4, 10.00, 'BDT', 'MANUAL_VERIFICATION', 'EVIDENCE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [
          invoiceId,
          subscription.id,
          farm.farmId,
          `BAD-EVIDENCE-${randomUUID()}`,
        ]
      )
    ).rejects.toThrow();

    await expect(
      h.pglite.query(
        `INSERT INTO "refund_requests"
          ("id","invoiceId","billingPaymentId","subscriptionId","farmId","amount","currency","reason","status","requestedByAdminId","requestedAt","reviewedByAdminId","reviewedAt","createdAt","updatedAt")
         VALUES
          (gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, $4::uuid, 1.00, 'BDT', 'Self review check', 'APPROVED', $5::uuid, CURRENT_TIMESTAMP, $5::uuid, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [
          invoiceId,
          paymentId,
          subscription.id,
          farm.farmId,
          financeA.adminAccount.id,
        ]
      )
    ).rejects.toThrow();

    await expect(
      h.pglite.query(
        `INSERT INTO "billing_provider_events"
          ("id","provider","providerTransactionId","eventType","amount","currency","occurredAt","payloadHash","evidenceReference","status","createdAt","updatedAt")
         VALUES
          (gen_random_uuid(), 'MANUAL', $1, 'PAYMENT_SUCCEEDED', 1.00, 'BDT', CURRENT_TIMESTAMP, $2, 'EVIDENCE', 'MATCHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [`BAD-EVENT-${randomUUID()}`, "a".repeat(64)]
      )
    ).rejects.toThrow();
  });

  it("enforces billing RBAC, step-up, subscription field privacy, lifecycle events, and zero-data states", async () => {
    const farm = await createFarm(h, "Access");
    const randomFarmId = randomUUID();

    for (const path of [
      `/api/v1/admin/billing/invoices?farmId=${randomFarmId}`,
      `/api/v1/admin/billing/payments?farmId=${randomFarmId}`,
      `/api/v1/admin/billing/refunds?farmId=${randomFarmId}`,
    ]) {
      const empty = await request(h.app)
        .get(path)
        .set(bearer(financeA))
        .expect(200);
      expect(empty.body.total).toBe(0);
      expect(
        empty.body.invoices ?? empty.body.payments ?? empty.body.refunds
      ).toEqual([]);
    }

    await request(h.app)
      .get("/api/v1/admin/billing/invoices")
      .expect(401);

    for (const actor of [operations, support, content]) {
      for (const path of [
        "/api/v1/admin/billing/invoices",
        "/api/v1/admin/billing/payments",
        "/api/v1/admin/billing/refunds",
        "/api/v1/admin/billing/reconciliation/events",
      ]) {
        const denied = await request(h.app)
          .get(path)
          .set(bearer(actor));
        expect(denied.status).toBe(403);
      }
      const deniedMutation = await request(h.app)
        .post("/api/v1/admin/billing/reconciliation/events")
        .set(bearer(actor))
        .send({});
      expect(deniedMutation.status).toBe(403);
    }

    const financeDetail = await request(h.app)
      .get(`/api/v1/admin/subscriptions/${farm.farmId}`)
      .set(bearer(financeA))
      .expect(200);
    expect(financeDetail.body.subscription.currency).toBe("BDT");
    expect(financeDetail.body.subscription.monthlyPriceBdt).toBe(0);
    expect(financeDetail.body.billingSummary).toBeDefined();

    const operationsDetail = await request(h.app)
      .get(`/api/v1/admin/subscriptions/${farm.farmId}`)
      .set(bearer(operations))
      .expect(200);
    expect(operationsDetail.body.subscription.currency).toBeUndefined();
    expect(operationsDetail.body.subscription.monthlyPriceBdt).toBeUndefined();
    expect(operationsDetail.body.billingSummary).toBeUndefined();
    expect(operationsDetail.body.history[0].currency).toBeUndefined();
    expect(operationsDetail.body.history[0].toAmount).toBeUndefined();

    await request(h.app)
      .get(`/api/v1/admin/subscriptions/${farm.farmId}`)
      .set(bearer(content))
      .expect(403);

    const updatePayload = {
      plan: "STANDARD",
      status: "ACTIVE",
      reason: "Activate standard subscription",
    };
    const activated = await request(h.app)
      .patch(`/api/v1/admin/subscriptions/${farm.farmId}`)
      .set(bearer(financeA))
      .set("Idempotency-Key", "ab07-subscription-activate")
      .send(updatePayload)
      .expect(200);
    expect(activated.body.subscription).toMatchObject({
      plan: "STANDARD",
      status: "ACTIVE",
      currency: "BDT",
    });

    const replay = await request(h.app)
      .patch(`/api/v1/admin/subscriptions/${farm.farmId}`)
      .set(bearer(financeA))
      .set("Idempotency-Key", "ab07-subscription-activate")
      .send(updatePayload)
      .expect(200);
    expect(replay.body.subscription.plan).toBe("STANDARD");

    const events = await request(h.app)
      .get(`/api/v1/admin/subscriptions/${farm.farmId}/events`)
      .set(bearer(financeA))
      .expect(200);
    expect(events.body.total).toBeGreaterThanOrEqual(2);
    expect(events.body.events[0]).toMatchObject({
      eventType: "SUBSCRIPTION_UPDATED",
      fromPlan: "TRIAL",
      toPlan: "STANDARD",
      fromStatus: "TRIALING",
      toStatus: "ACTIVE",
    });

    const invalidTransition = await request(h.app)
      .patch(`/api/v1/admin/subscriptions/${farm.farmId}`)
      .set(bearer(financeA))
      .send({
        status: "TRIALING",
        reason: "Invalid active to trialing transition",
      });
    expect(invalidTransition.status).toBe(409);

    await setStepUpFresh(h, financeA, false);
    const staleSubscription = await request(h.app)
      .patch(`/api/v1/admin/subscriptions/${farm.farmId}`)
      .set(bearer(financeA))
      .send({
        status: "CANCELED",
        reason: "Stale step-up must fail",
      });
    expect(staleSubscription.status).toBe(403);
    expect(staleSubscription.body.code).toBe("STEP_UP_REQUIRED");
    await setStepUpFresh(h, financeA, true);

    const audit = await h.prisma.adminAuditLog.findFirst({
      where: {
        adminId: financeA.adminAccount.id,
        action: "SUBSCRIPTION_UPDATED",
        targetId: (
          await h.prisma.subscription.findUniqueOrThrow({
            where: { farmId: farm.farmId },
          })
        ).id,
      },
    });
    expect(audit).not.toBeNull();
  });
});
