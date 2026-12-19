-- AB-11: additive database integrity, tenant defense-in-depth and retention indexes.
-- Forward-only migration. No existing rows are deleted or rewritten.

-- 1. Indexes justified by measured repository query patterns.
CREATE INDEX "farm_members_phone_inviteStatus_userId_idx"
  ON "farm_members"("phone", "inviteStatus", "userId");
CREATE INDEX "member_pond_scope_pondId_idx"
  ON "member_pond_scope"("pondId");
CREATE INDEX "fish_transfers_fromCycleId_idx"
  ON "fish_transfers"("fromCycleId");
CREATE INDEX "fish_transfers_toCycleId_idx"
  ON "fish_transfers"("toCycleId");
CREATE INDEX "notifications_campaignId_userId_idx"
  ON "notifications"("campaignId", "userId");
CREATE INDEX "audit_events_farmId_createdAt_idx"
  ON "audit_events"("farmId", "createdAt");
CREATE INDEX "subscriptions_updatedAt_idx"
  ON "subscriptions"("updatedAt");
CREATE INDEX "admin_accounts_createdAt_idx"
  ON "admin_accounts"("createdAt");
CREATE INDEX "admin_audit_logs_requestId_idx"
  ON "admin_audit_logs"("requestId");
CREATE INDEX "admin_audit_logs_result_createdAt_idx"
  ON "admin_audit_logs"("result", "createdAt");
CREATE INDEX "notification_deliveries_channel_status_nextAttemptAt_idx"
  ON "notification_deliveries"("channel", "status", "nextAttemptAt");
CREATE INDEX "invoices_farmId_createdAt_idx"
  ON "invoices"("farmId", "createdAt");
CREATE INDEX "refund_requests_farmId_createdAt_idx"
  ON "refund_requests"("farmId", "createdAt");
CREATE INDEX "user_sessions_expiresAt_idx"
  ON "user_sessions"("expiresAt");
CREATE INDEX "admin_sessions_expiresAt_idx"
  ON "admin_sessions"("expiresAt");
CREATE INDEX "otp_challenges_expiresAt_idx"
  ON "otp_challenges"("expiresAt");

-- 2. Business invariant: at most one ACTIVE culture cycle per pond.
-- Closed and archived cycles remain unbounded. This partial unique index is
-- intentionally migration-managed because Prisma schema syntax has no partial index.
CREATE UNIQUE INDEX "culture_cycles_one_active_per_pond_key"
  ON "culture_cycles"("pondId")
  WHERE "status" = 'ACTIVE';

-- 3. Safe non-negative financial checks. NOT VALID avoids a blocking scan of
-- legacy data while still rejecting every new invalid write immediately.
ALTER TABLE "subscriptions"
  ADD CONSTRAINT "subscriptions_monthly_price_nonneg"
  CHECK ("monthlyPriceBdt" >= 0) NOT VALID;

-- 4. Farm-domain tenant consistency triggers.
-- Each trigger validates cross-table tenant references at write time using
-- to_jsonb(NEW), which keeps the function compatible with PGlite and PostgreSQL.
CREATE OR REPLACE FUNCTION pukurbondhu_enforce_farm_tenant_consistency()
RETURNS trigger AS $$
DECLARE
  v_new jsonb;
  v_farm_id uuid;
  v_pond_id uuid;
  v_cycle_id uuid;
  v_member_id uuid;
  v_harvest_id uuid;
  v_sale_id uuid;
  v_ticket_id uuid;
