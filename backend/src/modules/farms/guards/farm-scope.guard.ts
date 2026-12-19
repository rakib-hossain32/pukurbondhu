import type { NextFunction, Request, Response } from "express";
import { FarmRole } from "../../../../generated/prisma/client.js";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "../../../common/errors/app-error.js";
import { getOptionalUuidParam } from "../../../common/validation/params.js";
import { farmScopeRepository } from "../repositories/farm-scope.repository.js";

export type FarmDomainAction =
  | "farm_read"
  | "farm_write"
  | "pond_read"
  | "pond_write"
  | "cycle_read"
  | "cycle_write"
  | "stocking_write"
  | "feed_read"
  | "feed_log"
  | "inventory_manage"
  | "water_log"
  | "mortality_log"
  | "growth_log"
  | "finance_read"
  | "finance_write"
  | "finance_void"
  | "harvest_write"
  | "reports_ops"
  | "reports_finance"
  | "team_manage"
  | "task_manage"
  | "task_complete"
  | "sync_write";

const ROLE_ALLOWED_ACTIONS: Record<FarmRole, Set<FarmDomainAction>> = {
  OWNER: new Set<FarmDomainAction>([
    "farm_read",
    "farm_write",
    "pond_read",
    "pond_write",
    "cycle_read",
    "cycle_write",
    "stocking_write",
    "feed_read",
    "feed_log",
    "inventory_manage",
    "water_log",
    "mortality_log",
    "growth_log",
    "finance_read",
    "finance_write",
    "finance_void",
    "harvest_write",
    "reports_ops",
    "reports_finance",
    "team_manage",
    "task_manage",
    "task_complete",
    "sync_write",
  ]),
  MANAGER: new Set<FarmDomainAction>([
    "farm_read",
    "pond_read",
    "pond_write",
    "cycle_read",
    "cycle_write",
    "stocking_write",
    "feed_read",
    "feed_log",
    "inventory_manage",
    "water_log",
    "mortality_log",
    "growth_log",
    "harvest_write",
    "reports_ops",
    "task_manage",
    "task_complete",
    "sync_write",
  ]),
  WORKER: new Set<FarmDomainAction>([
    "farm_read",
    "pond_read",
    "cycle_read",
    "feed_read",
    "feed_log",
    "water_log",
    "mortality_log",
    "task_complete",
    "sync_write",
  ]),
  ACCOUNTANT: new Set<FarmDomainAction>([
    "farm_read",
    "pond_read",
    "cycle_read",
    "feed_read",
    "inventory_manage",
    "finance_read",
    "finance_write",
    "finance_void",
    "reports_finance",
    "sync_write",
  ]),
};

export async function resolveFarmMembership(
  userId: string,
  farmId: string
): Promise<{
  role: FarmRole;
  memberId: string | null;
  assignedPondIds: string[] | null;
}> {
  const farm = await farmScopeRepository.findFarmById(farmId);

  if (!farm) {
    throw new NotFoundError("খামারটি খুঁজে পাওয়া যায়নি।");
  }

  if (farm.ownerUserId === userId) {
    return { role: FarmRole.OWNER, memberId: null, assignedPondIds: null };
  }

  const member = await farmScopeRepository.findActiveMemberWithScopes(farmId, userId);

  if (!member) {
    throw new ForbiddenError(
      "এই খামারের তথ্যে আপনার প্রবেশাধিকার নেই।",
      "CROSS_FARM_FORBIDDEN"
    );
  }

  return {
    role: member.role,
    memberId: member.id,
    assignedPondIds:
      member.role === FarmRole.WORKER
        ? member.pondScopes.map((s) => s.pondId)
        : null,
  };
}

export function assertFarmActionAllowed(
  role: FarmRole,
  action: FarmDomainAction
): void {
  if (!ROLE_ALLOWED_ACTIONS[role].has(action)) {
    throw new ForbiddenError(
      `${role} ভূমিকার জন্য এই কার্যক্রম অনুমোদিত নয়।`,
      "ROLE_PERMISSION_DENIED"
    );
  }
}

export function assertPondInScope(
  assignedPondIds: string[] | null,
  pondId: string
): void {
  if (assignedPondIds !== null && !assignedPondIds.includes(pondId)) {
    throw new ForbiddenError(
      "কর্মী হিসেবে কেবল নির্ধারিত পুকুরের তথ্য দেখতে বা লিখতে পারবেন।",
      "POND_SCOPE_DENIED"
    );
  }
}

export function requireFarmAction(action: FarmDomainAction) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }

      let farmId = getOptionalUuidParam(req, "farmId");
      const paramPondId = getOptionalUuidParam(req, "pondId");
      const paramCycleId = getOptionalUuidParam(req, "cycleId");
      const paramHarvestId = getOptionalUuidParam(req, "harvestId");
      const paramSaleId = getOptionalUuidParam(req, "saleId");
      const paramExpenseId = getOptionalUuidParam(req, "expenseId");
      let resolvedPondId =
        paramPondId ?? (typeof req.body?.pondId === "string" ? req.body.pondId : undefined);

      if (!farmId && paramPondId) {
        const pond = await farmScopeRepository.findPondScope(paramPondId);
        if (!pond) {
          throw new NotFoundError("পুকুরটি খুঁজে পাওয়া যায়নি।");
        }
        farmId = pond.farmId;
        resolvedPondId = paramPondId;
      }

      if (!farmId && paramCycleId) {
        const cycle = await farmScopeRepository.findCycleScope(paramCycleId);
        if (!cycle) {
          throw new NotFoundError("চাষ চক্রটি খুঁজে পাওয়া যায়নি।");
        }
        farmId = cycle.farmId;
        resolvedPondId = resolvedPondId ?? cycle.pondId;
      }

      if (!farmId && paramHarvestId) {
        const harvest = await farmScopeRepository.findHarvestScope(paramHarvestId);
        if (!harvest) {
          throw new NotFoundError("আহরণ রেকর্ডটি খুঁজে পাওয়া যায়নি।");
        }
        farmId = harvest.farmId;
        resolvedPondId = resolvedPondId ?? harvest.pondId;
      }

      if (!farmId && paramSaleId) {
        const sale = await farmScopeRepository.findSaleScope(paramSaleId);
        if (!sale) {
          throw new NotFoundError("বিক্রি রেকর্ডটি খুঁজে পাওয়া যায়নি।");
        }
        farmId = sale.farmId;
        resolvedPondId = resolvedPondId ?? sale.pondId ?? undefined;
      }

      if (!farmId && paramExpenseId) {
        const expense = await farmScopeRepository.findExpenseScope(paramExpenseId);
        if (!expense) {
          throw new NotFoundError("খরচ রেকর্ডটি খুঁজে পাওয়া যায়নি।");
        }
        farmId = expense.farmId;
        resolvedPondId = resolvedPondId ?? expense.pondId ?? undefined;
      }

      if (!farmId) {
        throw new NotFoundError("সংশ্লিষ্ট খামার নির্ধারণ করা যায়নি।");
      }

      const membership = await resolveFarmMembership(req.mobileUser.id, farmId);
      assertFarmActionAllowed(membership.role, action);

      if (resolvedPondId && membership.role === FarmRole.WORKER) {
        assertPondInScope(membership.assignedPondIds, resolvedPondId);
      }

      req.farmContext = {
        farmId,
        role: membership.role,
        memberId: membership.memberId,
        assignedPondIds: membership.assignedPondIds,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}
