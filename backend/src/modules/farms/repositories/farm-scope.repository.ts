import { FarmRole } from "../../../../generated/prisma/client.js";
import { getPrisma } from "../../../database/prisma-client.js";

export interface FarmAccessRecord {
  id: string;
  ownerUserId: string;
  status: string;
}

export interface FarmMemberScopeRecord {
  id: string;
  role: FarmRole;
  pondScopes: Array<{ pondId: string }>;
}

export interface ResolvedScopeTarget {
  farmId: string;
  pondId?: string;
}

export class FarmScopeRepository {
  findFarmById(farmId: string): Promise<FarmAccessRecord | null> {
    return getPrisma().farm.findUnique({
      where: { id: farmId },
      select: { id: true, ownerUserId: true, status: true },
    });
  }

  findActiveMemberWithScopes(
    farmId: string,
    userId: string
  ): Promise<FarmMemberScopeRecord | null> {
    return getPrisma().farmMember.findFirst({
      where: {
        farmId,
        userId,
        inviteStatus: "ACCEPTED",
        status: "ACTIVE",
      },
      include: {
        pondScopes: { select: { pondId: true } },
      },
    });
  }

  findPondScope(pondId: string): Promise<{ farmId: string } | null> {
    return getPrisma().pond.findUnique({
      where: { id: pondId },
      select: { farmId: true },
    });
  }

  findCycleScope(cycleId: string): Promise<{ farmId: string; pondId: string } | null> {
    return getPrisma().cultureCycle.findUnique({
      where: { id: cycleId },
      select: { farmId: true, pondId: true },
    });
  }

  findHarvestScope(harvestId: string): Promise<{ farmId: string; pondId: string } | null> {
    return getPrisma().harvest.findUnique({
      where: { id: harvestId },
      select: { farmId: true, pondId: true },
    });
  }

  findSaleScope(saleId: string): Promise<{ farmId: string; pondId: string | null } | null> {
    return getPrisma().sale.findUnique({
      where: { id: saleId },
      select: { farmId: true, pondId: true },
    });
  }

  findExpenseScope(expenseId: string): Promise<{ farmId: string; pondId: string | null } | null> {
    return getPrisma().expense.findUnique({
      where: { id: expenseId },
      select: { farmId: true, pondId: true },
    });
  }
}

export const farmScopeRepository = new FarmScopeRepository();
