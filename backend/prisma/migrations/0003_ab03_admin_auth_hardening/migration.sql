-- AB-03: Admin authentication, MFA challenge binding, step-up and universal MFA policy

ALTER TABLE "admin_sessions"
  ADD COLUMN "mfaVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "stepUpVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "mfaFailedAttempts" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "admin_sessions"
  ADD CONSTRAINT "admin_sessions_mfa_failed_attempts_nonneg"
  CHECK ("mfaFailedAttempts" >= 0);

-- Every administrative role must complete MFA before accessing the console.
UPDATE "admin_roles"
SET "requiresMfa" = true, "updatedAt" = CURRENT_TIMESTAMP
WHERE "requiresMfa" = false;
