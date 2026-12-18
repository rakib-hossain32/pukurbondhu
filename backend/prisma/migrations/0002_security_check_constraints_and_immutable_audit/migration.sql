-- Phase 12B PostgreSQL Data Integrity Constraints & Immutable Audit Enforcement

ALTER TABLE "ponds"
  ADD CONSTRAINT "ponds_area_value_positive" CHECK ("areaValue" > 0),
  ADD CONSTRAINT "ponds_area_decimal_positive" CHECK ("areaDecimal" > 0);

ALTER TABLE "stocking_events"
  ADD CONSTRAINT "stocking_events_count_positive" CHECK ("fingerlingCount" > 0),
  ADD CONSTRAINT "stocking_events_biomass_positive" CHECK ("initialBiomassKg" > 0),
  ADD CONSTRAINT "stocking_events_total_cost_nonneg" CHECK ("totalCost" >= 0);

ALTER TABLE "feed_purchases"
  ADD CONSTRAINT "feed_purchases_qty_positive" CHECK ("quantityKg" > 0),
  ADD CONSTRAINT "feed_purchases_unit_cost_nonneg" CHECK ("unitCost" >= 0),
  ADD CONSTRAINT "feed_purchases_total_cost_nonneg" CHECK ("totalCost" >= 0);

ALTER TABLE "feed_logs"
  ADD CONSTRAINT "feed_logs_qty_positive" CHECK ("quantityKg" > 0),
  ADD CONSTRAINT "feed_logs_cost_nonneg" CHECK ("costSnapshot" >= 0);

ALTER TABLE "expenses"
  ADD CONSTRAINT "expenses_amount_positive" CHECK ("amount" > 0);

ALTER TABLE "harvests"
  ADD CONSTRAINT "harvests_weight_positive" CHECK ("totalWeightKg" > 0),
  ADD CONSTRAINT "harvests_count_positive" CHECK ("fishCount" > 0),
  ADD CONSTRAINT "harvests_gross_nonneg" CHECK ("grossTotal" >= 0);

ALTER TABLE "sales"
  ADD CONSTRAINT "sales_weight_positive" CHECK ("weightKg" > 0),
  ADD CONSTRAINT "sales_net_total_nonneg" CHECK ("netTotal" >= 0),
  ADD CONSTRAINT "sales_received_nonneg" CHECK ("receivedAmount" >= 0),
  ADD CONSTRAINT "sales_due_nonneg" CHECK ("dueAmount" >= 0);

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_amount_positive" CHECK ("amount" > 0);

ALTER TABLE "feature_flags"
  ADD CONSTRAINT "feature_flags_rollout_bounds" CHECK ("rolloutPercent" >= 0 AND "rolloutPercent" <= 100);

ALTER TABLE "support_tickets"
  ADD CONSTRAINT "support_tickets_csat_bounds" CHECK ("csatScore" IS NULL OR ("csatScore" >= 1 AND "csatScore" <= 5));

-- Immutable Audit Ledger Triggers (Blocks UPDATE & DELETE at PostgreSQL engine level)
CREATE OR REPLACE FUNCTION pukurbondhu_prevent_audit_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Audit ledger table "%" is append-only and cannot be modified or deleted.', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_admin_audit_logs_immutable ON "admin_audit_logs";
CREATE TRIGGER trg_admin_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON "admin_audit_logs"
  FOR EACH ROW
  EXECUTE FUNCTION pukurbondhu_prevent_audit_mutation();

DROP TRIGGER IF EXISTS trg_audit_events_immutable ON "audit_events";
CREATE TRIGGER trg_audit_events_immutable
  BEFORE UPDATE OR DELETE ON "audit_events"
  FOR EACH ROW
  EXECUTE FUNCTION pukurbondhu_prevent_audit_mutation();
