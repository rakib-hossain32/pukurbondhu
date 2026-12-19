-- AB-06: append-only platform verification evidence for users and farms.
-- No columns are added to User or Farm and no new farm lifecycle status is introduced.

CREATE TYPE "PlatformVerificationTarget" AS ENUM ('USER', 'FARM');
CREATE TYPE "PlatformVerificationDecision" AS ENUM ('VERIFIED', 'REJECTED');

CREATE TABLE "platform_verification_records" (
  "id" UUID NOT NULL,
  "targetType" "PlatformVerificationTarget" NOT NULL,
  "targetId" UUID NOT NULL,
  "decision" "PlatformVerificationDecision" NOT NULL,
  "evidenceReference" VARCHAR(500) NOT NULL,
  "reason" VARCHAR(400) NOT NULL,
  "verifiedByAdminId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "platform_verification_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_verification_records_evidence_check"
    CHECK (char_length(trim("evidenceReference")) BETWEEN 3 AND 500),
  CONSTRAINT "platform_verification_records_reason_check"
    CHECK (char_length(trim("reason")) BETWEEN 5 AND 400)
);

CREATE INDEX "platform_verification_records_targetType_targetId_createdAt_idx"
  ON "platform_verification_records"("targetType", "targetId", "createdAt");

CREATE INDEX "platform_verification_records_decision_createdAt_idx"
  ON "platform_verification_records"("decision", "createdAt");

ALTER TABLE "platform_verification_records"
  ADD CONSTRAINT "platform_verification_records_verifiedByAdminId_fkey"
  FOREIGN KEY ("verifiedByAdminId") REFERENCES "admin_accounts"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Verification evidence is append-only. Reuse the immutable-ledger trigger
-- function installed by migration 0002.
DROP TRIGGER IF EXISTS trg_platform_verification_records_immutable ON "platform_verification_records";
CREATE TRIGGER trg_platform_verification_records_immutable
  BEFORE UPDATE OR DELETE ON "platform_verification_records"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_prevent_audit_mutation();
