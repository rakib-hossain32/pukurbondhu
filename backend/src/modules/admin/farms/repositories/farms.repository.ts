import type {
  PlatformVerificationDecision,
  Prisma,
} from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type { ListAdminFarmsQuery } from "../validations/farms.validation.js";

const VERIFICATION_REVIEWER_SELECT = {
  id: true,
  displayName: true,
  role: { select: { code: true } },
} as const;

export interface FarmActivityRawRow {
  source: string;
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  result: string;
  createdAt: Date | string;
  actorId: string | null;
  actorName: string | null;
  actorRoleCode: string | null;
  detailsBefore: unknown;
  detailsAfter: unknown;
}

export class AdminFarmsRepository {
  withTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return getPrisma().$transaction(fn);
  }

  async searchFarms(query: ListAdminFarmsQuery) {
    const prisma = getPrisma();
    const where: Prisma.FarmWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.district
        ? { districtBn: { contains: query.district, mode: "insensitive" } }
        : {}),
      ...(query.q
        ? {
            OR: [
              { nameBn: { contains: query.q, mode: "insensitive" } },
              { nameEn: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [total, farms] = await Promise.all([
      prisma.farm.count({ where }),
      prisma.farm.findMany({
        where,
        select: {
          id: true,
          nameBn: true,
          nameEn: true,
          districtBn: true,
          upazilaBn: true,
          status: true,
          createdAt: true,
          subscription: { select: { plan: true, status: true } },
          _count: { select: { ponds: true, cultureCycles: true, members: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return { total, farms };
  }

  findFarmById(farmId: string) {
    return getPrisma().farm.findUnique({
      where: { id: farmId },
      select: { id: true },
    });
  }

  findFarmDetailById(farmId: string) {
    return getPrisma().farm.findUnique({
      where: { id: farmId },
      select: {
        id: true,
        ownerUserId: true,
        nameBn: true,
        nameEn: true,
        districtBn: true,
        upazilaBn: true,
        addressBn: true,
        farmTypeBn: true,
        currency: true,
        status: true,
        version: true,
        createdAt: true,
        updatedAt: true,
        owner: {
          select: {
            id: true,
            displayNameBn: true,
            displayNameEn: true,
            phone: true,
            status: true,
          },
        },
        subscription: { select: { plan: true, status: true } },
        _count: { select: { ponds: true, cultureCycles: true, members: true } },
      },
    });
  }

  findFarmMembersById(farmId: string) {
    return getPrisma().farm.findUnique({
      where: { id: farmId },
      select: {
        id: true,
        ownerUserId: true,
        owner: {
          select: {
            id: true,
            displayNameBn: true,
            displayNameEn: true,
            phone: true,
            status: true,
          },
        },
        members: {
          select: {
            id: true,
            userId: true,
            nameBn: true,
            phone: true,
            role: true,
            inviteStatus: true,
            status: true,
            createdAt: true,
            updatedAt: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });
  }

  async findFarmForStatusTx(tx: Prisma.TransactionClient, farmId: string) {
    await tx.$queryRaw`
      SELECT "id" FROM "farms" WHERE "id" = ${farmId}::uuid FOR UPDATE
    `;
    return tx.farm.findUnique({
      where: { id: farmId },
      select: {
        id: true,
        nameBn: true,
        nameEn: true,
        status: true,
        version: true,
        updatedAt: true,
        owner: { select: { id: true, status: true } },
      },
    });
  }

  async findFarmForVerificationTx(tx: Prisma.TransactionClient, farmId: string) {
    await tx.$queryRaw`
      SELECT "id" FROM "farms" WHERE "id" = ${farmId}::uuid FOR UPDATE
    `;
    return tx.farm.findUnique({
      where: { id: farmId },
      select: { id: true, status: true },
    });
  }

  updateFarmStatusAtomicTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      expectedStatus: "ACTIVE" | "ARCHIVED";
      status: "ACTIVE" | "ARCHIVED";
    }
  ) {
    return tx.farm
      .updateMany({
        where: { id: params.farmId, status: params.expectedStatus },
        data: {
          status: params.status,
          version: { increment: 1 },
        },
      })
      .then(async (result) => {
        if (result.count !== 1) {
          return null;
        }
        return tx.farm.findUniqueOrThrow({
          where: { id: params.farmId },
          select: {
            id: true,
            nameBn: true,
            nameEn: true,
            status: true,
            version: true,
            updatedAt: true,
          },
        });
      });
  }

  findLatestFarmVerification(farmId: string) {
    return getPrisma().platformVerificationRecord.findFirst({
      where: { targetType: "FARM", targetId: farmId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { verifiedByAdmin: { select: VERIFICATION_REVIEWER_SELECT } },
    });
  }

  findLatestFarmVerificationTx(tx: Prisma.TransactionClient, farmId: string) {
    return tx.platformVerificationRecord.findFirst({
      where: { targetType: "FARM", targetId: farmId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { verifiedByAdmin: { select: VERIFICATION_REVIEWER_SELECT } },
    });
  }

  createFarmVerificationRecordTx(
    tx: Prisma.TransactionClient,
    params: {
      farmId: string;
      decision: PlatformVerificationDecision;
      evidenceReference: string;
      reason: string;
      adminId: string;
    }
  ) {
    return tx.platformVerificationRecord.create({
      data: {
        targetType: "FARM",
        targetId: params.farmId,
        decision: params.decision,
        evidenceReference: params.evidenceReference,
        reason: params.reason,
        verifiedByAdminId: params.adminId,
      },
      include: { verifiedByAdmin: { select: VERIFICATION_REVIEWER_SELECT } },
    });
  }

  async findFarmActivityPage(
    farmId: string,
    query: { page: number; pageSize: number }
  ) {
    const prisma = getPrisma();
    const offset = (query.page - 1) * query.pageSize;

    const [adminCount, farmAuditCount, rows] = await Promise.all([
      prisma.adminAuditLog.count({
        where: { targetType: "farm", targetId: farmId },
      }),
      prisma.auditEvent.count({ where: { farmId } }),
      prisma.$queryRaw<FarmActivityRawRow[]>`
        WITH combined AS (
          SELECT
            'ADMIN_AUDIT'::text AS "source",
            a."id"::text AS "id",
            a."action" AS "action",
            a."targetType" AS "targetType",
            a."targetId" AS "targetId",
            a."reason" AS "reason",
            a."result"::text AS "result",
            a."createdAt" AS "createdAt",
            aa."id"::text AS "actorId",
            aa."displayName" AS "actorName",
            r."code"::text AS "actorRoleCode",
            a."beforeJson" AS "detailsBefore",
            a."afterJson" AS "detailsAfter"
          FROM "admin_audit_logs" a
          LEFT JOIN "admin_accounts" aa ON aa."id" = a."adminId"
          LEFT JOIN "admin_roles" r ON r."id" = aa."roleId"
          WHERE a."targetType" = 'farm' AND a."targetId" = ${farmId}

          UNION ALL

          SELECT
            'FARM_AUDIT'::text,
            e."id"::text,
            e."actionBn",
            e."entityType",
            e."entityId",
            e."reasonBn",
            'SUCCESS'::text,
            e."createdAt",
            e."actorUserId"::text,
            e."actorNameBn",
            NULL::text,
            e."previousJson",
            e."nextJson"
          FROM "audit_events" e
          WHERE e."farmId" = ${farmId}::uuid
        )
        SELECT * FROM combined
        ORDER BY "createdAt" DESC, "source" DESC, "id" DESC
        LIMIT ${query.pageSize} OFFSET ${offset}
      `,
    ]);

    return { total: adminCount + farmAuditCount, rows };
  }

  findFarmSupportInspectView(farmId: string) {
    return getPrisma().farm.findUnique({
      where: { id: farmId },
      select: {
        id: true,
        nameBn: true,
        nameEn: true,
        districtBn: true,
        upazilaBn: true,
        status: true,
        ponds: {
          select: { id: true, nameBn: true, status: true, areaUnit: true },
        },
        syncOperations: {
          where: { status: { in: ["FAILED", "CONFLICT"] } },
          select: {
            id: true,
            entityType: true,
            status: true,
            errorMessage: true,
            createdAt: true,
          },
          take: 20,
        },
      },
    });
  }
}

export const adminFarmsRepository = new AdminFarmsRepository();
