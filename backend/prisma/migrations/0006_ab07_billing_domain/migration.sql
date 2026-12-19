-- AB-07: Platform subscription and billing domain.
-- Forward-only and additive. The existing farm-sale "payments" table is not
-- modified or reused as a platform billing ledger.

-- 1. Subscription currency anchor (backfilled from farm currency).
ALTER TABLE "subscriptions"
  ADD COLUMN "currency" VARCHAR(3) NOT NULL DEFAULT 'BDT';

UPDATE "subscriptions" s
SET "currency" = f."currency"
FROM "farms" f
WHERE f."id" = s."farmId";

ALTER TABLE "subscriptions"
  ADD CONSTRAINT "subscriptions_currency_format_check"
  CHECK (char_length("currency") = 3 AND "currency" = upper("currency"));

CREATE INDEX "subscriptions_currency_status_idx" ON "subscriptions"("currency", "status");

-- 2. Billing enums.
CREATE TYPE "BillingInterval" AS ENUM ('MONTHLY', 'YEARLY');
CREATE TYPE "BillingPeriodStatus" AS ENUM ('OPEN', 'INVOICED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID');
CREATE TYPE "InvoiceStatus" AS ENUM ('ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID');
CREATE TYPE "PaymentAttemptStatus" AS ENUM ('INITIATED', 'PENDING', 'SUCCEEDED', 'FAILED', 'CANCELED');
CREATE TYPE "BillingEvidenceType" AS ENUM ('MANUAL_VERIFICATION', 'PROVIDER_EVENT', 'RECONCILIATION');
CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXECUTED');
CREATE TYPE "ProviderEventStatus" AS ENUM ('UNPROCESSED', 'MATCHED', 'MISMATCH', 'IGNORED');