BEGIN
  v_new := to_jsonb(NEW);
  v_farm_id := NULLIF(v_new->>'farmId', '')::uuid;
  v_pond_id := NULLIF(v_new->>'pondId', '')::uuid;
  v_cycle_id := NULLIF(v_new->>'cycleId', '')::uuid;

  IF TG_TABLE_NAME = 'member_pond_scope' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM "farm_members" fm
      JOIN "ponds" p ON p."id" = NULLIF(v_new->>'pondId', '')::uuid
      WHERE fm."id" = NULLIF(v_new->>'memberId', '')::uuid
        AND fm."farmId" = p."farmId"
    ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: member pond scope crosses farms', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME = 'culture_cycles' THEN
    IF v_farm_id IS NULL
       OR v_pond_id IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM "ponds" p
         WHERE p."id" = v_pond_id AND p."farmId" = v_farm_id
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: pond must belong to farm', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

    v_member_id := NULLIF(v_new->>'responsibleMemberId', '')::uuid;
    IF v_member_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM "farm_members" fm
      WHERE fm."id" = v_member_id AND fm."farmId" = v_farm_id
    ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: responsible member must belong to farm', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME IN (
    'stocking_events',
    'feed_logs',
    'mortality_logs',
    'growth_samples',
    'harvests'
  ) THEN
    IF v_farm_id IS NULL
       OR v_pond_id IS NULL
       OR v_cycle_id IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM "ponds" p
         WHERE p."id" = v_pond_id AND p."farmId" = v_farm_id
       )
       OR NOT EXISTS (
         SELECT 1 FROM "culture_cycles" c
         WHERE c."id" = v_cycle_id
           AND c."farmId" = v_farm_id
           AND c."pondId" = v_pond_id
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: farm, pond and cycle must agree', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME = 'water_quality_logs' THEN
    IF v_farm_id IS NULL
       OR v_pond_id IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM "ponds" p
         WHERE p."id" = v_pond_id AND p."farmId" = v_farm_id
       )
       OR (
         v_cycle_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM "culture_cycles" c
           WHERE c."id" = v_cycle_id
             AND c."farmId" = v_farm_id
             AND c."pondId" = v_pond_id
         )
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: farm, pond and optional cycle must agree', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME = 'fish_transfers' THEN
    IF v_farm_id IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM "ponds" p
         WHERE p."id" = NULLIF(v_new->>'fromPondId', '')::uuid
           AND p."farmId" = v_farm_id
       )
       OR NOT EXISTS (
         SELECT 1 FROM "ponds" p
         WHERE p."id" = NULLIF(v_new->>'toPondId', '')::uuid
           AND p."farmId" = v_farm_id
       )
       OR NOT EXISTS (
         SELECT 1 FROM "culture_cycles" c
         WHERE c."id" = NULLIF(v_new->>'fromCycleId', '')::uuid
           AND c."farmId" = v_farm_id
           AND c."pondId" = NULLIF(v_new->>'fromPondId', '')::uuid
       )
       OR NOT EXISTS (
         SELECT 1 FROM "culture_cycles" c
         WHERE c."id" = NULLIF(v_new->>'toCycleId', '')::uuid
           AND c."farmId" = v_farm_id
           AND c."pondId" = NULLIF(v_new->>'toPondId', '')::uuid
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: transfer ponds and cycles must agree', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME = 'expenses' THEN
    IF v_farm_id IS NULL
       OR (
         v_pond_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM "ponds" p
           WHERE p."id" = v_pond_id AND p."farmId" = v_farm_id
         )
       )
       OR (
         v_cycle_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM "culture_cycles" c
           WHERE c."id" = v_cycle_id
             AND c."farmId" = v_farm_id
             AND (v_pond_id IS NULL OR c."pondId" = v_pond_id)
         )
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: expense tenant references must agree', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME = 'sales' THEN
    v_harvest_id := NULLIF(v_new->>'harvestId', '')::uuid;
    IF v_farm_id IS NULL
       OR (
         v_pond_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM "ponds" p
           WHERE p."id" = v_pond_id AND p."farmId" = v_farm_id
         )
       )
       OR (
         v_cycle_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM "culture_cycles" c
           WHERE c."id" = v_cycle_id
             AND c."farmId" = v_farm_id
             AND (v_pond_id IS NULL OR c."pondId" = v_pond_id)
         )
       )
       OR (
         v_harvest_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM "harvests" h
           WHERE h."id" = v_harvest_id
             AND h."farmId" = v_farm_id
             AND (v_pond_id IS NULL OR h."pondId" = v_pond_id)
             AND (v_cycle_id IS NULL OR h."cycleId" = v_cycle_id)
         )
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: sale tenant references must agree', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME = 'payments' THEN
    v_sale_id := NULLIF(v_new->>'saleId', '')::uuid;
    IF v_farm_id IS NULL
       OR v_sale_id IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM "sales" s
         WHERE s."id" = v_sale_id AND s."farmId" = v_farm_id
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: payment sale must belong to farm', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME = 'tasks' THEN
    v_member_id := NULLIF(v_new->>'assigneeMemberId', '')::uuid;
    IF v_farm_id IS NULL
       OR (
         v_pond_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM "ponds" p
           WHERE p."id" = v_pond_id AND p."farmId" = v_farm_id
         )
       )
       OR (
         v_member_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM "farm_members" fm
           WHERE fm."id" = v_member_id AND fm."farmId" = v_farm_id
         )
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: task tenant references must agree', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME = 'approvals' THEN
    v_member_id := NULLIF(v_new->>'requesterMemberId', '')::uuid;
    IF v_farm_id IS NULL
       OR (
         v_member_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM "farm_members" fm
           WHERE fm."id" = v_member_id AND fm."farmId" = v_farm_id
         )
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: approval requester must belong to farm', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME = 'support_access_grants' THEN
    v_ticket_id := NULLIF(v_new->>'ticketId', '')::uuid;
    IF v_farm_id IS NULL
       OR (
         v_ticket_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM "support_tickets" t
           WHERE t."id" = v_ticket_id AND t."farmId" = v_farm_id
         )
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: support ticket must belong to grant farm', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_member_pond_scope_tenant_consistency
  BEFORE INSERT OR UPDATE ON "member_pond_scope"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_culture_cycles_tenant_consistency
  BEFORE INSERT OR UPDATE ON "culture_cycles"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_stocking_events_tenant_consistency
  BEFORE INSERT OR UPDATE ON "stocking_events"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_fish_transfers_tenant_consistency
  BEFORE INSERT OR UPDATE ON "fish_transfers"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_feed_logs_tenant_consistency
  BEFORE INSERT OR UPDATE ON "feed_logs"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_water_quality_logs_tenant_consistency
  BEFORE INSERT OR UPDATE ON "water_quality_logs"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_mortality_logs_tenant_consistency
  BEFORE INSERT OR UPDATE ON "mortality_logs"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_growth_samples_tenant_consistency
  BEFORE INSERT OR UPDATE ON "growth_samples"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_expenses_tenant_consistency
  BEFORE INSERT OR UPDATE ON "expenses"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_harvests_tenant_consistency
  BEFORE INSERT OR UPDATE ON "harvests"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_sales_tenant_consistency
  BEFORE INSERT OR UPDATE ON "sales"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_payments_tenant_consistency
  BEFORE INSERT OR UPDATE ON "payments"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_tasks_tenant_consistency
  BEFORE INSERT OR UPDATE ON "tasks"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_approvals_tenant_consistency
  BEFORE INSERT OR UPDATE ON "approvals"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();
