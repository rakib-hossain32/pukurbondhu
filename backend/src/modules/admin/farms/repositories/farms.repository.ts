import type { Prisma } from "../../../../../generated/prisma/client.js";
import { getPrisma } from "../../../../database/prisma-client.js";
import type { ListAdminFarmsQuery } from "../validations/farms.validation.js";

export class AdminFarmsRepository {
  async searchFarms(query: ListAdminFarmsQuery) {
    const prisma = getPrisma();
    const where: Prisma.FarmWhereInput = {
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

  findAdminById(adminId: string) {
    return getPrisma().adminAccount.findUnique({
      where: { id: adminId },
      select: { id: true, status: true },
    });
  }

  findTicketById(ticketId: string) {
    return getPrisma().supportTicket.findUnique({
      where: { id: ticketId },
      select: { id: true },
    });
  }

  createSupportAccessGrant(data: {
    adminId: string;
    farmId: string;
    ticketId?: string;
    reason: string;
    grantedByAdminId: string;
    expiresAt: Date;
  }) {
    return getPrisma().supportAccessGrant.create({ data });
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
