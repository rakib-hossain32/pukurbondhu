-- AB-08: content lifecycle governance, immutable revision history and durable
-- notification campaign delivery ledger. Additive migration; existing content
-- rows are backfilled to a lifecycle state that matches their publication flag.

CREATE TYPE "ContentLifecycleStatus" AS ENUM (
  'DRAFT',
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
  'PUBLISHED',
  'ARCHIVED'
);

CREATE TYPE "ContentEntityType" AS ENUM ('SPECIES', 'ANNOUNCEMENT');

ALTER TYPE "CampaignStatus" ADD VALUE 'PROCESSING';
ALTER TYPE "CampaignStatus" ADD VALUE 'PARTIAL_FAILED';

CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'PUSH');

CREATE TYPE "NotificationDeliveryStatus" AS ENUM (
  'PENDING',
  'PROCESSING',
  'DELIVERED',
  'RETRY_PENDING',
  'FAILED',
  'DEAD_LETTER',
  'NOT_CONFIGURED'
);

ALTER TABLE "species"
  ADD COLUMN "lifecycleState" "ContentLifecycleStatus" NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

UPDATE "species"
SET "lifecycleState" = CASE
  WHEN "status" = 'ARCHIVED' THEN 'ARCHIVED'::"ContentLifecycleStatus"
  WHEN "isPublished" THEN 'PUBLISHED'::"ContentLifecycleStatus"
  ELSE 'DRAFT'::"ContentLifecycleStatus"
END;

ALTER TABLE "species"
  ADD CONSTRAINT "species_version_positive" CHECK ("version" >= 1);

CREATE INDEX "species_lifecycleState_isPublished_status_idx"
  ON "species"("lifecycleState", "isPublished", "status");

ALTER TABLE "announcements"
  ADD COLUMN "lifecycleState" "ContentLifecycleStatus" NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

UPDATE "announcements"
SET "lifecycleState" = CASE
  WHEN "isPublished" THEN 'PUBLISHED'::"ContentLifecycleStatus"
  ELSE 'DRAFT'::"ContentLifecycleStatus"
END;

ALTER TABLE "announcements"
  ADD CONSTRAINT "announcements_version_positive" CHECK ("version" >= 1);

CREATE INDEX "announcements_lifecycleState_isPublished_idx"
  ON "announcements"("lifecycleState", "isPublished");

ALTER TABLE "notification_campaigns"
  ADD COLUMN "audienceCriteriaJson" JSONB,
  ADD COLUMN "audienceHash" TEXT,
  ADD COLUMN "audienceCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "audiencePreviewedAt" TIMESTAMP(3),
  ADD COLUMN "pushAttemptedAt" TIMESTAMP(3),
  ADD COLUMN "pushCompletedAt" TIMESTAMP(3),
  ADD COLUMN "pushLastError" TEXT;

ALTER TABLE "notification_campaigns"
  ADD CONSTRAINT "notification_campaigns_audience_count_nonneg"
    CHECK ("audienceCount" >= 0);

CREATE INDEX "notification_campaigns_audienceHash_idx"
  ON "notification_campaigns"("audienceHash");

CREATE TABLE "content_revisions" (
  "id" UUID NOT NULL,
  "contentType" "ContentEntityType" NOT NULL,
  "contentId" UUID NOT NULL,
  "version" INTEGER NOT NULL,
  "action" TEXT NOT NULL,
  "fromState" "ContentLifecycleStatus",
  "toState" "ContentLifecycleStatus" NOT NULL,
  "snapshotJson" JSONB NOT NULL,
  "changeNote" TEXT,
  "changedByAdminId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "content_revisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "content_revisions_version_positive" CHECK ("version" >= 1),
  CONSTRAINT "content_revisions_action_nonempty" CHECK (char_length(trim("action")) >= 3),
  CONSTRAINT "content_revisions_changeNote_length"
    CHECK ("changeNote" IS NULL OR char_length("changeNote") <= 500)
);

CREATE UNIQUE INDEX "content_revisions_contentType_contentId_version_key"
  ON "content_revisions"("contentType", "contentId", "version");

CREATE INDEX "content_revisions_contentType_contentId_createdAt_idx"
  ON "content_revisions"("contentType", "contentId", "createdAt");

ALTER TABLE "content_revisions"
  ADD CONSTRAINT "content_revisions_changedByAdminId_fkey"
  FOREIGN KEY ("changedByAdminId") REFERENCES "admin_accounts"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

DROP TRIGGER IF EXISTS trg_content_revisions_immutable ON "content_revisions";
CREATE TRIGGER trg_content_revisions_immutable
  BEFORE UPDATE OR DELETE ON "content_revisions"
  FOR EACH ROW EXECUTE FUNCTION pukurbondhu_prevent_audit_mutation();

CREATE TABLE "notification_deliveries" (
  "id" UUID NOT NULL,
  "campaignId" UUID NOT NULL,
  "userId" UUID,
  "notificationId" UUID,
  "channel" "NotificationChannel" NOT NULL,
  "status" "NotificationDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 5,
  "nextAttemptAt" TIMESTAMP(3),
  "lastAttemptAt" TIMESTAMP(3),
  "deliveredAt" TIMESTAMP(3),
  "provider" TEXT,
  "providerMessageId" TEXT,
  "providerStatusCode" INTEGER,
  "providerErrorCode" TEXT,
  "providerResponseJson" JSONB,
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "notification_deliveries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_deliveries_attempt_bounds"
    CHECK ("attemptCount" >= 0 AND "maxAttempts" >= 1 AND "attemptCount" <= "maxAttempts")
);

CREATE UNIQUE INDEX "notification_deliveries_campaignId_userId_channel_key"
  ON "notification_deliveries"("campaignId", "userId", "channel");

CREATE UNIQUE INDEX "notification_deliveries_notificationId_key"
  ON "notification_deliveries"("notificationId");

CREATE INDEX "notification_deliveries_campaignId_channel_status_idx"
  ON "notification_deliveries"("campaignId", "channel", "status");

CREATE INDEX "notification_deliveries_status_nextAttemptAt_idx"
  ON "notification_deliveries"("status", "nextAttemptAt");

CREATE INDEX "notification_deliveries_userId_idx"
  ON "notification_deliveries"("userId");

ALTER TABLE "notification_deliveries"
  ADD CONSTRAINT "notification_deliveries_campaignId_fkey"
  FOREIGN KEY ("campaignId") REFERENCES "notification_campaigns"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notification_deliveries"
  ADD CONSTRAINT "notification_deliveries_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "notification_deliveries"
  ADD CONSTRAINT "notification_deliveries_notificationId_fkey"
  FOREIGN KEY ("notificationId") REFERENCES "notifications"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
