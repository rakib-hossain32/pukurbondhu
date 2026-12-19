import {
  ContentEntityType,
  ContentLifecycleStatus,
  EntityStatus,
  SpeciesCategory,
  type Announcement,
  type Prisma,
  type Species,
} from "../../../../../generated/prisma/client.js";
import { writeAdminAuditLog } from "../../../../common/audit/admin-audit-writer.js";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../../../common/errors/app-error.js";
import type { AuthenticatedAdminUser } from "../../../../types/express.js";
import {
  assertContentEditable,
  assertContentTransition,
  initialLifecycleState,
} from "../domain/content-lifecycle.js";
import type {
  AdminAnnouncementDto,
  AdminContentRevisionDto,
  AdminSpeciesDto,
} from "../dto/content.dto.js";
import {
  toAdminAnnouncementDto,
  toAdminContentRevisionDto,
  toAdminSpeciesDto,
} from "../mappers/content.mapper.js";
import {
  adminContentRepository,
  type AdminContentRepository,
} from "../repositories/content.repository.js";
import type {
  ContentArchiveInput,
  ContentNoteInput,
  ContentReviewInput,
  CreateAnnouncementInput,
  UpdateAnnouncementInput,
  UpdateSpeciesInput,
  UpsertSpeciesInput,
} from "../validations/content.validation.js";

export interface ContentMutationContext {
  requestId: string;
  ip?: string;
}

