-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "FarmRole" AS ENUM ('OWNER', 'MANAGER', 'WORKER', 'ACCOUNTANT');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETION_PENDING', 'DELETED');

-- CreateEnum
CREATE TYPE "EntityStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "InviteStatus" AS ENUM ('ACCEPTED', 'PENDING', 'REVOKED');

-- CreateEnum
CREATE TYPE "CultureCycleStatus" AS ENUM ('ACTIVE', 'CLOSED');

-- CreateEnum
CREATE TYPE "AreaUnit" AS ENUM ('DECIMAL', 'ACRE', 'HECTARE', 'BIGHA');

-- CreateEnum
CREATE TYPE "WeightUnit" AS ENUM ('G', 'KG');

-- CreateEnum
CREATE TYPE "SpeciesCategory" AS ENUM ('CARP', 'CATFISH', 'TILAPIA', 'SMALL_INDIGENOUS', 'OTHER');

-- CreateEnum
CREATE TYPE "InventoryMovementType" AS ENUM ('OPENING', 'PURCHASE', 'RETURN', 'TRANSFER_IN', 'CONSUMPTION', 'SPOILAGE', 'TRANSFER_OUT', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PAID', 'PARTIAL', 'DUE');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'BKASH', 'NAGAD', 'BANK', 'OTHER');

-- CreateEnum
CREATE TYPE "HarvestType" AS ENUM ('PARTIAL', 'FINAL');

-- CreateEnum
CREATE TYPE "FeedingSession" AS ENUM ('MORNING', 'NOON', 'AFTERNOON', 'EVENING');

-- CreateEnum
CREATE TYPE "WaterFlagStatus" AS ENUM ('NORMAL', 'WARNING', 'CRITICAL');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "SyncOpType" AS ENUM ('CREATE', 'UPDATE', 'VOID', 'ARCHIVE', 'TRANSFER', 'CLOSE_CYCLE');

-- CreateEnum
CREATE TYPE "SyncOpStatus" AS ENUM ('APPLIED', 'FAILED', 'CONFLICT');

-- CreateEnum
CREATE TYPE "SubscriptionPlan" AS ENUM ('FREE', 'TRIAL', 'STANDARD', 'PRO', 'TEAM');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "AdminRoleCode" AS ENUM ('SUPER_ADMIN', 'OPERATIONS_ADMIN', 'SUPPORT_AGENT', 'CONTENT_MANAGER', 'FINANCE_ADMIN');

-- CreateEnum
CREATE TYPE "AdminAccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'LOCKED');

-- CreateEnum
CREATE TYPE "AuditResult" AS ENUM ('SUCCESS', 'DENIED', 'FAILURE');

-- CreateEnum
CREATE TYPE "SupportChannel" AS ENUM ('APP_CHAT', 'EMAIL', 'PHONE');

-- CreateEnum
CREATE TYPE "SupportPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'WAITING', 'IN_PROGRESS', 'SNOOZED', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "SupportSenderType" AS ENUM ('FARMER', 'ADMIN', 'SYSTEM');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'SENT', 'PARTIAL_NOT_CONFIGURED');

-- CreateEnum
CREATE TYPE "DeletionRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXECUTED');

-- CreateEnum
CREATE TYPE "BackupStatus" AS ENUM ('VERIFIED', 'FAILED', 'NOT_CONFIGURED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "displayNameBn" TEXT NOT NULL,
    "displayNameEn" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'bn',
    "activeRole" "FarmRole" NOT NULL DEFAULT 'OWNER',
    "isLocalOnly" BOOLEAN NOT NULL DEFAULT false,
    "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "suspendedReason" TEXT,
    "suspendedAt" TIMESTAMP(3),
    "lastActiveAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_challenges" (
    "id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'LOGIN',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "requestIpHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_sessions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "deviceId" TEXT NOT NULL,
    "refreshTokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farms" (
    "id" UUID NOT NULL,
    "ownerUserId" UUID NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "districtBn" TEXT NOT NULL,
    "upazilaBn" TEXT NOT NULL,
    "addressBn" TEXT NOT NULL DEFAULT '',
    "coordinates" TEXT,
    "farmTypeBn" TEXT NOT NULL DEFAULT 'বাণিজ্যিক মিশ্র চাষ',
    "currency" TEXT NOT NULL DEFAULT 'BDT',
    "status" "EntityStatus" NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "farms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm_members" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "userId" UUID,
    "nameBn" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "role" "FarmRole" NOT NULL,
    "inviteStatus" "InviteStatus" NOT NULL DEFAULT 'PENDING',
    "invitedByUserId" UUID,
    "status" "EntityStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "farm_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_pond_scope" (
    "memberId" UUID NOT NULL,
    "pondId" UUID NOT NULL,
    "canFeed" BOOLEAN NOT NULL DEFAULT true,
    "canWaterLog" BOOLEAN NOT NULL DEFAULT true,
    "canMortality" BOOLEAN NOT NULL DEFAULT true,
    "canCompleteTask" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_pond_scope_pkey" PRIMARY KEY ("memberId","pondId")
);

-- CreateTable
CREATE TABLE "species" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "scientificName" TEXT NOT NULL,
    "category" "SpeciesCategory" NOT NULL,
    "referencePhMin" DECIMAL(4,2),
    "referencePhMax" DECIMAL(4,2),
    "referenceDoMinMgL" DECIMAL(5,2),
    "advisoryNotesBn" TEXT NOT NULL DEFAULT '',
    "advisorySource" TEXT NOT NULL DEFAULT 'DoF Bangladesh Reference (Non-Diagnostic)',
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "status" "EntityStatus" NOT NULL DEFAULT 'ACTIVE',
    "updatedByAdminId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "species_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ponds" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "areaValue" DECIMAL(12,4) NOT NULL,
    "areaUnit" "AreaUnit" NOT NULL DEFAULT 'DECIMAL',
    "areaDecimal" DECIMAL(12,4) NOT NULL,
    "waterDepthFt" DECIMAL(8,2),
    "pondTypeBn" TEXT NOT NULL DEFAULT 'মাটির পুকুর',
    "cultureSystemBn" TEXT NOT NULL DEFAULT 'আধা-নিবিড়',
    "locationBn" TEXT NOT NULL DEFAULT '',
    "status" "EntityStatus" NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ponds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "culture_cycles" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "pondId" UUID NOT NULL,
    "nameBn" TEXT NOT NULL,
    "cultureMethodBn" TEXT NOT NULL,
    "speciesIds" TEXT[],
    "speciesBn" TEXT NOT NULL,
    "speciesEn" TEXT NOT NULL,
    "responsibleMemberId" UUID,
    "startDate" DATE NOT NULL,
    "expectedEndDate" DATE,
    "actualEndDate" DATE,
    "status" "CultureCycleStatus" NOT NULL DEFAULT 'ACTIVE',
    "notesBn" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "culture_cycles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stocking_events" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "pondId" UUID NOT NULL,
    "cycleId" UUID NOT NULL,
    "speciesId" UUID,
    "speciesBn" TEXT NOT NULL,
    "hatcheryBn" TEXT NOT NULL,
    "stockingDate" DATE NOT NULL,
    "fingerlingCount" INTEGER NOT NULL,
    "avgInitialWeight" DECIMAL(12,3) NOT NULL,
    "weightUnit" "WeightUnit" NOT NULL DEFAULT 'G',
    "avgInitialWeightG" DECIMAL(12,3) NOT NULL,
    "initialBiomassKg" DECIMAL(12,3) NOT NULL,
    "unitPrice" DECIMAL(14,2) NOT NULL,
    "totalCost" DECIMAL(14,2) NOT NULL,
    "notesBn" TEXT NOT NULL DEFAULT '',
    "createdByUserId" UUID NOT NULL,
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stocking_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fish_transfers" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "fromPondId" UUID NOT NULL,
    "toPondId" UUID NOT NULL,
    "fromCycleId" UUID NOT NULL,
    "toCycleId" UUID NOT NULL,
    "speciesBn" TEXT NOT NULL,
    "transferDate" DATE NOT NULL,
    "fishCount" INTEGER NOT NULL,
    "estimatedWeightKg" DECIMAL(12,3) NOT NULL,
    "actorUserId" UUID NOT NULL,
    "actorNameBn" TEXT NOT NULL,
    "notesBn" TEXT NOT NULL DEFAULT '',
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fish_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_products" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "nameBn" TEXT NOT NULL,
    "brandBn" TEXT NOT NULL,
    "feedTypeBn" TEXT NOT NULL,
    "categoryBn" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'kg',
    "openingKg" DECIMAL(12,3) NOT NULL,
    "purchasedKg" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "consumedKg" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "adjustedKg" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "remainingKg" DECIMAL(12,3) NOT NULL,
    "minAlertKg" DECIMAL(12,3) NOT NULL DEFAULT 50,
    "pricePerKg" DECIMAL(14,2) NOT NULL,
    "supplierBn" TEXT NOT NULL DEFAULT '',
    "status" "EntityStatus" NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feed_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_purchases" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "feedProductId" UUID NOT NULL,
    "supplierBn" TEXT NOT NULL,
    "purchaseDate" DATE NOT NULL,
    "quantityKg" DECIMAL(12,3) NOT NULL,
    "unitCost" DECIMAL(14,2) NOT NULL,
    "totalCost" DECIMAL(14,2) NOT NULL,
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'PAID',
    "notesBn" TEXT NOT NULL DEFAULT '',
    "createdByUserId" UUID NOT NULL,
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_logs" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "pondId" UUID NOT NULL,
    "cycleId" UUID NOT NULL,
    "feedProductId" UUID NOT NULL,
    "feedNameSnapshotBn" TEXT NOT NULL,
    "feedBrandSnapshotBn" TEXT NOT NULL,
    "feedCategorySnapshotBn" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "feedingSession" "FeedingSession" NOT NULL,
    "quantityKg" DECIMAL(12,3) NOT NULL,
    "costSnapshot" DECIMAL(14,2) NOT NULL,
    "recordedByUserId" UUID NOT NULL,
    "recordedByBn" TEXT NOT NULL,
    "overrideReasonBn" TEXT,
    "notesBn" TEXT NOT NULL DEFAULT '',
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_movements" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "feedProductId" UUID NOT NULL,
    "movementType" "InventoryMovementType" NOT NULL,
    "quantityDeltaKg" DECIMAL(12,3) NOT NULL,
    "unitCost" DECIMAL(14,2) NOT NULL,
    "referenceType" TEXT NOT NULL,
    "referenceId" UUID,
    "actorNameBn" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reasonBn" TEXT NOT NULL DEFAULT '',
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "water_quality_logs" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "pondId" UUID NOT NULL,
    "cycleId" UUID,
    "measuredAt" TIMESTAMP(3) NOT NULL,
    "ph" DECIMAL(5,2),
    "dissolvedOxygenMgL" DECIMAL(6,2),
    "tempCelsius" DECIMAL(5,2),
    "ammoniaMgL" DECIMAL(6,3),
    "alkalinityMgL" DECIMAL(7,2),
    "transparencyCm" DECIMAL(6,2),
    "methodBn" TEXT NOT NULL,
    "deviceBn" TEXT NOT NULL,
    "calibrated" BOOLEAN NOT NULL DEFAULT true,
    "flagStatus" "WaterFlagStatus" NOT NULL DEFAULT 'NORMAL',
    "notesBn" TEXT NOT NULL DEFAULT '',
    "recordedByUserId" UUID NOT NULL,
    "recordedByBn" TEXT NOT NULL,
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "water_quality_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mortality_logs" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "pondId" UUID NOT NULL,
    "cycleId" UUID NOT NULL,
    "recordedDate" DATE NOT NULL,
    "recordedTime" TEXT NOT NULL,
    "speciesBn" TEXT NOT NULL,
    "mortalityCount" INTEGER NOT NULL,
    "estimatedWeightKg" DECIMAL(12,3),
    "symptomsBn" TEXT NOT NULL,
    "fishBehaviourBn" TEXT NOT NULL,
    "actionTakenBn" TEXT NOT NULL,
    "consultedOfficer" BOOLEAN NOT NULL DEFAULT false,
    "nonDiagnosticDisclaimerAccepted" BOOLEAN NOT NULL DEFAULT true,
    "recordedByUserId" UUID NOT NULL,
    "recordedByBn" TEXT NOT NULL,
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mortality_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "growth_samples" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "pondId" UUID NOT NULL,
    "cycleId" UUID NOT NULL,
    "sampleDate" DATE NOT NULL,
    "sampleCount" INTEGER NOT NULL,
    "totalSampleWeightKg" DECIMAL(12,3) NOT NULL,
    "avgWeightG" DECIMAL(12,3) NOT NULL,
    "prevAvgWeightG" DECIMAL(12,3),
    "measurementMethodBn" TEXT NOT NULL,
    "estimatedBiomassKg" DECIMAL(12,3),
    "notesBn" TEXT NOT NULL DEFAULT '',
    "recordedByUserId" UUID NOT NULL,
    "recordedByBn" TEXT NOT NULL,
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "growth_samples_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "pondId" UUID,
    "cycleId" UUID,
    "categoryBn" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'BDT',
    "expenseDate" DATE NOT NULL,
    "paymentDate" DATE,
    "supplierBn" TEXT NOT NULL DEFAULT '',
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'PAID',
    "isInventoryPurchase" BOOLEAN NOT NULL DEFAULT false,
    "notesBn" TEXT NOT NULL DEFAULT '',
    "createdById" UUID NOT NULL,
    "createdByBn" TEXT NOT NULL,
    "voided" BOOLEAN NOT NULL DEFAULT false,
    "voidedAt" TIMESTAMP(3),
    "voidedById" UUID,
    "voidedByBn" TEXT,
    "voidReasonBn" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "harvests" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "pondId" UUID NOT NULL,
    "cycleId" UUID NOT NULL,
    "harvestType" "HarvestType" NOT NULL,
    "harvestDate" DATE NOT NULL,
    "speciesBn" TEXT NOT NULL,
    "fishCount" INTEGER NOT NULL,
    "totalWeightKg" DECIMAL(12,3) NOT NULL,
    "avgWeightG" DECIMAL(12,3) NOT NULL,
    "pricePerKg" DECIMAL(14,2) NOT NULL,
    "grossTotal" DECIMAL(14,2) NOT NULL,
    "notesBn" TEXT NOT NULL DEFAULT '',
    "closedCycle" BOOLEAN NOT NULL DEFAULT false,
    "recordedByUserId" UUID NOT NULL,
    "recordedByBn" TEXT NOT NULL,
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "harvests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sales" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "pondId" UUID,
    "cycleId" UUID,
    "harvestId" UUID,
    "buyerNameBn" TEXT NOT NULL,
    "buyerPhone" TEXT NOT NULL DEFAULT '',
    "speciesBn" TEXT NOT NULL,
    "fishCount" INTEGER NOT NULL DEFAULT 0,
    "weightKg" DECIMAL(12,3) NOT NULL,
    "pricePerKg" DECIMAL(14,2) NOT NULL,
    "grossAmount" DECIMAL(14,2) NOT NULL,
    "deductions" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "netTotal" DECIMAL(14,2) NOT NULL,
    "receivedAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "dueAmount" DECIMAL(14,2) NOT NULL,
    "saleDate" DATE NOT NULL,
    "dueDate" DATE,
    "notesBn" TEXT NOT NULL DEFAULT '',
    "voided" BOOLEAN NOT NULL DEFAULT false,
    "voidedAt" TIMESTAMP(3),
    "voidReasonBn" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "saleId" UUID NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'BDT',
    "paymentDate" DATE NOT NULL,
    "method" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "referenceNo" TEXT NOT NULL DEFAULT '',
    "notesBn" TEXT NOT NULL DEFAULT '',
    "recordedByUserId" UUID NOT NULL,
    "recordedByBn" TEXT NOT NULL,
    "voided" BOOLEAN NOT NULL DEFAULT false,
    "voidedAt" TIMESTAMP(3),
    "voidReasonBn" TEXT,
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "pondId" UUID,
    "titleBn" TEXT NOT NULL,
    "assigneeMemberId" UUID,
    "dueDate" DATE NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" TIMESTAMP(3),
    "completedByUserId" UUID,
    "notesBn" TEXT NOT NULL DEFAULT '',
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approvals" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "titleBn" TEXT NOT NULL,
    "requesterMemberId" UUID,
    "amount" DECIMAL(14,2),
    "requestDate" DATE NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "decisionReasonBn" TEXT,
    "decidedByUserId" UUID,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "farmId" UUID,
    "userId" UUID,
    "targetRole" TEXT NOT NULL DEFAULT 'all',
    "tone" TEXT NOT NULL DEFAULT 'info',
    "titleBn" TEXT NOT NULL,
    "bodyBn" TEXT NOT NULL,
    "deepLinkScreen" TEXT,
    "readAt" TIMESTAMP(3),
    "campaignId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "actionBn" TEXT NOT NULL,
    "actorUserId" UUID NOT NULL,
    "actorNameBn" TEXT NOT NULL,
    "reasonBn" TEXT NOT NULL,
    "previousJson" JSONB,
    "nextJson" JSONB,
    "requestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_operations" (
    "id" UUID NOT NULL,
    "cursor" BIGSERIAL NOT NULL,
    "farmId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "deviceId" TEXT NOT NULL,
    "clientMutationId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "operation" "SyncOpType" NOT NULL,
    "baseVersion" INTEGER,
    "status" "SyncOpStatus" NOT NULL,
    "payloadJson" JSONB NOT NULL,
    "responseJson" JSONB,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_operations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_records" (
    "id" UUID NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "responseJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attachments" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "ownerEntityType" TEXT NOT NULL,
    "ownerEntityId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "checksumSha256" TEXT NOT NULL,
    "uploadedByUserId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "plan" "SubscriptionPlan" NOT NULL DEFAULT 'FREE',
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'TRIALING',
    "startAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endAt" TIMESTAMP(3),
    "storeProvider" TEXT NOT NULL DEFAULT 'LOCAL_MANUAL',
    "storeReceiptRef" TEXT,
    "autoRenew" BOOLEAN NOT NULL DEFAULT false,
    "monthlyPriceBdt" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "updatedByAdminId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_roles" (
    "id" UUID NOT NULL,
    "code" "AdminRoleCode" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "requiresMfa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_permissions" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_role_permissions" (
    "roleId" UUID NOT NULL,
    "permissionId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_role_permissions_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "admin_accounts" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "roleId" UUID NOT NULL,
    "status" "AdminAccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_mfa" (
    "id" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "secretEncrypted" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT false,
    "recoveryCodeHashes" TEXT[],
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_mfa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_sessions" (
    "id" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "mfaVerified" BOOLEAN NOT NULL DEFAULT false,
    "ipHash" TEXT NOT NULL,
    "userAgent" TEXT NOT NULL DEFAULT '',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "revocationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_audit_logs" (
    "id" UUID NOT NULL,
    "adminId" UUID,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "ipHash" TEXT NOT NULL DEFAULT '',
    "beforeJson" JSONB,
    "afterJson" JSONB,
    "result" "AuditResult" NOT NULL DEFAULT 'SUCCESS',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" UUID NOT NULL,
    "ticketNumber" TEXT NOT NULL,
    "userId" UUID,
    "farmId" UUID,
    "assignedAdminId" UUID,
    "subject" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "channel" "SupportChannel" NOT NULL DEFAULT 'APP_CHAT',
    "priority" "SupportPriority" NOT NULL DEFAULT 'NORMAL',
    "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
    "csatScore" INTEGER,
    "firstRepliedAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "slaDueAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_ticket_messages" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "senderType" "SupportSenderType" NOT NULL,
    "senderAdminId" UUID,
    "senderUserId" UUID,
    "body" TEXT NOT NULL,
    "isInternalNote" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_access_grants" (
    "id" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "ticketId" UUID,
    "reason" TEXT NOT NULL,
    "grantedByAdminId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_access_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" UUID NOT NULL,
    "titleBn" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "bodyBn" TEXT NOT NULL,
    "bodyEn" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'ADVISORY',
    "audienceRole" TEXT NOT NULL DEFAULT 'ALL',
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "publishAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdByAdminId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_campaigns" (
    "id" UUID NOT NULL,
    "titleBn" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "bodyBn" TEXT NOT NULL,
    "bodyEn" TEXT NOT NULL,
    "targetRole" TEXT NOT NULL DEFAULT 'ALL',
    "targetDistrict" TEXT,
    "targetPlan" TEXT,
    "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "scheduledAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "inAppDeliveredCount" INTEGER NOT NULL DEFAULT 0,
    "pushStatus" TEXT NOT NULL DEFAULT 'NOT_CONFIGURED',
    "createdByAdminId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feature_flags" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "rolloutPercent" INTEGER NOT NULL DEFAULT 0,
    "targetEnv" TEXT NOT NULL DEFAULT 'production',
    "updatedByAdminId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feature_flags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_configurations" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "valueJson" JSONB NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "minAndroidVersion" TEXT NOT NULL DEFAULT '1.0.0',
    "updatedByAdminId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_configurations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_deletion_requests" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "reason" TEXT NOT NULL DEFAULT 'User requested account deletion',
    "status" "DeletionRequestStatus" NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedByAdminId" UUID,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "scheduledEraseAt" TIMESTAMP(3),
    "executedAt" TIMESTAMP(3),

    CONSTRAINT "account_deletion_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_request_metric_logs" (
    "id" UUID NOT NULL,
    "routeGroup" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "pathPattern" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'API',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_request_metric_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "backup_records" (
    "id" UUID NOT NULL,
    "backupType" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "status" "BackupStatus" NOT NULL,
    "sizeBytes" BIGINT,
    "checksumSha256" TEXT,
    "initiatedByAdminId" UUID,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "backup_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE INDEX "users_status_createdAt_idx" ON "users"("status", "createdAt");

-- CreateIndex
CREATE INDEX "users_lastActiveAt_idx" ON "users"("lastActiveAt");

-- CreateIndex
CREATE INDEX "otp_challenges_phone_createdAt_idx" ON "otp_challenges"("phone", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "user_sessions_refreshTokenHash_key" ON "user_sessions"("refreshTokenHash");

-- CreateIndex
CREATE INDEX "user_sessions_userId_revokedAt_idx" ON "user_sessions"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "farms_ownerUserId_status_idx" ON "farms"("ownerUserId", "status");

-- CreateIndex
CREATE INDEX "farms_districtBn_status_idx" ON "farms"("districtBn", "status");

-- CreateIndex
CREATE INDEX "farms_createdAt_idx" ON "farms"("createdAt");

-- CreateIndex
CREATE INDEX "farm_members_farmId_userId_status_idx" ON "farm_members"("farmId", "userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "farm_members_farmId_phone_key" ON "farm_members"("farmId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "species_code_key" ON "species"("code");

-- CreateIndex
CREATE INDEX "species_isPublished_status_idx" ON "species"("isPublished", "status");

-- CreateIndex
CREATE INDEX "ponds_farmId_status_idx" ON "ponds"("farmId", "status");

-- CreateIndex
CREATE INDEX "ponds_createdAt_idx" ON "ponds"("createdAt");

-- CreateIndex
CREATE INDEX "culture_cycles_farmId_status_idx" ON "culture_cycles"("farmId", "status");

-- CreateIndex
CREATE INDEX "culture_cycles_pondId_status_idx" ON "culture_cycles"("pondId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "stocking_events_clientMutationId_key" ON "stocking_events"("clientMutationId");

-- CreateIndex
CREATE INDEX "stocking_events_cycleId_stockingDate_idx" ON "stocking_events"("cycleId", "stockingDate");

-- CreateIndex
CREATE UNIQUE INDEX "fish_transfers_clientMutationId_key" ON "fish_transfers"("clientMutationId");

-- CreateIndex
CREATE INDEX "fish_transfers_farmId_transferDate_idx" ON "fish_transfers"("farmId", "transferDate");

-- CreateIndex
CREATE INDEX "feed_products_farmId_status_idx" ON "feed_products"("farmId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "feed_purchases_clientMutationId_key" ON "feed_purchases"("clientMutationId");

-- CreateIndex
CREATE INDEX "feed_purchases_farmId_purchaseDate_idx" ON "feed_purchases"("farmId", "purchaseDate");

-- CreateIndex
CREATE UNIQUE INDEX "feed_logs_clientMutationId_key" ON "feed_logs"("clientMutationId");

-- CreateIndex
CREATE INDEX "feed_logs_cycleId_occurredAt_idx" ON "feed_logs"("cycleId", "occurredAt");

-- CreateIndex
CREATE INDEX "feed_logs_farmId_occurredAt_idx" ON "feed_logs"("farmId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_movements_clientMutationId_key" ON "inventory_movements"("clientMutationId");

-- CreateIndex
CREATE INDEX "inventory_movements_feedProductId_occurredAt_idx" ON "inventory_movements"("feedProductId", "occurredAt");

-- CreateIndex
CREATE INDEX "inventory_movements_farmId_occurredAt_idx" ON "inventory_movements"("farmId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "water_quality_logs_clientMutationId_key" ON "water_quality_logs"("clientMutationId");

-- CreateIndex
CREATE INDEX "water_quality_logs_pondId_measuredAt_idx" ON "water_quality_logs"("pondId", "measuredAt");

-- CreateIndex
CREATE UNIQUE INDEX "mortality_logs_clientMutationId_key" ON "mortality_logs"("clientMutationId");

-- CreateIndex
CREATE INDEX "mortality_logs_cycleId_recordedDate_idx" ON "mortality_logs"("cycleId", "recordedDate");

-- CreateIndex
CREATE UNIQUE INDEX "growth_samples_clientMutationId_key" ON "growth_samples"("clientMutationId");

-- CreateIndex
CREATE INDEX "growth_samples_cycleId_sampleDate_idx" ON "growth_samples"("cycleId", "sampleDate");

-- CreateIndex
CREATE UNIQUE INDEX "expenses_clientMutationId_key" ON "expenses"("clientMutationId");

-- CreateIndex
CREATE INDEX "expenses_farmId_voided_expenseDate_idx" ON "expenses"("farmId", "voided", "expenseDate");

-- CreateIndex
CREATE UNIQUE INDEX "harvests_clientMutationId_key" ON "harvests"("clientMutationId");

-- CreateIndex
CREATE INDEX "harvests_cycleId_harvestDate_idx" ON "harvests"("cycleId", "harvestDate");

-- CreateIndex
CREATE UNIQUE INDEX "sales_clientMutationId_key" ON "sales"("clientMutationId");

-- CreateIndex
CREATE INDEX "sales_farmId_voided_saleDate_idx" ON "sales"("farmId", "voided", "saleDate");

-- CreateIndex
CREATE UNIQUE INDEX "payments_clientMutationId_key" ON "payments"("clientMutationId");

-- CreateIndex
CREATE INDEX "payments_saleId_paymentDate_idx" ON "payments"("saleId", "paymentDate");

-- CreateIndex
CREATE UNIQUE INDEX "tasks_clientMutationId_key" ON "tasks"("clientMutationId");

-- CreateIndex
CREATE INDEX "tasks_farmId_completed_dueDate_idx" ON "tasks"("farmId", "completed", "dueDate");

-- CreateIndex
CREATE INDEX "approvals_farmId_status_idx" ON "approvals"("farmId", "status");

-- CreateIndex
CREATE INDEX "notifications_userId_readAt_createdAt_idx" ON "notifications"("userId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "audit_events_farmId_entityType_entityId_idx" ON "audit_events"("farmId", "entityType", "entityId");

-- CreateIndex
CREATE INDEX "audit_events_createdAt_idx" ON "audit_events"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "sync_operations_clientMutationId_key" ON "sync_operations"("clientMutationId");

-- CreateIndex
CREATE INDEX "sync_operations_farmId_cursor_idx" ON "sync_operations"("farmId", "cursor");

-- CreateIndex
CREATE INDEX "sync_operations_status_createdAt_idx" ON "sync_operations"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_records_idempotencyKey_key" ON "idempotency_records"("idempotencyKey");

-- CreateIndex
CREATE INDEX "idempotency_records_createdAt_idx" ON "idempotency_records"("createdAt");

-- CreateIndex
CREATE INDEX "attachments_farmId_ownerEntityType_ownerEntityId_idx" ON "attachments"("farmId", "ownerEntityType", "ownerEntityId");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_farmId_key" ON "subscriptions"("farmId");

-- CreateIndex
CREATE INDEX "subscriptions_plan_status_idx" ON "subscriptions"("plan", "status");

-- CreateIndex
CREATE INDEX "subscriptions_endAt_idx" ON "subscriptions"("endAt");

-- CreateIndex
CREATE UNIQUE INDEX "admin_roles_code_key" ON "admin_roles"("code");

-- CreateIndex
CREATE UNIQUE INDEX "admin_permissions_code_key" ON "admin_permissions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "admin_accounts_email_key" ON "admin_accounts"("email");

-- CreateIndex
CREATE INDEX "admin_accounts_status_roleId_idx" ON "admin_accounts"("status", "roleId");

-- CreateIndex
CREATE UNIQUE INDEX "admin_mfa_adminId_key" ON "admin_mfa"("adminId");

-- CreateIndex
CREATE UNIQUE INDEX "admin_sessions_tokenHash_key" ON "admin_sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "admin_sessions_adminId_revokedAt_expiresAt_idx" ON "admin_sessions"("adminId", "revokedAt", "expiresAt");

-- CreateIndex
CREATE INDEX "admin_audit_logs_adminId_createdAt_idx" ON "admin_audit_logs"("adminId", "createdAt");

-- CreateIndex
CREATE INDEX "admin_audit_logs_action_createdAt_idx" ON "admin_audit_logs"("action", "createdAt");

-- CreateIndex
CREATE INDEX "admin_audit_logs_targetType_targetId_idx" ON "admin_audit_logs"("targetType", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_ticketNumber_key" ON "support_tickets"("ticketNumber");

-- CreateIndex
CREATE INDEX "support_tickets_status_priority_createdAt_idx" ON "support_tickets"("status", "priority", "createdAt");

-- CreateIndex
CREATE INDEX "support_tickets_assignedAdminId_status_idx" ON "support_tickets"("assignedAdminId", "status");

-- CreateIndex
CREATE INDEX "support_ticket_messages_ticketId_createdAt_idx" ON "support_ticket_messages"("ticketId", "createdAt");

-- CreateIndex
CREATE INDEX "support_access_grants_adminId_farmId_expiresAt_idx" ON "support_access_grants"("adminId", "farmId", "expiresAt");

-- CreateIndex
CREATE INDEX "announcements_isPublished_publishAt_idx" ON "announcements"("isPublished", "publishAt");

-- CreateIndex
CREATE INDEX "notification_campaigns_status_createdAt_idx" ON "notification_campaigns"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "feature_flags_key_key" ON "feature_flags"("key");

-- CreateIndex
CREATE UNIQUE INDEX "app_configurations_key_key" ON "app_configurations"("key");

-- CreateIndex
CREATE INDEX "account_deletion_requests_status_requestedAt_idx" ON "account_deletion_requests"("status", "requestedAt");

-- CreateIndex
CREATE INDEX "account_deletion_requests_userId_status_idx" ON "account_deletion_requests"("userId", "status");

-- CreateIndex
CREATE INDEX "api_request_metric_logs_createdAt_idx" ON "api_request_metric_logs"("createdAt");

-- CreateIndex
CREATE INDEX "api_request_metric_logs_routeGroup_statusCode_createdAt_idx" ON "api_request_metric_logs"("routeGroup", "statusCode", "createdAt");

-- CreateIndex
CREATE INDEX "backup_records_status_createdAt_idx" ON "backup_records"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farms" ADD CONSTRAINT "farms_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_members" ADD CONSTRAINT "farm_members_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_members" ADD CONSTRAINT "farm_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_pond_scope" ADD CONSTRAINT "member_pond_scope_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "farm_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_pond_scope" ADD CONSTRAINT "member_pond_scope_pondId_fkey" FOREIGN KEY ("pondId") REFERENCES "ponds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "species" ADD CONSTRAINT "species_updatedByAdminId_fkey" FOREIGN KEY ("updatedByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ponds" ADD CONSTRAINT "ponds_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "culture_cycles" ADD CONSTRAINT "culture_cycles_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "culture_cycles" ADD CONSTRAINT "culture_cycles_pondId_fkey" FOREIGN KEY ("pondId") REFERENCES "ponds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "culture_cycles" ADD CONSTRAINT "culture_cycles_responsibleMemberId_fkey" FOREIGN KEY ("responsibleMemberId") REFERENCES "farm_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stocking_events" ADD CONSTRAINT "stocking_events_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stocking_events" ADD CONSTRAINT "stocking_events_pondId_fkey" FOREIGN KEY ("pondId") REFERENCES "ponds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stocking_events" ADD CONSTRAINT "stocking_events_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "culture_cycles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stocking_events" ADD CONSTRAINT "stocking_events_speciesId_fkey" FOREIGN KEY ("speciesId") REFERENCES "species"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fish_transfers" ADD CONSTRAINT "fish_transfers_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fish_transfers" ADD CONSTRAINT "fish_transfers_fromPondId_fkey" FOREIGN KEY ("fromPondId") REFERENCES "ponds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fish_transfers" ADD CONSTRAINT "fish_transfers_toPondId_fkey" FOREIGN KEY ("toPondId") REFERENCES "ponds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fish_transfers" ADD CONSTRAINT "fish_transfers_fromCycleId_fkey" FOREIGN KEY ("fromCycleId") REFERENCES "culture_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fish_transfers" ADD CONSTRAINT "fish_transfers_toCycleId_fkey" FOREIGN KEY ("toCycleId") REFERENCES "culture_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_products" ADD CONSTRAINT "feed_products_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_purchases" ADD CONSTRAINT "feed_purchases_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_purchases" ADD CONSTRAINT "feed_purchases_feedProductId_fkey" FOREIGN KEY ("feedProductId") REFERENCES "feed_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_logs" ADD CONSTRAINT "feed_logs_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_logs" ADD CONSTRAINT "feed_logs_pondId_fkey" FOREIGN KEY ("pondId") REFERENCES "ponds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_logs" ADD CONSTRAINT "feed_logs_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "culture_cycles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_logs" ADD CONSTRAINT "feed_logs_feedProductId_fkey" FOREIGN KEY ("feedProductId") REFERENCES "feed_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_feedProductId_fkey" FOREIGN KEY ("feedProductId") REFERENCES "feed_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "water_quality_logs" ADD CONSTRAINT "water_quality_logs_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "water_quality_logs" ADD CONSTRAINT "water_quality_logs_pondId_fkey" FOREIGN KEY ("pondId") REFERENCES "ponds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "water_quality_logs" ADD CONSTRAINT "water_quality_logs_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "culture_cycles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mortality_logs" ADD CONSTRAINT "mortality_logs_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mortality_logs" ADD CONSTRAINT "mortality_logs_pondId_fkey" FOREIGN KEY ("pondId") REFERENCES "ponds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mortality_logs" ADD CONSTRAINT "mortality_logs_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "culture_cycles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "growth_samples" ADD CONSTRAINT "growth_samples_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "growth_samples" ADD CONSTRAINT "growth_samples_pondId_fkey" FOREIGN KEY ("pondId") REFERENCES "ponds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "growth_samples" ADD CONSTRAINT "growth_samples_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "culture_cycles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_pondId_fkey" FOREIGN KEY ("pondId") REFERENCES "ponds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "culture_cycles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_pondId_fkey" FOREIGN KEY ("pondId") REFERENCES "ponds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "culture_cycles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_pondId_fkey" FOREIGN KEY ("pondId") REFERENCES "ponds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "culture_cycles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_harvestId_fkey" FOREIGN KEY ("harvestId") REFERENCES "harvests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_pondId_fkey" FOREIGN KEY ("pondId") REFERENCES "ponds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assigneeMemberId_fkey" FOREIGN KEY ("assigneeMemberId") REFERENCES "farm_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_requesterMemberId_fkey" FOREIGN KEY ("requesterMemberId") REFERENCES "farm_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "notification_campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_operations" ADD CONSTRAINT "sync_operations_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_operations" ADD CONSTRAINT "sync_operations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_updatedByAdminId_fkey" FOREIGN KEY ("updatedByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_role_permissions" ADD CONSTRAINT "admin_role_permissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "admin_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_role_permissions" ADD CONSTRAINT "admin_role_permissions_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "admin_permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_accounts" ADD CONSTRAINT "admin_accounts_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "admin_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_mfa" ADD CONSTRAINT "admin_mfa_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admin_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admin_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "admin_audit_logs_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_assignedAdminId_fkey" FOREIGN KEY ("assignedAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_messages" ADD CONSTRAINT "support_ticket_messages_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_messages" ADD CONSTRAINT "support_ticket_messages_senderAdminId_fkey" FOREIGN KEY ("senderAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_messages" ADD CONSTRAINT "support_ticket_messages_senderUserId_fkey" FOREIGN KEY ("senderUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_access_grants" ADD CONSTRAINT "support_access_grants_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admin_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_access_grants" ADD CONSTRAINT "support_access_grants_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_access_grants" ADD CONSTRAINT "support_access_grants_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "support_tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_access_grants" ADD CONSTRAINT "support_access_grants_grantedByAdminId_fkey" FOREIGN KEY ("grantedByAdminId") REFERENCES "admin_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_createdByAdminId_fkey" FOREIGN KEY ("createdByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_campaigns" ADD CONSTRAINT "notification_campaigns_createdByAdminId_fkey" FOREIGN KEY ("createdByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feature_flags" ADD CONSTRAINT "feature_flags_updatedByAdminId_fkey" FOREIGN KEY ("updatedByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_configurations" ADD CONSTRAINT "app_configurations_updatedByAdminId_fkey" FOREIGN KEY ("updatedByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_deletion_requests" ADD CONSTRAINT "account_deletion_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_deletion_requests" ADD CONSTRAINT "account_deletion_requests_reviewedByAdminId_fkey" FOREIGN KEY ("reviewedByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "backup_records" ADD CONSTRAINT "backup_records_initiatedByAdminId_fkey" FOREIGN KEY ("initiatedByAdminId") REFERENCES "admin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

