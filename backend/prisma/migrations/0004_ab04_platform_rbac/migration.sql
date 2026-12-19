-- AB-04: Platform RBAC support-grant lifecycle and actor-separation controls

CREATE TYPE "SupportAccessGrantStatus" AS ENUM (
  'PENDING',
  'APPROVED',
  'REVOKED',
  'EXPIRED'
);

ALTER TABLE "support_access_grants"
  DROP CONSTRAINT "support_access_grants_grantedByAdminId_fkey";

ALTER TABLE "support_access_grants"
  RENAME COLUMN "grantedByAdminId" TO "requestedByAdminId";

ALTER TABLE "support_access_grants"
  ADD COLUMN "status" "SupportAccessGrantStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "approvedByAdminId" UUID,
  ADD COLUMN "revokedByAdminId" UUID,
  ADD COLUMN "approvedAt" TIMESTAMP(3),
  ADD COLUMN "approvalReason" TEXT,
  ADD COLUMN "revocationReason" TEXT,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Legacy grants were created before ticket binding and independent approval
-- existed. Invalidate them so they cannot authorize access after deployment.
UPDATE "support_access_grants"
SET
  "status" = 'REVOKED',
  "revokedAt" = COALESCE("revokedAt", CURRENT_TIMESTAMP),
  "revocationReason" = COALESCE(
    "revocationReason",
    'AB-04 migration: legacy grant invalidated; re-request with a bound ticket and independent approval'
  ),
  "updatedAt" = CURRENT_TIMESTAMP;

ALTER TABLE "support_access_grants"
  ADD CONSTRAINT "support_access_grants_requestedByAdminId_fkey"
  FOREIGN KEY ("requestedByAdminId") REFERENCES "admin_accounts"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "support_access_grants"
  ADD CONSTRAINT "support_access_grants_approvedByAdminId_fkey"
  FOREIGN KEY ("approvedByAdminId") REFERENCES "admin_accounts"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "support_access_grants"
  ADD CONSTRAINT "support_access_grants_revokedByAdminId_fkey"
  FOREIGN KEY ("revokedByAdminId") REFERENCES "admin_accounts"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "support_access_grants_adminId_farmId_status_expiresAt_idx"
  ON "support_access_grants"("adminId", "farmId", "status", "expiresAt");

CREATE INDEX "support_access_grants_farmId_status_idx"
  ON "support_access_grants"("farmId", "status");

-- Approved grants must be ticket-bound, reviewed by an independent actor,
-- targeted at a different administrator, and have a future expiry.
ALTER TABLE "support_access_grants"
  ADD CONSTRAINT "support_access_grants_approved_separation_check"
  CHECK (
    "status" <> 'APPROVED' OR (
      "ticketId" IS NOT NULL AND
      "approvedAt" IS NOT NULL AND
      "approvedByAdminId" IS NOT NULL AND
      "revokedAt" IS NULL AND
      "requestedByAdminId" <> "adminId" AND
      "approvedByAdminId" <> "requestedByAdminId" AND
      "approvedByAdminId" <> "adminId" AND
      "expiresAt" > "createdAt"
    )
  );

ALTER TABLE "support_access_grants"
  ADD CONSTRAINT "support_access_grants_revoked_timestamp_check"
  CHECK ("status" <> 'REVOKED' OR "revokedAt" IS NOT NULL);