function toJsonSnapshot(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function decimalToNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function assertReferenceRange(
  min: number | null,
  max: number | null
): void {
  if (min !== null && max !== null && min > max) {
    throw new ValidationError("Species reference pH range is invalid.", {
      referencePhMin: "referencePhMin must be less than or equal to referencePhMax",
    });
  }
}

function speciesSnapshot(record: Species): Record<string, unknown> {
  return {
    id: record.id,
    code: record.code,
    nameBn: record.nameBn,
    nameEn: record.nameEn,
    scientificName: record.scientificName,
    category: record.category,
    referencePhMin: record.referencePhMin?.toString() ?? null,
    referencePhMax: record.referencePhMax?.toString() ?? null,
    referenceDoMinMgL: record.referenceDoMinMgL?.toString() ?? null,
    advisoryNotesBn: record.advisoryNotesBn,
    advisorySource: record.advisorySource,
    isPublished: record.isPublished,
    status: record.status,
    lifecycleState: record.lifecycleState,
    version: record.version,
    updatedByAdminId: record.updatedByAdminId,
  };
}

function speciesAuditSummary(record: Species): Record<string, unknown> {
  return {
    code: record.code,
    isPublished: record.isPublished,
    status: record.status,
    lifecycleState: record.lifecycleState,
    version: record.version,
  };
}

function announcementSnapshot(
  record: Announcement
): Record<string, unknown> {
  return {
    id: record.id,
    titleBn: record.titleBn,
    titleEn: record.titleEn,
    bodyBn: record.bodyBn,
    bodyEn: record.bodyEn,
    category: record.category,
    audienceRole: record.audienceRole,
    isPublished: record.isPublished,
    publishAt: record.publishAt?.toISOString() ?? null,
    expiresAt: record.expiresAt?.toISOString() ?? null,
    lifecycleState: record.lifecycleState,
    version: record.version,
    createdByAdminId: record.createdByAdminId,
  };
}

function announcementAuditSummary(
  record: Announcement
): Record<string, unknown> {
  return {
    titleEn: record.titleEn,
    isPublished: record.isPublished,
    lifecycleState: record.lifecycleState,
    version: record.version,
    publishAt: record.publishAt?.toISOString() ?? null,
  };
}

export class AdminContentLifecycleService {
  constructor(
    private readonly repo: AdminContentRepository = adminContentRepository
  ) {}

  async listSpecies(): Promise<AdminSpeciesDto[]> {
    const species = await this.repo.findSpecies();
    return species.map(toAdminSpeciesDto);
  }

  async upsertSpecies(
    body: UpsertSpeciesInput,
    actor: AuthenticatedAdminUser,
    context: ContentMutationContext
  ): Promise<AdminSpeciesDto> {
    const species = await this.repo.withTransaction(async (tx) => {
      const existing = await this.repo.findSpeciesByCodeTx(tx, body.code);
      if (existing) {
        assertContentEditable(existing.lifecycleState);
      }
      const nextMin =
        body.referencePhMin !== undefined
          ? body.referencePhMin
          : decimalToNumber(existing?.referencePhMin);
      const nextMax =
        body.referencePhMax !== undefined
          ? body.referencePhMax
          : decimalToNumber(existing?.referencePhMax);
      assertReferenceRange(nextMin, nextMax);

      const lifecycleState = initialLifecycleState(body.isPublished);
      let saved: Species;
      if (existing) {
        saved = await this.repo.updateSpeciesWithVersionTx(
          tx,
          existing.id,
          existing.version,
          {
            nameBn: body.nameBn,
            nameEn: body.nameEn,
            scientificName: body.scientificName,
            category: body.category as SpeciesCategory,
            referencePhMin: body.referencePhMin,
            referencePhMax: body.referencePhMax,
            referenceDoMinMgL: body.referenceDoMinMgL,
            advisoryNotesBn: body.advisoryNotesBn,
            advisorySource: body.advisorySource,
            isPublished: lifecycleState === ContentLifecycleStatus.PUBLISHED,
            status: EntityStatus.ACTIVE,
            lifecycleState,
            updatedByAdminId: actor.id,
          }
        );
      } else {
        saved = await this.repo.createSpeciesTx(tx, {
          code: body.code,
          nameBn: body.nameBn,
          nameEn: body.nameEn,
          scientificName: body.scientificName,
          category: body.category as SpeciesCategory,
          referencePhMin: body.referencePhMin ?? null,
          referencePhMax: body.referencePhMax ?? null,
          referenceDoMinMgL: body.referenceDoMinMgL ?? null,
          advisoryNotesBn: body.advisoryNotesBn,
          advisorySource: body.advisorySource,
          isPublished: lifecycleState === ContentLifecycleStatus.PUBLISHED,
          status: EntityStatus.ACTIVE,
          lifecycleState,
          version: 1,
          updatedByAdminId: actor.id,
        });
      }

      await this.repo.createContentRevisionTx(tx, {
        contentType: ContentEntityType.SPECIES,
        contentId: saved.id,
        version: saved.version,
        action: "SPECIES_CATALOG_UPSERTED",
        fromState: existing?.lifecycleState ?? null,
        toState: saved.lifecycleState,
        snapshotJson: toJsonSnapshot(speciesSnapshot(saved)),
        changeNote: body.changeNote ?? null,
        changedByAdminId: actor.id,
      });

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "SPECIES_CATALOG_UPSERTED",
          targetType: "species",
          targetId: saved.id,
          reason: `Updated species ${saved.code}`,
          requestId: context.requestId,
          ip: context.ip,
          before: existing ? speciesAuditSummary(existing) : undefined,
          after: speciesAuditSummary(saved),
        },
        tx
      );

      return saved;
    });

    return toAdminSpeciesDto(species);
  }

  async updateSpecies(
    speciesId: string,
    body: UpdateSpeciesInput,
    actor: AuthenticatedAdminUser,
    context: ContentMutationContext
  ): Promise<AdminSpeciesDto> {
    const species = await this.repo.withTransaction(async (tx) => {
      const existing = await this.repo.findSpeciesByIdTx(tx, speciesId);
      if (!existing) {
        throw new NotFoundError("Species not found.");
      }
      assertContentEditable(existing.lifecycleState);
      if (
        body.expectedVersion !== undefined &&
        body.expectedVersion !== existing.version
      ) {
        throw new ConflictError(
          "Species content version does not match the current version."
        );
      }

      const nextMin =
        body.referencePhMin !== undefined
          ? body.referencePhMin
          : decimalToNumber(existing.referencePhMin);
      const nextMax =
        body.referencePhMax !== undefined
          ? body.referencePhMax
          : decimalToNumber(existing.referencePhMax);
      assertReferenceRange(nextMin, nextMax);

      const updateData: Prisma.SpeciesUncheckedUpdateInput = {
        updatedByAdminId: actor.id,
      };
      if (body.nameBn !== undefined) updateData.nameBn = body.nameBn;
      if (body.nameEn !== undefined) updateData.nameEn = body.nameEn;
      if (body.scientificName !== undefined) {
        updateData.scientificName = body.scientificName;
      }
      if (body.category !== undefined) {
        updateData.category = body.category as SpeciesCategory;
      }
      if (body.referencePhMin !== undefined) {
        updateData.referencePhMin = body.referencePhMin;
      }
      if (body.referencePhMax !== undefined) {
        updateData.referencePhMax = body.referencePhMax;
      }
      if (body.referenceDoMinMgL !== undefined) {
        updateData.referenceDoMinMgL = body.referenceDoMinMgL;
      }
      if (body.advisoryNotesBn !== undefined) {
        updateData.advisoryNotesBn = body.advisoryNotesBn;
      }
      if (body.advisorySource !== undefined) {
        updateData.advisorySource = body.advisorySource;
      }

      const saved = await this.repo.updateSpeciesWithVersionTx(
        tx,
        existing.id,
        existing.version,
        updateData
      );

      await this.repo.createContentRevisionTx(tx, {
        contentType: ContentEntityType.SPECIES,
        contentId: saved.id,
        version: saved.version,
        action: "CONTENT_EDITED",
        fromState: existing.lifecycleState,
        toState: saved.lifecycleState,
        snapshotJson: toJsonSnapshot(speciesSnapshot(saved)),
        changeNote: body.changeNote ?? null,
        changedByAdminId: actor.id,
      });

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "SPECIES_UPDATED",
          targetType: "species",
          targetId: saved.id,
          reason: "Species content edited",
          requestId: context.requestId,
          ip: context.ip,
          before: speciesAuditSummary(existing),
          after: speciesAuditSummary(saved),
        },
        tx
      );

      return saved;
    });

    return toAdminSpeciesDto(species);
  }

  async submitSpeciesReview(
    speciesId: string,
    body: ContentNoteInput,
    actor: AuthenticatedAdminUser,
    context: ContentMutationContext
  ): Promise<AdminSpeciesDto> {
    return this.transitionSpecies(speciesId, {
      targetState: ContentLifecycleStatus.IN_REVIEW,
      revisionAction: "CONTENT_SUBMITTED_FOR_REVIEW",
      auditAction: "CONTENT_SUBMITTED_FOR_REVIEW",
      reason: "Species content submitted for review",
      changeNote: body.note ?? null,
      actor,
      context,
    });
  }

  async reviewSpecies(
    speciesId: string,
    body: ContentReviewInput,
    actor: AuthenticatedAdminUser,
    context: ContentMutationContext
  ): Promise<AdminSpeciesDto> {
    const approved = body.decision === "APPROVE";
    if (!approved && !body.note?.trim()) {
      throw new ValidationError(
        "A review note is required when rejecting content.",
        { note: "note is required when rejecting content" }
      );
    }
    return this.transitionSpecies(speciesId, {
      targetState: approved
        ? ContentLifecycleStatus.APPROVED
        : ContentLifecycleStatus.REJECTED,
      revisionAction: approved ? "CONTENT_APPROVED" : "CONTENT_REJECTED",
      auditAction: approved ? "CONTENT_APPROVED" : "CONTENT_REJECTED",
      reason: approved
        ? "Species content approved"
        : "Species content rejected",
      changeNote: body.note ?? null,
      actor,
      context,
    });
  }

  async publishSpecies(
    speciesId: string,
    body: ContentNoteInput,
    actor: AuthenticatedAdminUser,
    context: ContentMutationContext
  ): Promise<AdminSpeciesDto> {
    return this.transitionSpecies(speciesId, {
      targetState: ContentLifecycleStatus.PUBLISHED,
      revisionAction: "CONTENT_PUBLISHED",
      auditAction: "CONTENT_PUBLISHED",
      reason: "Species content published",
      changeNote: body.note ?? null,
      actor,
      context,
    });
  }

  async archiveSpecies(
    speciesId: string,
    body: ContentArchiveInput,
    actor: AuthenticatedAdminUser,
    context: ContentMutationContext
  ): Promise<AdminSpeciesDto> {
    return this.transitionSpecies(speciesId, {
      targetState: ContentLifecycleStatus.ARCHIVED,
      revisionAction: "CONTENT_ARCHIVED",
      auditAction: "CONTENT_ARCHIVED",
      reason: body.reason,
      changeNote: body.reason,
      actor,
      context,
    });
  }

  async listSpeciesRevisions(
    speciesId: string,
    limit: number
  ): Promise<AdminContentRevisionDto[]> {
    const existing = await this.repo.findSpeciesById(speciesId);
    if (!existing) {
      throw new NotFoundError("Species not found.");
    }
    const revisions = await this.repo.findContentRevisions(
      ContentEntityType.SPECIES,
      speciesId,
      limit
    );
    return revisions.map(toAdminContentRevisionDto);
  }

  private async transitionSpecies(
    speciesId: string,
    params: {
      targetState: ContentLifecycleStatus;
      revisionAction: string;
      auditAction: string;
      reason: string;
      changeNote: string | null;
      actor: AuthenticatedAdminUser;
      context: ContentMutationContext;
    }
  ): Promise<AdminSpeciesDto> {
    const saved = await this.repo.withTransaction(async (tx) => {
      const existing = await this.repo.findSpeciesByIdTx(tx, speciesId);
      if (!existing) {
        throw new NotFoundError("Species not found.");
      }
      assertContentTransition(existing.lifecycleState, params.targetState);

      const updated = await this.repo.updateSpeciesWithVersionTx(
        tx,
        existing.id,
        existing.version,
        {
          lifecycleState: params.targetState,
          isPublished:
            params.targetState === ContentLifecycleStatus.PUBLISHED,
          status:
            params.targetState === ContentLifecycleStatus.ARCHIVED
              ? EntityStatus.ARCHIVED
              : EntityStatus.ACTIVE,
          updatedByAdminId: params.actor.id,
        }
      );

      await this.repo.createContentRevisionTx(tx, {
        contentType: ContentEntityType.SPECIES,
        contentId: updated.id,
        version: updated.version,
        action: params.revisionAction,
        fromState: existing.lifecycleState,
        toState: updated.lifecycleState,
        snapshotJson: toJsonSnapshot(speciesSnapshot(updated)),
        changeNote: params.changeNote,
        changedByAdminId: params.actor.id,
      });

      await writeAdminAuditLog(
        {
          adminId: params.actor.id,
          action: params.auditAction,
          targetType: "species",
          targetId: updated.id,
          reason: params.reason,
          requestId: params.context.requestId,
          ip: params.context.ip,
          before: speciesAuditSummary(existing),
          after: speciesAuditSummary(updated),
        },
        tx
      );

      return updated;
    });

    return toAdminSpeciesDto(saved);
  }

  async listAnnouncements(): Promise<AdminAnnouncementDto[]> {
    const announcements = await this.repo.findAnnouncements(50);
    return announcements.map(toAdminAnnouncementDto);
  }

  async createAnnouncement(
    body: CreateAnnouncementInput,
    actor: AuthenticatedAdminUser,
    context: ContentMutationContext
  ): Promise<AdminAnnouncementDto> {
    const now = new Date();
    if (body.expiresAt && body.expiresAt <= now) {
      throw new ValidationError(
        "Announcement expiry must be in the future.",
        { expiresAt: "expiresAt must be in the future." }
      );
    }

    const announcement = await this.repo.withTransaction(async (tx) => {
      const lifecycleState = initialLifecycleState(body.isPublished);
      const isPublished =
        lifecycleState === ContentLifecycleStatus.PUBLISHED;
      const created = await this.repo.createAnnouncementTx(tx, {
        titleBn: body.titleBn,
        titleEn: body.titleEn,
        bodyBn: body.bodyBn,
        bodyEn: body.bodyEn,
        category: body.category,
        audienceRole: body.audienceRole,
        isPublished,
        publishAt: isPublished ? now : null,
        expiresAt: body.expiresAt ?? null,
        lifecycleState,
        version: 1,
        createdByAdminId: actor.id,
      });

      await this.repo.createContentRevisionTx(tx, {
        contentType: ContentEntityType.ANNOUNCEMENT,
        contentId: created.id,
        version: created.version,
        action: "ANNOUNCEMENT_CREATED",
        fromState: null,
        toState: created.lifecycleState,
        snapshotJson: toJsonSnapshot(announcementSnapshot(created)),
        changeNote: null,
        changedByAdminId: actor.id,
      });

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "ANNOUNCEMENT_CREATED",
          targetType: "announcement",
          targetId: created.id,
          reason: isPublished
            ? "Published platform advisory"
            : "Created draft platform advisory",
          requestId: context.requestId,
          ip: context.ip,
          after: announcementAuditSummary(created),
        },
        tx
      );

      return created;
    });

    return toAdminAnnouncementDto(announcement);
  }

  async updateAnnouncement(
    announcementId: string,
    body: UpdateAnnouncementInput,
    actor: AuthenticatedAdminUser,
    context: ContentMutationContext
  ): Promise<AdminAnnouncementDto> {
    if (body.expiresAt && body.expiresAt <= new Date()) {
      throw new ValidationError(
        "Announcement expiry must be in the future.",
        { expiresAt: "expiresAt must be in the future." }
      );
    }

    const announcement = await this.repo.withTransaction(async (tx) => {
      const existing = await this.repo.findAnnouncementByIdTx(
        tx,
        announcementId
      );
      if (!existing) {
        throw new NotFoundError("Announcement not found.");
      }
      assertContentEditable(existing.lifecycleState);
      if (
        body.expectedVersion !== undefined &&
        body.expectedVersion !== existing.version
      ) {
        throw new ConflictError(
          "Announcement content version does not match the current version."
        );
      }

      const updateData: Prisma.AnnouncementUncheckedUpdateInput = {};
      if (body.titleBn !== undefined) updateData.titleBn = body.titleBn;
      if (body.titleEn !== undefined) updateData.titleEn = body.titleEn;
      if (body.bodyBn !== undefined) updateData.bodyBn = body.bodyBn;
      if (body.bodyEn !== undefined) updateData.bodyEn = body.bodyEn;
      if (body.category !== undefined) updateData.category = body.category;
      if (body.audienceRole !== undefined) {
        updateData.audienceRole = body.audienceRole;
      }
      if (body.expiresAt !== undefined) {
        updateData.expiresAt = body.expiresAt;
      }

      const saved = await this.repo.updateAnnouncementWithVersionTx(
        tx,
        existing.id,
        existing.version,
        updateData
      );

      await this.repo.createContentRevisionTx(tx, {
        contentType: ContentEntityType.ANNOUNCEMENT,
        contentId: saved.id,
        version: saved.version,
        action: "CONTENT_EDITED",
        fromState: existing.lifecycleState,
        toState: saved.lifecycleState,
        snapshotJson: toJsonSnapshot(announcementSnapshot(saved)),
        changeNote: body.changeNote ?? null,
        changedByAdminId: actor.id,
      });

      await writeAdminAuditLog(
        {
          adminId: actor.id,
          action: "ANNOUNCEMENT_UPDATED",
          targetType: "announcement",
          targetId: saved.id,
          reason: "Announcement content edited",
          requestId: context.requestId,
          ip: context.ip,
          before: announcementAuditSummary(existing),
          after: announcementAuditSummary(saved),
        },
        tx
      );

      return saved;
    });

    return toAdminAnnouncementDto(announcement);
  }

  async submitAnnouncementReview(
    announcementId: string,
    body: ContentNoteInput,
    actor: AuthenticatedAdminUser,
    context: ContentMutationContext
  ): Promise<AdminAnnouncementDto> {
    return this.transitionAnnouncement(announcementId, {
      targetState: ContentLifecycleStatus.IN_REVIEW,
      revisionAction: "CONTENT_SUBMITTED_FOR_REVIEW",
      auditAction: "CONTENT_SUBMITTED_FOR_REVIEW",
      reason: "Announcement content submitted for review",
      changeNote: body.note ?? null,
      actor,
      context,
    });
  }

  async reviewAnnouncement(
    announcementId: string,
    body: ContentReviewInput,
    actor: AuthenticatedAdminUser,
    context: ContentMutationContext
  ): Promise<AdminAnnouncementDto> {
    const approved = body.decision === "APPROVE";
    if (!approved && !body.note?.trim()) {
      throw new ValidationError(
        "A review note is required when rejecting content.",
        { note: "note is required when rejecting content" }
      );
    }
    return this.transitionAnnouncement(announcementId, {
      targetState: approved
        ? ContentLifecycleStatus.APPROVED
        : ContentLifecycleStatus.REJECTED,
      revisionAction: approved ? "CONTENT_APPROVED" : "CONTENT_REJECTED",
      auditAction: approved ? "CONTENT_APPROVED" : "CONTENT_REJECTED",
      reason: approved
        ? "Announcement content approved"
        : "Announcement content rejected",
      changeNote: body.note ?? null,
      actor,
      context,
    });
  }

  async publishAnnouncement(
    announcementId: string,
    body: ContentNoteInput,
    actor: AuthenticatedAdminUser,
    context: ContentMutationContext
  ): Promise<AdminAnnouncementDto> {
    return this.transitionAnnouncement(announcementId, {
      targetState: ContentLifecycleStatus.PUBLISHED,
      revisionAction: "CONTENT_PUBLISHED",
      auditAction: "CONTENT_PUBLISHED",
      reason: "Announcement content published",
      changeNote: body.note ?? null,
      actor,
      context,
    });
  }

  async archiveAnnouncement(
    announcementId: string,
    body: ContentArchiveInput,
    actor: AuthenticatedAdminUser,
    context: ContentMutationContext
  ): Promise<AdminAnnouncementDto> {
    return this.transitionAnnouncement(announcementId, {
      targetState: ContentLifecycleStatus.ARCHIVED,
      revisionAction: "CONTENT_ARCHIVED",
      auditAction: "CONTENT_ARCHIVED",
      reason: body.reason,
      changeNote: body.reason,
      actor,
      context,
    });
  }

  async listAnnouncementRevisions(
    announcementId: string,
    limit: number
  ): Promise<AdminContentRevisionDto[]> {
    const existing = await this.repo.findAnnouncementById(announcementId);
    if (!existing) {
      throw new NotFoundError("Announcement not found.");
    }
    const revisions = await this.repo.findContentRevisions(
      ContentEntityType.ANNOUNCEMENT,
      announcementId,
      limit
    );
    return revisions.map(toAdminContentRevisionDto);
  }

  private async transitionAnnouncement(
    announcementId: string,
    params: {
      targetState: ContentLifecycleStatus;
      revisionAction: string;
      auditAction: string;
      reason: string;
      changeNote: string | null;
      actor: AuthenticatedAdminUser;
      context: ContentMutationContext;
    }
  ): Promise<AdminAnnouncementDto> {
    const saved = await this.repo.withTransaction(async (tx) => {
      const existing = await this.repo.findAnnouncementByIdTx(
        tx,
        announcementId
      );
      if (!existing) {
        throw new NotFoundError("Announcement not found.");
      }
      assertContentTransition(existing.lifecycleState, params.targetState);

      const now = new Date();
      if (
        params.targetState === ContentLifecycleStatus.PUBLISHED &&
        existing.expiresAt &&
        existing.expiresAt <= now
      ) {
        throw new ConflictError(
          "An expired announcement cannot be published."
        );
      }

      const updateData: Prisma.AnnouncementUncheckedUpdateInput = {
        lifecycleState: params.targetState,
        isPublished:
          params.targetState === ContentLifecycleStatus.PUBLISHED,
      };
      if (params.targetState === ContentLifecycleStatus.PUBLISHED) {
        updateData.publishAt = existing.publishAt ?? now;
      }

      const updated = await this.repo.updateAnnouncementWithVersionTx(
        tx,
        existing.id,
        existing.version,
        updateData
      );

      await this.repo.createContentRevisionTx(tx, {
        contentType: ContentEntityType.ANNOUNCEMENT,
        contentId: updated.id,
        version: updated.version,
        action: params.revisionAction,
        fromState: existing.lifecycleState,
        toState: updated.lifecycleState,
        snapshotJson: toJsonSnapshot(announcementSnapshot(updated)),
        changeNote: params.changeNote,
        changedByAdminId: params.actor.id,
      });

      await writeAdminAuditLog(
        {
          adminId: params.actor.id,
          action: params.auditAction,
          targetType: "announcement",
          targetId: updated.id,
          reason: params.reason,
          requestId: params.context.requestId,
          ip: params.context.ip,
          before: announcementAuditSummary(existing),
          after: announcementAuditSummary(updated),
        },
        tx
      );

      return updated;
    });

    return toAdminAnnouncementDto(saved);
  }
}

export const adminContentLifecycleService =
  new AdminContentLifecycleService();
