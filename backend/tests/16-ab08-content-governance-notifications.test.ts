import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  NotificationDeliveryStatus,
  type AccountStatus,
  type AdminRoleCode,
  type FarmRole,
  type SubscriptionPlan,
  type SubscriptionStatus,
} from "../generated/prisma/client.js";
import {
  resolvePushDeliveryUpdate,
  type PushSendResult,
} from "../src/modules/admin/content/domain/push-delivery-policy.js";
import {
  FcmPushProvider,
  type PushMessage,
  type PushNotificationProvider,
  type PushProviderAvailability,
} from "../src/modules/admin/content/providers/push-provider.js";
import { adminContentRepository } from "../src/modules/admin/content/repositories/content.repository.js";
import { AdminContentCampaignService } from "../src/modules/admin/content/services/content-campaign.service.js";
import type { CreateCampaignInput } from "../src/modules/admin/content/validations/content.validation.js";
import type { AuthenticatedAdminUser } from "../src/types/express.js";
import {
  createBackendTestHarness,
  type TestHarness,
} from "./helpers/test-harness.js";

const PASSWORD = "Ab08GovernancePass123!";
const DAY_MS = 24 * 60 * 60 * 1000;

type AdminActor = Awaited<
  ReturnType<TestHarness["createAndAuthenticateAdmin"]>
>;

type FakePushBehavior = (
  message: PushMessage,
  callNumber: number
) => Promise<PushSendResult> | PushSendResult;

let phoneSequence = 0;

function nextPhone(): string {
  phoneSequence += 1;
  return `+88016${String(phoneSequence).padStart(8, "0")}`;
}

function bearer(actor: AdminActor): { Authorization: string } {
  return { Authorization: `Bearer ${actor.accessToken}` };
}

async function withHarness(fn: (h: TestHarness) => Promise<void>): Promise<void> {
  const h = await createBackendTestHarness();
  try {
    await fn(h);
  } finally {
    await h.cleanup();
  }
}

async function createAdmin(
  h: TestHarness,
  roleCode: AdminRoleCode,
  label: string
): Promise<AdminActor> {
  return h.createAndAuthenticateAdmin({
    email: `ab08-${label}-${randomUUID().slice(0, 8)}-${roleCode.toLowerCase()}@pukurbondhu.test`,
    displayName: `AB-08 ${label} ${roleCode}`,
    password: PASSWORD,
    roleCode,
  });
}

async function setStepUpFresh(
  h: TestHarness,
  actors: readonly AdminActor[],
  fresh = true
): Promise<void> {
  await h.prisma.adminSession.updateMany({
    where: { id: { in: actors.map((actor) => actor.sessionId) } },
    data: {
      stepUpVerifiedAt: fresh
        ? new Date()
        : new Date(Date.now() - 30 * 60 * 1000),
    },
  });
}

async function createDomainActor(
  h: TestHarness,
  roleCode: AdminRoleCode = "CONTENT_MANAGER"
): Promise<AuthenticatedAdminUser> {
  const auth = await createAdmin(h, roleCode, "domain");
  const role = await h.prisma.adminRole.findUniqueOrThrow({
    where: { code: roleCode },
    include: { permissions: { include: { permission: true } } },
  });
  return {
    id: auth.adminAccount.id,
    email: auth.adminAccount.email,
    displayName: auth.adminAccount.displayName,
    roleId: role.id,
    roleCode: role.code,
    requiresMfa: role.requiresMfa,
    mfaVerified: true,
    mfaVerifiedAt: new Date(),
    stepUpVerifiedAt: new Date(),
    sessionId: auth.sessionId,
    permissions: new Set(
      role.permissions.map((entry) => entry.permission.code)
    ),
  };
}

async function createUser(
  h: TestHarness,
  params?: {
    role?: FarmRole;
    status?: AccountStatus;
  }
) {
  return h.prisma.user.create({
    data: {
      phone: nextPhone(),
      displayNameBn: "AB-08 User BN",
      displayNameEn: "AB-08 User EN",
      activeRole: params?.role ?? "OWNER",
      status: params?.status ?? "ACTIVE",
    },
  });
}

async function seedFarmUser(
  h: TestHarness,
  params: {
    district: string;
    plan?: SubscriptionPlan;
    subscriptionStatus?: SubscriptionStatus;
    role?: FarmRole;
    accountStatus?: AccountStatus;
  }
) {
  const user = await createUser(h, {
    role: params.role,
    status: params.accountStatus,
  });
  const farm = await h.prisma.farm.create({
    data: {
      ownerUserId: user.id,
      nameBn: "AB-08 Farm BN",
      nameEn: "AB-08 Farm EN",
      districtBn: params.district,
      upazilaBn: "Savar",
    },
  });
  if (params.plan) {
    await h.prisma.subscription.create({
      data: {
        farmId: farm.id,
        plan: params.plan,
        status: params.subscriptionStatus ?? "ACTIVE",
        monthlyPriceBdt: 100,
      },
    });
  }
  return { user, farm };
}

function campaignBody(overrides: Record<string, unknown> = {}) {
  return {
    titleBn: "AB-08 ক্যাম্পেইন",
    titleEn: "AB-08 campaign",
    bodyBn: "নিরাপদ AB-08 পরীক্ষামূলক বার্তা।",
    bodyEn: "Safe AB-08 campaign verification message.",
    targetRole: "ALL",
    ...overrides,
  };
}

class FakePushProvider implements PushNotificationProvider {
  readonly provider = "FCM" as const;
  readonly sent: PushMessage[] = [];
  availability: PushProviderAvailability = {
    provider: "FCM",
    status: "AVAILABLE",
    reason: "Verified unit-test push provider double.",
  };

  constructor(public handler: FakePushBehavior) {}

  getAvailability(): PushProviderAvailability {
    return this.availability;
  }

  async send(message: PushMessage): Promise<PushSendResult> {
    this.sent.push(message);
    return this.handler(message, this.sent.length);
  }
}

