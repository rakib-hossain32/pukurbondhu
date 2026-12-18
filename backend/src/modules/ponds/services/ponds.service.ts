import { AreaUnit, FarmRole, type Prisma } from "../../../../generated/prisma/client.js";
import { toAreaDecimal } from "../../../common/domain/calculations.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../../common/errors/app-error.js";
import type {
  AuthenticatedMobileUser,
  FarmAuthContext,
} from "../../../types/express.js";
import type { PondDto, PondListCountsDto } from "../dto/ponds.dto.js";
import { toPondDto } from "../mappers/ponds.mapper.js";
import {
  pondsRepository,
  type PondsRepository,
} from "../repositories/ponds.repository.js";
import type {
  CreatePondInput,
  ListPondsQuery,
  UpdatePondInput,
} from "../validations/ponds.validation.js";

export class PondsService {
  constructor(private readonly repo: PondsRepository = pondsRepository) {}

  async listPonds(
    farmId: string,
    ctx: FarmAuthContext,
    query: ListPondsQuery
  ): Promise<{ ponds: PondDto[]; counts: PondListCountsDto }> {
    const scopedIds =
      ctx.role === FarmRole.WORKER ? ctx.assignedPondIds ?? [] : undefined;

    const allScopedPonds = await this.repo.findPondsWithActiveCycles(
      farmId,
      scopedIds
    );

    const counts: PondListCountsDto = {
      all: allScopedPonds.length,
      active: allScopedPonds.filter((p) => p.status === "ACTIVE").length,
      archived: allScopedPonds.filter((p) => p.status === "ARCHIVED").length,
      activeCycle: allScopedPonds.filter((p) => p.cycles.length > 0).length,
    };

    const search = query.q?.trim().toLowerCase() ?? "";
    const filtered = allScopedPonds.filter((p) => {
      if (query.status && p.status !== query.status) {
        return false;
      }
      if (search) {
        const hay = `${p.nameBn} ${p.nameEn} ${p.cycles[0]?.speciesBn ?? ""} ${p.cycles[0]?.speciesEn ?? ""}`.toLowerCase();
        return hay.includes(search);
      }
      return true;
    });

    return {
      ponds: filtered.map(toPondDto),
      counts,
    };
  }

  async createPond(
    farmId: string,
    actor: AuthenticatedMobileUser,
    body: CreatePondInput,
    requestId: string
  ): Promise<PondDto> {
    const areaDecimal = toAreaDecimal(body.areaValue, body.areaUnit as AreaUnit);
    const created = await this.repo.withTransaction(async (tx) => {
      const pond = await this.repo.createPondTx(tx, farmId, body, areaDecimal);
      await this.repo.createPondAuditEventTx(tx, {
        farmId,
        pondId: pond.id,
        actorUserId: actor.id,
        actorNameBn: actor.displayNameBn,
        nextJson: pond as unknown as Prisma.InputJsonValue,
        requestId,
      });
      return pond;
    });
    return toPondDto(created);
  }

  async updatePondInTx(
    tx: Prisma.TransactionClient,
    params: {
      pondId: string;
      expectedFarmId?: string;
      body: UpdatePondInput;
    }
  ): Promise<PondDto> {
    const existing = await this.repo.findPondByIdTx(tx, params.pondId);
    if (!existing) {
      throw new NotFoundError("পুকুরটি খুঁজে পাওয়া যায়নি।");
    }
    if (params.expectedFarmId && existing.farmId !== params.expectedFarmId) {
      throw new ForbiddenError(
        "অন্য খামারের পুকুর হালনাগাদ করা যাবে না।",
        "CROSS_FARM_FORBIDDEN"
      );
    }

    const nextValue = params.body.areaValue ?? Number(existing.areaValue);
    const nextUnit =
      (params.body.areaUnit as AreaUnit | undefined) ?? existing.areaUnit;
    const areaDecimal = toAreaDecimal(nextValue, nextUnit);

    const { baseVersion, ...fields } = params.body;
    const updated = await this.repo.updatePondAtomicVersionTx(
      tx,
      params.pondId,
      fields,
      areaDecimal,
      baseVersion
    );

    if (!updated) {
      const latest = await this.repo.findPondByIdTx(tx, params.pondId);
      throw new ConflictError("পুকুরের তথ্যে সংস্করণ বিরোধ রয়েছে।", {
        serverVersion: latest?.version ?? existing.version,
        serverRecord: latest ?? existing,
      });
    }

    return toPondDto(updated);
  }

  async updatePond(pondId: string, body: UpdatePondInput): Promise<PondDto> {
    return this.repo.withTransaction((tx) =>
      this.updatePondInTx(tx, { pondId, body })
    );
  }
}

export const pondsService = new PondsService();