CREATE TRIGGER trg_support_access_grants_tenant_consistency
  BEFORE INSERT OR UPDATE ON "support_access_grants"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_farm_tenant_consistency();

-- 5. Platform billing tenant consistency triggers.
CREATE OR REPLACE FUNCTION pukurbondhu_enforce_billing_tenant_consistency()
RETURNS trigger AS $$
DECLARE
  v_new jsonb;
  v_farm_id uuid;
  v_subscription_id uuid;
  v_invoice_id uuid;
  v_billing_period_id uuid;
  v_payment_attempt_id uuid;
  v_billing_payment_id uuid;
BEGIN
  v_new := to_jsonb(NEW);
  v_farm_id := NULLIF(v_new->>'farmId', '')::uuid;
  v_subscription_id := NULLIF(v_new->>'subscriptionId', '')::uuid;
  v_invoice_id := NULLIF(v_new->>'invoiceId', '')::uuid;
  v_billing_period_id := NULLIF(v_new->>'billingPeriodId', '')::uuid;
  v_payment_attempt_id := NULLIF(v_new->>'paymentAttemptId', '')::uuid;
  v_billing_payment_id := NULLIF(v_new->>'billingPaymentId', '')::uuid;

  IF TG_TABLE_NAME IN ('subscription_events', 'billing_periods') THEN
    IF v_farm_id IS NULL
       OR v_subscription_id IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM "subscriptions" s
         WHERE s."id" = v_subscription_id AND s."farmId" = v_farm_id
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: subscription must belong to farm', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME = 'invoices' THEN
    IF v_farm_id IS NULL
       OR v_subscription_id IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM "subscriptions" s
         WHERE s."id" = v_subscription_id AND s."farmId" = v_farm_id
       )
       OR (
         v_billing_period_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM "billing_periods" bp
           WHERE bp."id" = v_billing_period_id
             AND bp."subscriptionId" = v_subscription_id
             AND bp."farmId" = v_farm_id
         )
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: invoice billing references must agree', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME = 'payment_attempts' THEN
    IF v_farm_id IS NULL
       OR v_subscription_id IS NULL
       OR v_invoice_id IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM "invoices" i
         WHERE i."id" = v_invoice_id
           AND i."subscriptionId" = v_subscription_id
           AND i."farmId" = v_farm_id
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: payment attempt invoice must agree', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME = 'billing_payments' THEN
    IF v_farm_id IS NULL
       OR v_subscription_id IS NULL
       OR v_invoice_id IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM "invoices" i
         WHERE i."id" = v_invoice_id
           AND i."subscriptionId" = v_subscription_id
           AND i."farmId" = v_farm_id
       )
       OR (
         v_payment_attempt_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM "payment_attempts" pa
           WHERE pa."id" = v_payment_attempt_id
             AND pa."invoiceId" = v_invoice_id
             AND pa."subscriptionId" = v_subscription_id
             AND pa."farmId" = v_farm_id
         )
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: billing payment references must agree', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

  ELSIF TG_TABLE_NAME = 'refund_requests' THEN
    IF v_farm_id IS NULL
       OR v_subscription_id IS NULL
       OR v_invoice_id IS NULL
       OR v_billing_payment_id IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM "invoices" i
         WHERE i."id" = v_invoice_id
           AND i."subscriptionId" = v_subscription_id
           AND i."farmId" = v_farm_id
       )
       OR NOT EXISTS (
         SELECT 1 FROM "billing_payments" bp
         WHERE bp."id" = v_billing_payment_id
           AND bp."invoiceId" = v_invoice_id
           AND bp."subscriptionId" = v_subscription_id
           AND bp."farmId" = v_farm_id
       ) THEN
      RAISE EXCEPTION 'Tenant consistency violation on %: refund billing references must agree', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_subscription_events_tenant_consistency
  BEFORE INSERT ON "subscription_events"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_billing_tenant_consistency();