describe("AB-08 Content governance and notification platform", () => {
  it("applies bounded retry backoff, dead-letter and redaction policy", () => {
    const now = new Date("2026-12-19T00:00:00.000Z");

    const delivered = resolvePushDeliveryUpdate({
      attemptCount: 1,
      maxAttempts: 5,
      now,
      result: {
        outcome: "DELIVERED",
        provider: "FCM",
        providerMessageId: "fcm-message-1",
        providerStatusCode: 200,
      },
    });
    expect(delivered.status).toBe(NotificationDeliveryStatus.DELIVERED);
    expect(delivered.deliveredAt).toEqual(now);
    expect(delivered.nextAttemptAt).toBeNull();
    expect(delivered.lastError).toBeNull();

    const retry = resolvePushDeliveryUpdate({
      attemptCount: 2,
      maxAttempts: 5,
      now,
      result: {
        outcome: "RETRYABLE_FAILURE",
        provider: "FCM",
        providerStatusCode: 503,
        providerErrorCode: "UNAVAILABLE",
        errorMessage:
          "Authorization: Bearer secret-token-123 failed for user@example.com",
        retryAfterSeconds: 120,
      },
    });
    expect(retry.status).toBe(NotificationDeliveryStatus.RETRY_PENDING);
    expect(retry.nextAttemptAt?.toISOString()).toBe(
      new Date(now.getTime() + 120 * 1000).toISOString()
    );
    expect(retry.lastError).not.toContain("secret-token-123");
    expect(retry.lastError).not.toContain("user@example.com");
    expect(retry.lastError).toContain("[REDACTED");

    const cappedBackoff = resolvePushDeliveryUpdate({
      attemptCount: 2,
      maxAttempts: 5,
      now,
      result: {
        outcome: "RETRYABLE_FAILURE",
        provider: "FCM",
        retryAfterSeconds: 999_999,
      },
    });
    expect(cappedBackoff.nextAttemptAt?.toISOString()).toBe(
      new Date(now.getTime() + 60 * 60 * 1000).toISOString()
    );

    const deadLetter = resolvePushDeliveryUpdate({
      attemptCount: 5,
      maxAttempts: 5,
      now,
      result: {
        outcome: "RETRYABLE_FAILURE",
        provider: "FCM",
        errorMessage: "Still unavailable",
      },
    });
    expect(deadLetter.status).toBe(NotificationDeliveryStatus.DEAD_LETTER);
    expect(deadLetter.nextAttemptAt).toBeNull();

    const failed = resolvePushDeliveryUpdate({
      attemptCount: 1,
      maxAttempts: 5,
      now,
      result: {
        outcome: "PERMANENT_FAILURE",
        provider: "FCM",
        providerErrorCode: "INVALID_TOKEN",
      },
    });
    expect(failed.status).toBe(NotificationDeliveryStatus.FAILED);
    expect(failed.nextAttemptAt).toBeNull();

    const notConfigured = resolvePushDeliveryUpdate({
      attemptCount: 1,
      maxAttempts: 5,
      now,
      result: {
        outcome: "NOT_CONFIGURED",
        provider: "FCM",
        errorMessage: "No verified provider client",
      },
    });
    expect(notConfigured.status).toBe(
      NotificationDeliveryStatus.NOT_CONFIGURED
    );
    expect(notConfigured.nextAttemptAt).toBeNull();
  });

  it("enforces content RBAC, recent step-up and rejects client-supplied authority claims", async () => {
    await withHarness(async (h) => {
      const contentManager = await createAdmin(
        h,
        "CONTENT_MANAGER",
        "auth"
      );
      const superAdmin = await createAdmin(h, "SUPER_ADMIN", "auth");
      const supportAgent = await createAdmin(h, "SUPPORT_AGENT", "auth");
      const operationsAdmin = await createAdmin(
        h,
        "OPERATIONS_ADMIN",
        "auth"
      );
      const financeAdmin = await createAdmin(h, "FINANCE_ADMIN", "auth");

      const unauthenticated = await request(h.app).get(
        "/api/v1/admin/content/species"
      );
      expect(unauthenticated.status).toBe(401);

      const readAllowed = await request(h.app)
        .get("/api/v1/admin/content/species")
        .set(bearer(contentManager));
      expect(readAllowed.status).toBe(200);
      expect(
        (
          await request(h.app)
            .get("/api/v1/admin/content/species")
            .set(bearer(superAdmin))
        ).status
      ).toBe(200);

      for (const deniedActor of [
        supportAgent,
        operationsAdmin,
        financeAdmin,
      ]) {
        const deniedRead = await request(h.app)
          .get("/api/v1/admin/content/species")
          .set(bearer(deniedActor));
        expect(deniedRead.status).toBe(403);
        expect(deniedRead.body.code).toBe("ADMIN_PERMISSION_DENIED");
      }

      const validSpecies = {
        code: "AB08_STEP_UP",
        nameBn: "AB08 Step Up",
        nameEn: "AB08 Step Up",
        scientificName: "Stepup testus",
        category: "CARP",
        advisorySource: "AB-08 security test",
        isPublished: false,
      };

      await setStepUpFresh(h, [contentManager], false);
      const staleStepUp = await request(h.app)
        .post("/api/v1/admin/content/species")
        .set(bearer(contentManager))
        .send(validSpecies);
      expect(staleStepUp.status).toBe(403);
      expect(staleStepUp.body.code).toBe("STEP_UP_REQUIRED");

      await setStepUpFresh(h, [contentManager, superAdmin], true);
      const massAssignment = await request(h.app)
        .post("/api/v1/admin/content/species")
        .set(bearer(contentManager))
        .send({
          ...validSpecies,
          code: "AB08_MASS_ASSIGN",
          lifecycleState: "ARCHIVED",
          status: "ARCHIVED",
          version: 99,
          createdByAdminId: supportAgent.adminAccount.id,
        });
      expect(massAssignment.status).toBe(201);
      expect(massAssignment.body.species.lifecycleState).toBe("DRAFT");
      expect(massAssignment.body.species.status).toBe("ACTIVE");
      expect(massAssignment.body.species.version).toBe(1);

      const forgedClaims = await request(h.app)
        .post("/api/v1/admin/content/species")
        .set(bearer(supportAgent))
        .send({
          ...validSpecies,
          code: "AB08_FORGED",
          roleCode: "SUPER_ADMIN",
          permissions: ["platform.content.manage"],
        });
      expect(forgedClaims.status).toBe(403);
      expect(forgedClaims.body.code).toBe("ADMIN_PERMISSION_DENIED");
      expect(
        await h.prisma.species.count({ where: { code: "AB08_FORGED" } })
      ).toBe(0);

      for (const deniedActor of [
        supportAgent,
        operationsAdmin,
        financeAdmin,
      ]) {
        const deniedCreate = await request(h.app)
          .post("/api/v1/admin/content/announcements")
          .set(bearer(deniedActor))
          .send({
            titleBn: "AB08 Denied",
            titleEn: "AB08 Denied",
            bodyBn: "AB-08 denied body.",
            bodyEn: "AB-08 denied body.",
          });
        expect(deniedCreate.status).toBe(403);

        const deniedCampaign = await request(h.app)
          .post("/api/v1/admin/content/campaigns")
          .set(bearer(deniedActor))
          .send(campaignBody());
        expect(deniedCampaign.status).toBe(403);

        const deniedDeliveries = await request(h.app)
          .get(
            `/api/v1/admin/content/campaigns/${randomUUID()}/deliveries`
          )
          .set(bearer(deniedActor));
        expect(deniedDeliveries.status).toBe(403);
      }

      const superCreate = await request(h.app)
        .post("/api/v1/admin/content/species")
        .set(bearer(superAdmin))
        .send({
          ...validSpecies,
          code: "AB08_SUPER_ADMIN",
        });
      expect(superCreate.status).toBe(201);
    });
  }, 30_000);

  it("enforces the species lifecycle, optimistic locking, revisions and audit immutability", async () => {
    await withHarness(async (h) => {
      const contentManager = await createAdmin(
        h,
        "CONTENT_MANAGER",
        "species-lifecycle"
      );
      const created = await request(h.app)
        .post("/api/v1/admin/content/species")
        .set(bearer(contentManager))
        .send({
          code: "AB08_LIFECYCLE_CARP",
          nameBn: "AB08 Lifecycle Carp",
          nameEn: "AB08 Lifecycle Carp",
          scientificName: "Cyprinus lifecycle",
          category: "CARP",
          advisorySource: "AB-08 lifecycle test",
          isPublished: false,
        })
        .expect(201);
      const speciesId = created.body.species.id as string;
      expect(created.body.species.lifecycleState).toBe("DRAFT");
      expect(created.body.species.version).toBe(1);

      const publicBefore = await request(h.app)
        .get("/api/v1/species")
        .expect(200);
      expect(
        (publicBefore.body.species as Array<{ id: string }>).some(
          (species) => species.id === speciesId
        )
      ).toBe(false);

      const edited = await request(h.app)
        .patch(`/api/v1/admin/content/species/${speciesId}`)
        .set(bearer(contentManager))
        .send({
          nameEn: "AB08 Lifecycle Carp Edited",
          expectedVersion: 1,
          changeNote: "Clarify English display name",
        })
        .expect(200);
      expect(edited.body.species.version).toBe(2);
      expect(edited.body.species.lifecycleState).toBe("DRAFT");

      const staleEdit = await request(h.app)
        .patch(`/api/v1/admin/content/species/${speciesId}`)
        .set(bearer(contentManager))
        .send({
          nameEn: "Stale overwrite",
          expectedVersion: 1,
        });
      expect(staleEdit.status).toBe(409);
      expect(staleEdit.body.code).toBe("CONFLICT");

      const submitted = await request(h.app)
        .post(`/api/v1/admin/content/species/${speciesId}/submit-review`)
        .set(bearer(contentManager))
        .expect(200);
      expect(submitted.body.species.lifecycleState).toBe("IN_REVIEW");
      expect(submitted.body.species.version).toBe(3);

      const rejectedWithoutNote = await request(h.app)
        .post(`/api/v1/admin/content/species/${speciesId}/review`)
        .set(bearer(contentManager))
        .send({ decision: "REJECT" })
        .expect(422);
      expect(rejectedWithoutNote.body.fieldErrors.note).toBeTruthy();

      const rejected = await request(h.app)
        .post(`/api/v1/admin/content/species/${speciesId}/review`)
        .set(bearer(contentManager))
        .send({
          decision: "REJECT",
          note: "Add verified source detail before publication",
        })
        .expect(200);
      expect(rejected.body.species.lifecycleState).toBe("REJECTED");
      expect(rejected.body.species.version).toBe(4);

      const rejectedEdit = await request(h.app)
        .patch(`/api/v1/admin/content/species/${speciesId}`)
        .set(bearer(contentManager))
        .send({
          advisorySource: "AB-08 verified reference",
          expectedVersion: 4,
          changeNote: "Address review feedback",
        })
        .expect(200);
      expect(rejectedEdit.body.species.lifecycleState).toBe("REJECTED");
      expect(rejectedEdit.body.species.version).toBe(5);

      await request(h.app)
        .post(`/api/v1/admin/content/species/${speciesId}/submit-review`)
        .set(bearer(contentManager))
        .send({ note: "Resubmitted after feedback" })
        .expect(200);

      const approved = await request(h.app)
        .post(`/api/v1/admin/content/species/${speciesId}/review`)
        .set(bearer(contentManager))
        .send({ decision: "APPROVE", note: "Verified content" })
        .expect(200);
      expect(approved.body.species.lifecycleState).toBe("APPROVED");
      expect(approved.body.species.version).toBe(7);

      const published = await request(h.app)
        .post(`/api/v1/admin/content/species/${speciesId}/publish`)
        .set(bearer(contentManager))
        .send({ note: "Approved for farmer catalog" })
        .expect(200);
      expect(published.body.species.lifecycleState).toBe("PUBLISHED");
      expect(published.body.species.isPublished).toBe(true);
      expect(published.body.species.version).toBe(8);

      const publicAfterPublish = await request(h.app)
        .get("/api/v1/species")
        .expect(200);
      expect(
        (publicAfterPublish.body.species as Array<{ id: string }>).some(
          (species) => species.id === speciesId
        )
      ).toBe(true);

      const publishedEdit = await request(h.app)
        .patch(`/api/v1/admin/content/species/${speciesId}`)
        .set(bearer(contentManager))
        .send({ nameEn: "Published edit must fail" });
      expect(publishedEdit.status).toBe(409);

      const archived = await request(h.app)
        .post(`/api/v1/admin/content/species/${speciesId}/archive`)
        .set(bearer(contentManager))
        .send({ reason: "Superseded reference entry" })
        .expect(200);
      expect(archived.body.species.lifecycleState).toBe("ARCHIVED");
      expect(archived.body.species.status).toBe("ARCHIVED");
      expect(archived.body.species.isPublished).toBe(false);
      expect(archived.body.species.version).toBe(9);

      const archivedPublish = await request(h.app)
        .post(`/api/v1/admin/content/species/${speciesId}/publish`)
        .set(bearer(contentManager))
        .send({});
      expect(archivedPublish.status).toBe(409);

      const publicAfterArchive = await request(h.app)
        .get("/api/v1/species")
        .expect(200);
      expect(
        (publicAfterArchive.body.species as Array<{ id: string }>).some(
          (species) => species.id === speciesId
        )
      ).toBe(false);

      const revisionsRes = await request(h.app)
        .get(
          `/api/v1/admin/content/species/${speciesId}/revisions?limit=100`
        )
        .set(bearer(contentManager))
        .expect(200);
      const revisions = revisionsRes.body.revisions as Array<{
        id: string;
        version: number;
        snapshot: Record<string, unknown>;
      }>;
      expect(revisions).toHaveLength(9);
      expect(revisions.map((revision) => revision.version)).toEqual([
        9, 8, 7, 6, 5, 4, 3, 2, 1,
      ]);
      expect(revisions[0]?.snapshot.lifecycleState).toBe("ARCHIVED");

      const revisionId = revisions[0]!.id;
      await expect(
        h.pglite.query(
          `UPDATE "content_revisions" SET "action" = 'TAMPERED' WHERE "id" = $1`,
          [revisionId]
        )
      ).rejects.toThrow(/append-only/i);
      await expect(
        h.pglite.query(
          `DELETE FROM "content_revisions" WHERE "id" = $1`,
          [revisionId]
        )
      ).rejects.toThrow(/append-only/i);

      const audits = await h.prisma.adminAuditLog.findMany({
        where: { targetId: speciesId },
        select: { action: true, afterJson: true, reason: true },
      });
      const actions = new Set(audits.map((entry) => entry.action));
      expect(actions.has("SPECIES_CATALOG_UPSERTED")).toBe(true);
      expect(actions.has("SPECIES_UPDATED")).toBe(true);
      expect(actions.has("CONTENT_SUBMITTED_FOR_REVIEW")).toBe(true);
      expect(actions.has("CONTENT_REJECTED")).toBe(true);
      expect(actions.has("CONTENT_APPROVED")).toBe(true);
      expect(actions.has("CONTENT_PUBLISHED")).toBe(true);
      expect(actions.has("CONTENT_ARCHIVED")).toBe(true);
      expect(JSON.stringify(audits)).not.toMatch(/Bearer\s+/i);
    });
  }, 30_000);

  it("enforces the announcement lifecycle, expiry guard and immutable history", async () => {
    await withHarness(async (h) => {
      const contentManager = await createAdmin(
        h,
        "CONTENT_MANAGER",
        "announcement-lifecycle"
      );

      const created = await request(h.app)
        .post("/api/v1/admin/content/announcements")
        .set(bearer(contentManager))
        .send({
          titleBn: "AB08 ঘোষণা",
          titleEn: "AB08 announcement",
          bodyBn: "AB08 নিরাপদ ঘোষণার বিষয়বস্তু।",
          bodyEn: "Safe AB08 announcement content.",
          category: "ADVISORY",
          audienceRole: "ALL",
          isPublished: false,
        })
        .expect(201);
      const announcementId = created.body.announcement.id as string;
      expect(created.body.announcement.lifecycleState).toBe("DRAFT");
      expect(created.body.announcement.version).toBe(1);

      const edited = await request(h.app)
        .patch(
          `/api/v1/admin/content/announcements/${announcementId}`
        )
        .set(bearer(contentManager))
        .send({
          titleEn: "AB08 announcement edited",
          expectedVersion: 1,
          changeNote: "Clarify advisory title",
        })
        .expect(200);
      expect(edited.body.announcement.version).toBe(2);

      await request(h.app)
        .post(
          `/api/v1/admin/content/announcements/${announcementId}/submit-review`
        )
        .set(bearer(contentManager))
        .send({ note: "Ready for review" })
        .expect(200);

      await request(h.app)
        .post(
          `/api/v1/admin/content/announcements/${announcementId}/review`
        )
        .set(bearer(contentManager))
        .send({ decision: "REJECT" })
        .expect(422);

      const rejected = await request(h.app)
        .post(
          `/api/v1/admin/content/announcements/${announcementId}/review`
        )
        .set(bearer(contentManager))
        .send({
          decision: "REJECT",
          note: "Add operational window details",
        })
        .expect(200);
      expect(rejected.body.announcement.lifecycleState).toBe("REJECTED");

      await request(h.app)
        .patch(
          `/api/v1/admin/content/announcements/${announcementId}`
        )
        .set(bearer(contentManager))
        .send({
          bodyEn: "Safe AB08 announcement content with operational window.",
          expectedVersion: rejected.body.announcement.version,
        })
        .expect(200);

      await request(h.app)
        .post(
          `/api/v1/admin/content/announcements/${announcementId}/submit-review`
        )
        .set(bearer(contentManager))
        .expect(200);

      await request(h.app)
        .post(
          `/api/v1/admin/content/announcements/${announcementId}/review`
        )
        .set(bearer(contentManager))
        .send({ decision: "APPROVE", note: "Reviewed safely" })
        .expect(200);

      const published = await request(h.app)
        .post(
          `/api/v1/admin/content/announcements/${announcementId}/publish`
        )
        .set(bearer(contentManager))
        .send({ note: "Publish reviewed advisory" })
        .expect(200);
      expect(published.body.announcement.lifecycleState).toBe("PUBLISHED");
      expect(published.body.announcement.isPublished).toBe(true);
      expect(published.body.announcement.publishAt).toBeTruthy();

      const publishedEdit = await request(h.app)
        .patch(
          `/api/v1/admin/content/announcements/${announcementId}`
        )
        .set(bearer(contentManager))
        .send({ titleEn: "Published edit must fail" });
      expect(publishedEdit.status).toBe(409);

      const archived = await request(h.app)
        .post(
          `/api/v1/admin/content/announcements/${announcementId}/archive`
        )
        .set(bearer(contentManager))
        .send({ reason: "Advisory period ended" })
        .expect(200);
      expect(archived.body.announcement.lifecycleState).toBe("ARCHIVED");
      expect(archived.body.announcement.isPublished).toBe(false);

      const revisionsRes = await request(h.app)
        .get(
          `/api/v1/admin/content/announcements/${announcementId}/revisions?limit=100`
        )
        .set(bearer(contentManager))
        .expect(200);
      const revisions = revisionsRes.body.revisions as Array<{
        version: number;
        snapshot: Record<string, unknown>;
      }>;
      expect(revisions).toHaveLength(9);
      expect(revisions[0]?.version).toBe(9);
      expect(revisions[0]?.snapshot.lifecycleState).toBe("ARCHIVED");

      const expiredDraft = await request(h.app)
        .post("/api/v1/admin/content/announcements")
        .set(bearer(contentManager))
        .send({
          titleBn: "AB08 Expiring",
          titleEn: "AB08 expiring",
          bodyBn: "AB08 নিরাপদ ঘোষণার বিষয়বস্তু।",
          bodyEn: "Safe expiring announcement content.",
          isPublished: false,
          expiresAt: new Date(Date.now() + DAY_MS).toISOString(),
        })
        .expect(201);
      const expiredId = expiredDraft.body.announcement.id as string;
      await request(h.app)
        .post(
          `/api/v1/admin/content/announcements/${expiredId}/submit-review`
        )
        .set(bearer(contentManager))
        .expect(200);
      await request(h.app)
        .post(`/api/v1/admin/content/announcements/${expiredId}/review`)
        .set(bearer(contentManager))
        .send({ decision: "APPROVE", note: "Approved before expiry" })
        .expect(200);
      await h.prisma.announcement.update({
        where: { id: expiredId },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
      const expiredPublish = await request(h.app)
        .post(`/api/v1/admin/content/announcements/${expiredId}/publish`)
        .set(bearer(contentManager))
        .send({});
      expect(expiredPublish.status).toBe(409);

      const legacyPublished = await request(h.app)
        .post("/api/v1/admin/content/announcements")
        .set(bearer(contentManager))
        .send({
          titleBn: "AB08 Legacy Publish",
          titleEn: "AB08 legacy publish",
          bodyBn: "AB08 নিরাপদ ঘোষণার বিষয়বস্তু।",
          bodyEn: "Safe legacy published announcement.",
          category: "MAINTENANCE",
          isPublished: true,
        })
        .expect(201);
      expect(legacyPublished.body.announcement.lifecycleState).toBe(
        "PUBLISHED"
      );
      expect(legacyPublished.body.announcement.publishAt).toBeTruthy();
      const legacyId = legacyPublished.body.announcement.id as string;
      await request(h.app)
        .post(`/api/v1/admin/content/announcements/${legacyId}/archive`)
        .set(bearer(contentManager))
        .send({ reason: "Retire legacy maintenance notice" })
        .expect(200);
      const legacyPublishAgain = await request(h.app)
        .post(`/api/v1/admin/content/announcements/${legacyId}/publish`)
        .set(bearer(contentManager))
        .send({});
      expect(legacyPublishAgain.status).toBe(409);

      const auditActions = new Set(
        (
          await h.prisma.adminAuditLog.findMany({
            where: { targetId: announcementId },
            select: { action: true },
          })
        ).map((entry) => entry.action)
      );
      expect(auditActions.has("ANNOUNCEMENT_CREATED")).toBe(true);
      expect(auditActions.has("ANNOUNCEMENT_UPDATED")).toBe(true);
      expect(auditActions.has("CONTENT_APPROVED")).toBe(true);
      expect(auditActions.has("CONTENT_PUBLISHED")).toBe(true);
      expect(auditActions.has("CONTENT_ARCHIVED")).toBe(true);
    });
  }, 30_000);

  it("previews exact audiences, enforces preview hashes and idempotent dispatch, and redacts delivery recipients", async () => {
    await withHarness(async (h) => {
      const contentManager = await createAdmin(
        h,
        "CONTENT_MANAGER",
        "campaign"
      );
      const superAdmin = await createAdmin(h, "SUPER_ADMIN", "campaign");
      const supportAgent = await createAdmin(
        h,
        "SUPPORT_AGENT",
        "campaign"
      );

      const matchOne = await seedFarmUser(h, {
        district: "AB08_DIST_A",
        plan: "PRO",
        role: "OWNER",
      });
      await seedFarmUser(h, {
        district: "AB08_DIST_A",
        plan: "STANDARD",
        role: "OWNER",
      });
      await seedFarmUser(h, {
        district: "AB08_DIST_B",
        plan: "PRO",
        role: "OWNER",
      });
      await seedFarmUser(h, {
        district: "AB08_DIST_A",
        plan: "PRO",
        subscriptionStatus: "CANCELED",
        role: "OWNER",
      });
      await seedFarmUser(h, {
        district: "AB08_DIST_A",
        plan: "PRO",
        role: "OWNER",
        accountStatus: "SUSPENDED",
      });
      const worker = await createUser(h, { role: "WORKER" });
      await h.prisma.farmMember.create({
        data: {
          farmId: matchOne.farm.id,
          userId: worker.id,
          nameBn: "AB08 Worker",
          phone: worker.phone,
          role: "WORKER",
          inviteStatus: "ACCEPTED",
          status: "ACTIVE",
        },
      });

      const created = await request(h.app)
        .post("/api/v1/admin/content/campaigns")
        .set(bearer(contentManager))
        .send(
          campaignBody({
            targetRole: "OWNER",
            targetDistrict: "AB08_DIST_A",
            targetPlan: "PRO",
          })
        )
        .expect(201);
      const campaignId = created.body.campaign.id as string;
      expect(created.body.campaign.status).toBe("DRAFT");
      expect(created.body.campaign.pushStatus).toBe("NOT_CONFIGURED");
      expect(created.body.campaign.audienceCriteria).toEqual({
        targetRole: "OWNER",
        targetDistrict: "AB08_DIST_A",
        targetPlan: "PRO",
      });

      const firstPreview = await request(h.app)
        .post(
          `/api/v1/admin/content/campaigns/${campaignId}/audience-preview`
        )
        .set(bearer(contentManager))
        .expect(200);
      const preview = firstPreview.body.preview as {
        recipientCount: number;
        breakdownByRole: Record<string, number>;
        audienceHash: string;
        pushProvider: { status: string };
      };
      expect(preview.recipientCount).toBe(1);
      expect(preview.breakdownByRole).toEqual({ OWNER: 1 });
      expect(preview.audienceHash).toMatch(/^[a-f0-9]{64}$/);
      expect(preview.pushProvider.status).toBe("NOT_CONFIGURED");

      const matchTwo = await seedFarmUser(h, {
        district: "AB08_DIST_A",
        plan: "PRO",
        role: "OWNER",
      });

      const stalePreviewDispatch = await request(h.app)
        .post(
          `/api/v1/admin/content/campaigns/${campaignId}/dispatch`
        )
        .set(bearer(contentManager))
        .send({ expectedAudienceHash: preview.audienceHash });
      expect(stalePreviewDispatch.status).toBe(409);
      expect(
        await h.prisma.notification.count({ where: { campaignId } })
      ).toBe(0);

      const secondPreviewRes = await request(h.app)
        .post(
          `/api/v1/admin/content/campaigns/${campaignId}/audience-preview`
        )
        .set(bearer(contentManager))
        .expect(200);
      const secondPreview = secondPreviewRes.body.preview as {
        recipientCount: number;
        audienceHash: string;
      };
      expect(secondPreview.recipientCount).toBe(2);
      expect(secondPreview.audienceHash).not.toBe(preview.audienceHash);

      const wrongHashDispatch = await request(h.app)
        .post(
          `/api/v1/admin/content/campaigns/${campaignId}/dispatch`
        )
        .set(bearer(contentManager))
        .send({ expectedAudienceHash: "0".repeat(64) });
      expect(wrongHashDispatch.status).toBe(409);
      expect(
        await h.prisma.notification.count({ where: { campaignId } })
      ).toBe(0);

      const idempotencyKey = `ab08-dispatch-${randomUUID()}`;
      const dispatch = await request(h.app)
        .post(
          `/api/v1/admin/content/campaigns/${campaignId}/dispatch`
        )
        .set(bearer(contentManager))
        .set("Idempotency-Key", idempotencyKey)
        .send({ expectedAudienceHash: secondPreview.audienceHash })
        .expect(200);
      expect(dispatch.body.replayed).toBe(false);
      expect(dispatch.body.campaign.status).toBe("PARTIAL_NOT_CONFIGURED");
      expect(dispatch.body.campaign.pushStatus).toBe("NOT_CONFIGURED");
      expect(dispatch.body.campaign.inAppDeliveredCount).toBe(2);
      expect(dispatch.body.campaign.sentAt).toBeTruthy();

      const notifications = await h.prisma.notification.findMany({
        where: { campaignId },
        select: { userId: true, targetRole: true },
      });
      expect(notifications).toHaveLength(2);
      expect(new Set(notifications.map((entry) => entry.userId))).toEqual(
        new Set([matchOne.user.id, matchTwo.user.id])
      );
      expect(
        notifications.every((entry) => entry.targetRole === "owner")
      ).toBe(true);

      const deliveries = await h.prisma.notificationDelivery.findMany({
        where: { campaignId },
      });
      expect(deliveries).toHaveLength(4);
      const inAppDeliveries = deliveries.filter(
        (entry) => entry.channel === "IN_APP"
      );
      const pushDeliveries = deliveries.filter(
        (entry) => entry.channel === "PUSH"
      );
      expect(inAppDeliveries).toHaveLength(2);
      expect(
        inAppDeliveries.every(
          (entry) => entry.status === "DELIVERED" && entry.deliveredAt
        )
      ).toBe(true);
      expect(pushDeliveries).toHaveLength(2);
      expect(
        pushDeliveries.every(
          (entry) =>
            entry.status === "NOT_CONFIGURED" && entry.deliveredAt === null
        )
      ).toBe(true);

      const replay = await request(h.app)
        .post(
          `/api/v1/admin/content/campaigns/${campaignId}/dispatch`
        )
        .set(bearer(contentManager))
        .set("Idempotency-Key", idempotencyKey)
        .send({ expectedAudienceHash: secondPreview.audienceHash })
        .expect(200);
      expect(replay.body.replayed).toBe(true);
      expect(
        await h.prisma.notification.count({ where: { campaignId } })
      ).toBe(2);
      expect(
        await h.prisma.notificationDelivery.count({ where: { campaignId } })
      ).toBe(4);

      const keyPayloadConflict = await request(h.app)
        .post(
          `/api/v1/admin/content/campaigns/${campaignId}/dispatch`
        )
        .set(bearer(contentManager))
        .set("Idempotency-Key", idempotencyKey)
        .send({ expectedAudienceHash: preview.audienceHash });
      expect(keyPayloadConflict.status).toBe(409);

      const repeatedDispatch = await request(h.app)
        .post(
          `/api/v1/admin/content/campaigns/${campaignId}/dispatch`
        )
        .set(bearer(contentManager));
      expect(repeatedDispatch.status).toBe(409);
      expect(
        await h.prisma.notification.count({ where: { campaignId } })
      ).toBe(2);

      const detail = await request(h.app)
        .get(`/api/v1/admin/content/campaigns/${campaignId}`)
        .set(bearer(contentManager))
        .expect(200);
      expect(detail.body.deliverySummary).toEqual({
        total: 4,
        byChannel: { IN_APP: 2, PUSH: 2 },
        byStatus: { DELIVERED: 2, NOT_CONFIGURED: 2 },
      });

      const managerDeliveries = await request(h.app)
        .get(`/api/v1/admin/content/campaigns/${campaignId}/deliveries`)
        .set(bearer(contentManager))
        .expect(200);
      expect(managerDeliveries.body.total).toBe(4);
      const managerRows = managerDeliveries.body.deliveries as Array<{
        userId: string | null;
        recipientRef: string;
        channel: string;
        status: string;
      }>;
      expect(managerRows).toHaveLength(4);
      expect(managerRows.every((row) => row.userId === null)).toBe(true);
      expect(
        managerRows.every((row) =>
          /^[a-f0-9]{32}$/.test(row.recipientRef)
        )
      ).toBe(true);

      const filtered = await request(h.app)
        .get(
          `/api/v1/admin/content/campaigns/${campaignId}/deliveries?channel=PUSH&status=NOT_CONFIGURED`
        )
        .set(bearer(contentManager))
        .expect(200);
      expect(filtered.body.total).toBe(2);
      expect(
        (filtered.body.deliveries as Array<Record<string, unknown>>).every(
          (row) =>
            row.channel === "PUSH" && row.status === "NOT_CONFIGURED"
        )
      ).toBe(true);

      const paged = await request(h.app)
        .get(
          `/api/v1/admin/content/campaigns/${campaignId}/deliveries?page=1&pageSize=2`
        )
        .set(bearer(contentManager))
        .expect(200);
      expect(paged.body.total).toBe(4);
      expect((paged.body.deliveries as unknown[]).length).toBe(2);

      await request(h.app)
        .get(
          `/api/v1/admin/content/campaigns/${campaignId}/deliveries?status=INVALID`
        )
        .set(bearer(contentManager))
        .expect(422);

      const superDeliveries = await request(h.app)
        .get(`/api/v1/admin/content/campaigns/${campaignId}/deliveries`)
        .set(bearer(superAdmin))
        .expect(200);
      const superRows = superDeliveries.body.deliveries as Array<{
        userId: string | null;
      }>;
      expect(
        superRows.every((row) => typeof row.userId === "string")
      ).toBe(true);
      expect(new Set(superRows.map((row) => row.userId))).toEqual(
        new Set([matchOne.user.id, matchTwo.user.id])
      );

      await request(h.app)
        .get(`/api/v1/admin/content/campaigns/${campaignId}/deliveries`)
        .set(bearer(supportAgent))
        .expect(403);

      const campaignAudits = await h.prisma.adminAuditLog.findMany({
        where: { targetId: campaignId },
        select: { action: true, afterJson: true, reason: true },
      });
      const auditActions = campaignAudits.map((entry) => entry.action);
      expect(
        auditActions.filter(
          (action) => action === "CAMPAIGN_AUDIENCE_PREVIEWED"
        )
      ).toHaveLength(2);
      expect(auditActions).toContain("CAMPAIGN_DISPATCHED");
      const auditText = JSON.stringify(campaignAudits);
      expect(auditText).not.toContain(matchOne.user.id);
      expect(auditText).not.toContain(matchTwo.user.id);
    });
  }, 30_000);

  it("does not silently cap campaign audiences at the first 500 users", async () => {
    await withHarness(async (h) => {
      const contentManager = await createAdmin(
        h,
        "CONTENT_MANAGER",
        "audience-cap"
      );
      await h.prisma.user.createMany({
        data: Array.from({ length: 501 }, (_, index) => ({
          phone: `+88015${String(index + 1).padStart(8, "0")}`,
          displayNameBn: "AB08 Bulk User",
          displayNameEn: "AB08 Bulk User",
        })),
      });

      const created = await request(h.app)
        .post("/api/v1/admin/content/campaigns")
        .set(bearer(contentManager))
        .send(campaignBody({ targetRole: "ALL" }))
        .expect(201);
      const campaignId = created.body.campaign.id as string;

      const previewRes = await request(h.app)
        .post(
          `/api/v1/admin/content/campaigns/${campaignId}/audience-preview`
        )
        .set(bearer(contentManager))
        .expect(200);
      expect(previewRes.body.preview.recipientCount).toBe(501);
      expect(previewRes.body.preview.breakdownByRole).toEqual({
        OWNER: 501,
      });

      const dispatch = await request(h.app)
        .post(
          `/api/v1/admin/content/campaigns/${campaignId}/dispatch`
        )
        .set(bearer(contentManager))
        .send({
          expectedAudienceHash: previewRes.body.preview.audienceHash,
        })
        .expect(200);
      expect(dispatch.body.campaign.inAppDeliveredCount).toBe(501);
      expect(dispatch.body.campaign.pushStatus).toBe("NOT_CONFIGURED");
      expect(
        await h.prisma.notification.count({ where: { campaignId } })
      ).toBe(501);
      expect(
        await h.prisma.notificationDelivery.count({ where: { campaignId } })
      ).toBe(1002);
    });
  }, 60_000);

  it("keeps FCM push honestly NOT_CONFIGURED even when credential-shaped env vars exist", async () => {
    const originalFcmEnv = process.env.FCM_SERVICE_ACCOUNT_JSON;
    process.env.FCM_SERVICE_ACCOUNT_JSON = JSON.stringify({
      type: "service_account",
      project_id: "ab08-test-project",
      client_email: "ab08-test@pukurbondhu.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\\nFAKE\\n-----END PRIVATE KEY-----\\n",
    });

    try {
      await withHarness(async (h) => {
        const contentManager = await createAdmin(
          h,
          "CONTENT_MANAGER",
          "fcm-honesty"
        );
        const user = await createUser(h);

        const provider = new FcmPushProvider();
        expect(provider.getAvailability().status).toBe("NOT_CONFIGURED");
        const providerResult = await provider.send({
          deliveryId: randomUUID(),
          campaignId: randomUUID(),
          userId: user.id,
          titleBn: "AB08 FCM test",
          bodyBn: "AB08 FCM test body",
        });
        expect(providerResult.outcome).toBe("NOT_CONFIGURED");
        expect(providerResult.providerMessageId).toBeUndefined();

        const created = await request(h.app)
          .post("/api/v1/admin/content/campaigns")
          .set(bearer(contentManager))
          .send(campaignBody())
          .expect(201);
        expect(created.body.campaign.pushStatus).toBe("NOT_CONFIGURED");
        const campaignId = created.body.campaign.id as string;

        const dispatched = await request(h.app)
          .post(
            `/api/v1/admin/content/campaigns/${campaignId}/dispatch`
          )
          .set(bearer(contentManager))
          .expect(200);
        expect(dispatched.body.campaign.status).toBe(
          "PARTIAL_NOT_CONFIGURED"
        );
        expect(dispatched.body.campaign.pushStatus).toBe("NOT_CONFIGURED");
        expect(dispatched.body.campaign.status).not.toBe("SENT");
        expect(dispatched.body.campaign.inAppDeliveredCount).toBe(1);

        const pushDelivery =
          await h.prisma.notificationDelivery.findFirstOrThrow({
            where: { campaignId, channel: "PUSH" },
          });
        expect(pushDelivery.status).toBe("NOT_CONFIGURED");
        expect(pushDelivery.deliveredAt).toBeNull();
        expect(pushDelivery.lastError).toBeTruthy();

        const retry = await request(h.app)
          .post(
            `/api/v1/admin/content/campaigns/${campaignId}/retry-push`
          )
          .set(bearer(contentManager));
        expect(retry.status).toBe(409);

        const processing = await new AdminContentCampaignService().processPendingPushDeliveries();
        expect(processing.providerStatus).toBe("NOT_CONFIGURED");
        expect(processing.processed).toBe(0);
      });
    } finally {
      if (originalFcmEnv === undefined) {
        delete process.env.FCM_SERVICE_ACCOUNT_JSON;
      } else {
        process.env.FCM_SERVICE_ACCOUNT_JSON = originalFcmEnv;
      }
    }
  }, 30_000);

  it("tracks provider delivery, retries, dead-letter and campaign retry only after real provider outcomes", async () => {
    await withHarness(async (h) => {
      const user = await createUser(h);
      const actor = await createDomainActor(h, "CONTENT_MANAGER");
      let behavior: FakePushBehavior = () => ({
        outcome: "RETRYABLE_FAILURE",
        provider: "FCM",
        providerStatusCode: 503,
        providerErrorCode: "UNAVAILABLE",
        errorMessage:
          "Authorization: Bearer secret-provider-token failed for user@example.com",
        retryAfterSeconds: 30,
      });
      const provider = new FakePushProvider((message, callNumber) =>
        behavior(message, callNumber)
      );
      const service = new AdminContentCampaignService(
        adminContentRepository,
        provider
      );

      const campaignInput: CreateCampaignInput = {
        titleBn: "AB08 Fake Provider",
        titleEn: "AB08 fake provider",
        bodyBn: "AB08 নিরাপদ বার্তা।",
        bodyEn: "Safe fake provider verification body.",
        targetRole: "ALL",
      };

      const retryCampaign = await service.createCampaign(
        campaignInput,
        actor,
        { requestId: randomUUID() }
      );
      expect(retryCampaign.pushStatus).toBe("PENDING");
      const dispatched = await service.dispatchCampaign(
        retryCampaign.id,
        {},
        actor,
        { requestId: randomUUID() }
      );
      expect(dispatched.campaign.status).toBe("PROCESSING");
      expect(dispatched.campaign.pushStatus).toBe("PENDING");
      expect(provider.sent).toHaveLength(0);

      let pushRow =
        await h.prisma.notificationDelivery.findFirstOrThrow({
          where: { campaignId: retryCampaign.id, channel: "PUSH" },
        });
      expect(pushRow.status).toBe("PENDING");
      expect(pushRow.attemptCount).toBe(0);
      expect(
        await h.prisma.notification.count({
          where: { campaignId: retryCampaign.id, userId: user.id },
        })
      ).toBe(1);

      behavior = (_message, callNumber) => {
        if (callNumber === 2) {
          throw new Error(
            "Provider socket failed for Authorization: Bearer secret-provider-token user@example.com"
          );
        }
        return {
          outcome: "RETRYABLE_FAILURE",
          provider: "FCM",
          providerStatusCode: 503,
          providerErrorCode: "UNAVAILABLE",
          errorMessage:
            "Authorization: Bearer secret-provider-token failed for user@example.com",
          retryAfterSeconds: 30,
        };
      };

      const firstProcessing =
        await service.processPendingPushDeliveries(25);
      expect(firstProcessing).toMatchObject({
        providerStatus: "AVAILABLE",
        processed: 1,
        delivered: 0,
        retryScheduled: 1,
        deadLetter: 0,
      });
      pushRow = await h.prisma.notificationDelivery.findUniqueOrThrow({
        where: { id: pushRow.id },
      });
      expect(pushRow.status).toBe("RETRY_PENDING");
      expect(pushRow.attemptCount).toBe(1);
      expect(pushRow.nextAttemptAt).toBeTruthy();
      expect(pushRow.lastError).not.toContain("secret-provider-token");
      expect(pushRow.lastError).not.toContain("user@example.com");
      expect(pushRow.lastError).toContain("[REDACTED");

      for (let attempt = 2; attempt <= 5; attempt += 1) {
        await h.prisma.notificationDelivery.update({
          where: { id: pushRow.id },
          data: { nextAttemptAt: new Date(Date.now() - 1_000) },
        });
        const processing = await service.processPendingPushDeliveries(25);
        expect(processing.processed).toBe(1);
        if (attempt < 5) {
          expect(processing.retryScheduled).toBe(1);
        } else {
          expect(processing.deadLetter).toBe(1);
        }
      }

      expect(provider.sent).toHaveLength(5);
      pushRow = await h.prisma.notificationDelivery.findUniqueOrThrow({
        where: { id: pushRow.id },
      });
      expect(pushRow.status).toBe("DEAD_LETTER");
      expect(pushRow.attemptCount).toBe(5);
      expect(pushRow.nextAttemptAt).toBeNull();
      const exhaustedCampaign =
        await h.prisma.notificationCampaign.findUniqueOrThrow({
          where: { id: retryCampaign.id },
        });
      expect(exhaustedCampaign.status).toBe("PARTIAL_FAILED");
      expect(exhaustedCampaign.pushStatus).toBe("FAILED");
      expect(exhaustedCampaign.pushLastError).not.toContain(
        "secret-provider-token"
      );

      behavior = () => ({
        outcome: "DELIVERED",
        provider: "FCM",
        providerMessageId: "fcm-success-message-1",
        providerStatusCode: 200,
      });
      const successCampaign = await service.createCampaign(
        campaignInput,
        actor,
        { requestId: randomUUID() }
      );
      const successDispatch = await service.dispatchCampaign(
        successCampaign.id,
        {},
        actor,
        { requestId: randomUUID() }
      );
      expect(successDispatch.campaign.status).toBe("PROCESSING");
      expect(provider.sent).toHaveLength(5);

      const successProcessing =
        await service.processPendingPushDeliveries(25);
      expect(successProcessing).toMatchObject({
        processed: 1,
        delivered: 1,
        failed: 0,
        deadLetter: 0,
      });
      const successfulPush =
        await h.prisma.notificationDelivery.findFirstOrThrow({
          where: { campaignId: successCampaign.id, channel: "PUSH" },
        });
      expect(successfulPush.status).toBe("DELIVERED");
      expect(successfulPush.providerMessageId).toBe(
        "fcm-success-message-1"
      );
      expect(successfulPush.deliveredAt).toBeTruthy();
      const sentCampaign =
        await h.prisma.notificationCampaign.findUniqueOrThrow({
          where: { id: successCampaign.id },
        });
      expect(sentCampaign.status).toBe("SENT");
      expect(sentCampaign.pushStatus).toBe("SENT");

      behavior = () => ({
        outcome: "PERMANENT_FAILURE",
        provider: "FCM",
        providerErrorCode: "INVALID_TOKEN",
        errorMessage: "Provider rejected the device token",
      });
      const recoverableCampaign = await service.createCampaign(
        campaignInput,
        actor,
        { requestId: randomUUID() }
      );
      await service.dispatchCampaign(
        recoverableCampaign.id,
        {},
        actor,
        { requestId: randomUUID() }
      );
      const failedProcessing =
        await service.processPendingPushDeliveries(25);
      expect(failedProcessing.failed).toBe(1);

      const requeued = await service.retryCampaignPush(
        recoverableCampaign.id,
        actor,
        { requestId: randomUUID() }
      );
      expect(requeued.requeuedCount).toBe(1);
      expect(requeued.campaign.status).toBe("PROCESSING");
      expect(requeued.campaign.pushStatus).toBe("PENDING");
      expect(
        await h.prisma.adminAuditLog.count({
          where: {
            action: "CAMPAIGN_PUSH_RETRY_QUEUED",
            targetId: recoverableCampaign.id,
          },
        })
      ).toBe(1);

      behavior = () => ({
        outcome: "DELIVERED",
        provider: "FCM",
        providerMessageId: "fcm-recovered-message-1",
        providerStatusCode: 200,
      });
      const recoveredProcessing =
        await service.processPendingPushDeliveries(25);
      expect(recoveredProcessing.delivered).toBe(1);
      const recoveredCampaign =
        await h.prisma.notificationCampaign.findUniqueOrThrow({
          where: { id: recoverableCampaign.id },
        });
      expect(recoveredCampaign.status).toBe("SENT");
      expect(recoveredCampaign.pushStatus).toBe("SENT");

      await expect(
        service.retryCampaignPush(recoverableCampaign.id, actor, {
          requestId: randomUUID(),
        })
      ).rejects.toThrow(/No failed or undelivered/i);
    });
  }, 30_000);
});