-- 3. Plan catalog and pricing history.
CREATE TABLE "billing_plans" (
  "id" UUID NOT NULL,
  "code" "SubscriptionPlan" NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "entitlements" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "billing_plans_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "billing_plans_code_key" ON "billing_plans"("code");

CREATE TABLE "billing_plan_prices" (
  "id" UUID NOT NULL,
  "planId" UUID NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "billingInterval" "BillingInterval" NOT NULL DEFAULT 'MONTHLY',
  "effectiveFrom" TIMESTAMP(3) NOT NULL,
  "createdByAdminId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "billing_plan_prices_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "billing_plan_prices_amount_nonneg" CHECK ("amount" >= 0),
  CONSTRAINT "billing_plan_prices_currency_format" CHECK (char_length("currency") = 3 AND "currency" = upper("currency"))
);

CREATE UNIQUE INDEX "billing_plan_prices_planId_currency_billingInterval_effectiveFrom_key"
  ON "billing_plan_prices"("planId", "currency", "billingInterval", "effectiveFrom");
CREATE INDEX "billing_plan_prices_planId_currency_idx"
  ON "billing_plan_prices"("planId", "currency");

-- 4. Immutable subscription event history.
CREATE TABLE "subscription_events" (
  "id" UUID NOT NULL,
  "subscriptionId" UUID NOT NULL,
  "farmId" UUID NOT NULL,
  "eventType" TEXT NOT NULL,
  "fromPlan" "SubscriptionPlan",
  "toPlan" "SubscriptionPlan",
  "fromStatus" "SubscriptionStatus",
  "toStatus" "SubscriptionStatus",
  "fromAmount" DECIMAL(14,2),
  "toAmount" DECIMAL(14,2),
  "currency" VARCHAR(3),
  "actorAdminId" UUID,
  "reason" TEXT NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscription_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subscription_events_currency_format" CHECK ("currency" IS NULL OR (char_length("currency") = 3 AND "currency" = upper("currency")))
);

CREATE INDEX "subscription_events_subscriptionId_createdAt_idx"
  ON "subscription_events"("subscriptionId", "createdAt");
CREATE INDEX "subscription_events_farmId_createdAt_idx"
  ON "subscription_events"("farmId", "createdAt");

-- 5. Billing periods and invoices.
CREATE TABLE "billing_periods" (
  "id" UUID NOT NULL,
  "subscriptionId" UUID NOT NULL,
  "farmId" UUID NOT NULL,
  "periodStart" TIMESTAMP(3) NOT NULL,
  "periodEnd" TIMESTAMP(3) NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "amountDue" DECIMAL(14,2) NOT NULL,
  "status" "BillingPeriodStatus" NOT NULL DEFAULT 'OPEN',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "billing_periods_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "billing_periods_period_order_check" CHECK ("periodEnd" > "periodStart"),
  CONSTRAINT "billing_periods_amount_nonneg" CHECK ("amountDue" >= 0),
  CONSTRAINT "billing_periods_currency_format" CHECK (char_length("currency") = 3 AND "currency" = upper("currency"))
);

CREATE UNIQUE INDEX "billing_periods_subscriptionId_periodStart_periodEnd_key"
  ON "billing_periods"("subscriptionId", "periodStart", "periodEnd");
CREATE INDEX "billing_periods_farmId_periodStart_idx"
  ON "billing_periods"("farmId", "periodStart");
CREATE INDEX "billing_periods_status_periodEnd_idx"
  ON "billing_periods"("status", "periodEnd");

CREATE TABLE "invoices" (
  "id" UUID NOT NULL,
  "invoiceNumber" TEXT NOT NULL,
  "subscriptionId" UUID NOT NULL,
  "farmId" UUID NOT NULL,
  "billingPeriodId" UUID,
  "status" "InvoiceStatus" NOT NULL DEFAULT 'ISSUED',
  "currency" VARCHAR(3) NOT NULL,
  "totalAmount" DECIMAL(14,2) NOT NULL,
  "amountPaid" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "amountRefunded" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "issuedAt" TIMESTAMP(3),
  "dueAt" TIMESTAMP(3) NOT NULL,
  "paidAt" TIMESTAMP(3),
  "voidedAt" TIMESTAMP(3),
  "createdByAdminId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "invoices_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "invoices_total_nonneg" CHECK ("totalAmount" >= 0),
  CONSTRAINT "invoices_paid_nonneg" CHECK ("amountPaid" >= 0),
  CONSTRAINT "invoices_refunded_nonneg" CHECK ("amountRefunded" >= 0),
  CONSTRAINT "invoices_paid_within_total" CHECK ("amountPaid" <= "totalAmount"),
  CONSTRAINT "invoices_refunded_within_paid" CHECK ("amountRefunded" <= "amountPaid"),
  CONSTRAINT "invoices_currency_format" CHECK (char_length("currency") = 3 AND "currency" = upper("currency")),
  CONSTRAINT "invoices_paid_status_consistent" CHECK ("status" <> 'PAID' OR "amountPaid" >= "totalAmount")
);

CREATE UNIQUE INDEX "invoices_invoiceNumber_key" ON "invoices"("invoiceNumber");
CREATE UNIQUE INDEX "invoices_billingPeriodId_key" ON "invoices"("billingPeriodId");
CREATE INDEX "invoices_farmId_status_dueAt_idx" ON "invoices"("farmId", "status", "dueAt");
CREATE INDEX "invoices_subscriptionId_issuedAt_idx" ON "invoices"("subscriptionId", "issuedAt");
CREATE INDEX "invoices_status_dueAt_idx" ON "invoices"("status", "dueAt");

-- 6. Payment attempts and verified payment ledger.
CREATE TABLE "payment_attempts" (
  "id" UUID NOT NULL,
  "invoiceId" UUID NOT NULL,
  "subscriptionId" UUID NOT NULL,
  "farmId" UUID NOT NULL,
  "attemptNumber" INTEGER NOT NULL,
  "provider" VARCHAR(40) NOT NULL,
  "providerReference" VARCHAR(160),
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "status" "PaymentAttemptStatus" NOT NULL DEFAULT 'INITIATED',
  "failureCode" VARCHAR(80),
  "failureMessage" VARCHAR(300),
  "requestedByAdminId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "payment_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_attempts_attempt_positive" CHECK ("attemptNumber" > 0),
  CONSTRAINT "payment_attempts_amount_positive" CHECK ("amount" > 0),
  CONSTRAINT "payment_attempts_currency_format" CHECK (char_length("currency") = 3 AND "currency" = upper("currency"))
);

CREATE UNIQUE INDEX "payment_attempts_invoiceId_attemptNumber_key"
  ON "payment_attempts"("invoiceId", "attemptNumber");
CREATE INDEX "payment_attempts_invoiceId_status_idx"
  ON "payment_attempts"("invoiceId", "status");
CREATE INDEX "payment_attempts_farmId_createdAt_idx"
  ON "payment_attempts"("farmId", "createdAt");
CREATE INDEX "payment_attempts_provider_providerReference_idx"
  ON "payment_attempts"("provider", "providerReference");

CREATE TABLE "billing_payments" (
  "id" UUID NOT NULL,
  "invoiceId" UUID NOT NULL,
  "subscriptionId" UUID NOT NULL,
  "farmId" UUID NOT NULL,
  "paymentAttemptId" UUID,
  "provider" VARCHAR(40) NOT NULL,
  "providerTransactionId" VARCHAR(160) NOT NULL,
  "providerReference" VARCHAR(160),
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "evidenceType" "BillingEvidenceType" NOT NULL,
  "evidenceReference" VARCHAR(200) NOT NULL,
  "paidAt" TIMESTAMP(3) NOT NULL,
  "verifiedAt" TIMESTAMP(3) NOT NULL,
  "verifiedByAdminId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "billing_payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "billing_payments_amount_positive" CHECK ("amount" > 0),
  CONSTRAINT "billing_payments_currency_format" CHECK (char_length("currency") = 3 AND "currency" = upper("currency")),
  CONSTRAINT "billing_payments_verification_evidence" CHECK ("evidenceType" = 'PROVIDER_EVENT' OR "verifiedByAdminId" IS NOT NULL)
);

CREATE UNIQUE INDEX "billing_payments_provider_providerTransactionId_key"
  ON "billing_payments"("provider", "providerTransactionId");
CREATE UNIQUE INDEX "billing_payments_paymentAttemptId_key"
  ON "billing_payments"("paymentAttemptId");
CREATE INDEX "billing_payments_invoiceId_paidAt_idx"
  ON "billing_payments"("invoiceId", "paidAt");
CREATE INDEX "billing_payments_farmId_paidAt_idx"
  ON "billing_payments"("farmId", "paidAt");

-- 7. Refund requests with four-eyes review separation.
CREATE TABLE "refund_requests" (
  "id" UUID NOT NULL,
  "invoiceId" UUID NOT NULL,
  "billingPaymentId" UUID NOT NULL,
  "subscriptionId" UUID NOT NULL,
  "farmId" UUID NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
  "requestedByAdminId" UUID NOT NULL,
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedByAdminId" UUID,
  "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "executedByAdminId" UUID,
  "executedAt" TIMESTAMP(3),
  "providerRefundReference" VARCHAR(160),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "refund_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "refund_requests_amount_positive" CHECK ("amount" > 0),
  CONSTRAINT "refund_requests_currency_format" CHECK (char_length("currency") = 3 AND "currency" = upper("currency")),
  CONSTRAINT "refund_requests_review_separation" CHECK (
    "status" = 'PENDING' OR (
      "reviewedByAdminId" IS NOT NULL AND
      "reviewedAt" IS NOT NULL AND
      "reviewedByAdminId" <> "requestedByAdminId"
    )
  ),
  CONSTRAINT "refund_requests_execution_evidence" CHECK (
    "status" <> 'EXECUTED' OR (
      "executedAt" IS NOT NULL AND
      "providerRefundReference" IS NOT NULL AND
      "executedByAdminId" IS NOT NULL
    )
  )
);

CREATE INDEX "refund_requests_status_createdAt_idx"
  ON "refund_requests"("status", "createdAt");
CREATE INDEX "refund_requests_invoiceId_status_idx"
  ON "refund_requests"("invoiceId", "status");
CREATE INDEX "refund_requests_billingPaymentId_status_idx"
  ON "refund_requests"("billingPaymentId", "status");
CREATE INDEX "refund_requests_providerRefundReference_idx"
  ON "refund_requests"("providerRefundReference");
CREATE UNIQUE INDEX "refund_requests_executed_provider_reference_key"
  ON "refund_requests"("providerRefundReference")
  WHERE "status" = 'EXECUTED' AND "providerRefundReference" IS NOT NULL;

-- 8. Provider event import and reconciliation state.
CREATE TABLE "billing_provider_events" (
  "id" UUID NOT NULL,
  "provider" VARCHAR(40) NOT NULL,
  "providerTransactionId" VARCHAR(160) NOT NULL,
  "eventType" VARCHAR(40) NOT NULL,
  "providerReference" VARCHAR(160),
  "invoiceNumber" VARCHAR(80),
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL,
  "payloadHash" VARCHAR(64) NOT NULL,
  "evidenceReference" VARCHAR(200) NOT NULL,
  "status" "ProviderEventStatus" NOT NULL DEFAULT 'UNPROCESSED',
  "matchedPaymentId" UUID,
  "matchedRefundId" UUID,
  "matchedAttemptId" UUID,
  "resolutionNote" TEXT,
  "processedByAdminId" UUID,
  "processedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "billing_provider_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "billing_provider_events_amount_positive" CHECK ("amount" > 0),
  CONSTRAINT "billing_provider_events_currency_format" CHECK (char_length("currency") = 3 AND "currency" = upper("currency")),
  CONSTRAINT "billing_provider_events_matched_reference" CHECK (
    "status" <> 'MATCHED' OR (
      (CASE WHEN "matchedPaymentId" IS NOT NULL THEN 1 ELSE 0 END +
       CASE WHEN "matchedRefundId" IS NOT NULL THEN 1 ELSE 0 END +
       CASE WHEN "matchedAttemptId" IS NOT NULL THEN 1 ELSE 0 END) = 1
    )
  )
);

CREATE UNIQUE INDEX "billing_provider_events_provider_providerTransactionId_eventType_key"
  ON "billing_provider_events"("provider", "providerTransactionId", "eventType");
CREATE INDEX "billing_provider_events_status_createdAt_idx"
  ON "billing_provider_events"("status", "createdAt");
CREATE INDEX "billing_provider_events_provider_providerTransactionId_idx"
  ON "billing_provider_events"("provider", "providerTransactionId");

-- 9. Foreign keys.
ALTER TABLE "billing_plan_prices"
  ADD CONSTRAINT "billing_plan_prices_planId_fkey"
  FOREIGN KEY ("planId") REFERENCES "billing_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "billing_plan_prices"
  ADD CONSTRAINT "billing_plan_prices_createdByAdminId_fkey"
  FOREIGN KEY ("createdByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "subscription_events"
  ADD CONSTRAINT "subscription_events_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_events"
  ADD CONSTRAINT "subscription_events_farmId_fkey"
  FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_events"
  ADD CONSTRAINT "subscription_events_actorAdminId_fkey"
  FOREIGN KEY ("actorAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "billing_periods"
  ADD CONSTRAINT "billing_periods_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "billing_periods"
  ADD CONSTRAINT "billing_periods_farmId_fkey"
  FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "invoices"
  ADD CONSTRAINT "invoices_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "invoices"
  ADD CONSTRAINT "invoices_farmId_fkey"
  FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "invoices"
  ADD CONSTRAINT "invoices_billingPeriodId_fkey"
  FOREIGN KEY ("billingPeriodId") REFERENCES "billing_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "invoices"
  ADD CONSTRAINT "invoices_createdByAdminId_fkey"
  FOREIGN KEY ("createdByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "payment_attempts"
  ADD CONSTRAINT "payment_attempts_invoiceId_fkey"
  FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_attempts"
  ADD CONSTRAINT "payment_attempts_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_attempts"
  ADD CONSTRAINT "payment_attempts_farmId_fkey"
  FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_attempts"
  ADD CONSTRAINT "payment_attempts_requestedByAdminId_fkey"
  FOREIGN KEY ("requestedByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "billing_payments"
  ADD CONSTRAINT "billing_payments_invoiceId_fkey"
  FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "billing_payments"
  ADD CONSTRAINT "billing_payments_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "billing_payments"
  ADD CONSTRAINT "billing_payments_farmId_fkey"
  FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "billing_payments"
  ADD CONSTRAINT "billing_payments_paymentAttemptId_fkey"
  FOREIGN KEY ("paymentAttemptId") REFERENCES "payment_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "billing_payments"
  ADD CONSTRAINT "billing_payments_verifiedByAdminId_fkey"
  FOREIGN KEY ("verifiedByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "refund_requests"
  ADD CONSTRAINT "refund_requests_invoiceId_fkey"
  FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refund_requests"
  ADD CONSTRAINT "refund_requests_billingPaymentId_fkey"
  FOREIGN KEY ("billingPaymentId") REFERENCES "billing_payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refund_requests"
  ADD CONSTRAINT "refund_requests_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refund_requests"
  ADD CONSTRAINT "refund_requests_farmId_fkey"
  FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refund_requests"
  ADD CONSTRAINT "refund_requests_requestedByAdminId_fkey"
  FOREIGN KEY ("requestedByAdminId") REFERENCES "admin_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refund_requests"
  ADD CONSTRAINT "refund_requests_reviewedByAdminId_fkey"
  FOREIGN KEY ("reviewedByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "refund_requests"
  ADD CONSTRAINT "refund_requests_executedByAdminId_fkey"
  FOREIGN KEY ("executedByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "billing_provider_events"
  ADD CONSTRAINT "billing_provider_events_matchedPaymentId_fkey"
  FOREIGN KEY ("matchedPaymentId") REFERENCES "billing_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "billing_provider_events"
  ADD CONSTRAINT "billing_provider_events_matchedRefundId_fkey"
  FOREIGN KEY ("matchedRefundId") REFERENCES "refund_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "billing_provider_events"
  ADD CONSTRAINT "billing_provider_events_matchedAttemptId_fkey"
  FOREIGN KEY ("matchedAttemptId") REFERENCES "payment_attempts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "billing_provider_events"
  ADD CONSTRAINT "billing_provider_events_processedByAdminId_fkey"
  FOREIGN KEY ("processedByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 10. Immutable append-only ledgers.
DROP TRIGGER IF EXISTS trg_subscription_events_immutable ON "subscription_events";
CREATE TRIGGER trg_subscription_events_immutable
  BEFORE UPDATE OR DELETE ON "subscription_events"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_prevent_audit_mutation();

DROP TRIGGER IF EXISTS trg_billing_payments_immutable ON "billing_payments";
CREATE TRIGGER trg_billing_payments_immutable
  BEFORE UPDATE OR DELETE ON "billing_payments"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_prevent_audit_mutation();

-- 11. Seed the plan catalog without inventing prices or entitlements.
INSERT INTO "billing_plans" ("id", "code", "name", "description", "isActive", "entitlements", "createdAt", "updatedAt")
VALUES
  (gen_random_uuid(), 'FREE', 'Free', 'Free platform plan', true, '{}'::jsonb, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'TRIAL', 'Trial', 'Time-limited trial plan', true, '{}'::jsonb, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'STANDARD', 'Standard', 'Standard platform plan', true, '{}'::jsonb, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'PRO', 'Pro', 'Professional platform plan', true, '{}'::jsonb, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'TEAM', 'Team', 'Team platform plan', true, '{}'::jsonb, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

-- 12. Backfill initial event history for pre-existing subscriptions.
INSERT INTO "subscription_events" (
  "id", "subscriptionId", "farmId", "eventType", "toPlan", "toStatus",
  "toAmount", "currency", "reason", "createdAt"
)
SELECT
  gen_random_uuid(), s."id", s."farmId", 'INITIALIZED', s."plan", s."status",
  s."monthlyPriceBdt", s."currency",
  'AB-07 migration backfill from existing subscription state', s."createdAt"
FROM "subscriptions" s;