CREATE TRIGGER trg_billing_periods_tenant_consistency
  BEFORE INSERT OR UPDATE ON "billing_periods"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_billing_tenant_consistency();
CREATE TRIGGER trg_invoices_tenant_consistency
  BEFORE INSERT OR UPDATE ON "invoices"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_billing_tenant_consistency();
CREATE TRIGGER trg_payment_attempts_tenant_consistency
  BEFORE INSERT OR UPDATE ON "payment_attempts"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_billing_tenant_consistency();
CREATE TRIGGER trg_billing_payments_tenant_consistency
  BEFORE INSERT ON "billing_payments"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_billing_tenant_consistency();
CREATE TRIGGER trg_refund_requests_tenant_consistency
  BEFORE INSERT OR UPDATE ON "refund_requests"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_enforce_billing_tenant_consistency();

-- 6. Immutable ledger truncate protection. Existing row-level triggers already
-- block UPDATE/DELETE; these statement-level triggers also block TRUNCATE.
CREATE OR REPLACE FUNCTION pukurbondhu_prevent_audit_truncate()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Audit ledger table "%" is append-only and cannot be truncated.', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_admin_audit_logs_no_truncate
  BEFORE TRUNCATE ON "admin_audit_logs"
  FOR EACH STATEMENT EXECUTE FUNCTION pukurbondhu_prevent_audit_truncate();
CREATE TRIGGER trg_audit_events_no_truncate
  BEFORE TRUNCATE ON "audit_events"
  FOR EACH STATEMENT EXECUTE FUNCTION pukurbondhu_prevent_audit_truncate();
CREATE TRIGGER trg_subscription_events_no_truncate
  BEFORE TRUNCATE ON "subscription_events"
  FOR EACH STATEMENT EXECUTE FUNCTION pukurbondhu_prevent_audit_truncate();
CREATE TRIGGER trg_billing_payments_no_truncate
  BEFORE TRUNCATE ON "billing_payments"
  FOR EACH STATEMENT EXECUTE FUNCTION pukurbondhu_prevent_audit_truncate();
CREATE TRIGGER trg_platform_verification_records_no_truncate
  BEFORE TRUNCATE ON "platform_verification_records"
  FOR EACH STATEMENT EXECUTE FUNCTION pukurbondhu_prevent_audit_truncate();
CREATE TRIGGER trg_content_revisions_no_truncate
  BEFORE TRUNCATE ON "content_revisions"
  FOR EACH STATEMENT EXECUTE FUNCTION pukurbondhu_prevent_audit_truncate();
