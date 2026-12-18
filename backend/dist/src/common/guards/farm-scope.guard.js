import { FarmRole } from "../../../generated/prisma/client.js";
import { getPrisma } from "../../database/prisma-client.js";
import { ForbiddenError, NotFoundError, UnauthorizedError, } from "../errors/app-error.js";
import { getOptionalParam } from "../validation/params.js";
const ROLE_ALLOWED_ACTIONS = {
    OWNER: new Set([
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
    MANAGER: new Set([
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
    WORKER: new Set([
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
    ACCOUNTANT: new Set([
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
export async function resolveFarmMembership(userId, farmId) {
    const prisma = getPrisma();
    const farm = await prisma.farm.findUnique({
        where: { id: farmId },
        select: { id: true, ownerUserId: true, status: true },
    });
    if (!farm) {
        throw new NotFoundError("খামারটি খুঁজে পাওয়া যায়নি।");
    }
    if (farm.ownerUserId === userId) {
        return { role: FarmRole.OWNER, memberId: null, assignedPondIds: null };
    }
    const member = await prisma.farmMember.findFirst({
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
    if (!member) {
        throw new ForbiddenError("এই খামারের তথ্যে আপনার প্রবেশাধিকার নেই।", "CROSS_FARM_FORBIDDEN");
    }
    return {
        role: member.role,
        memberId: member.id,
        assignedPondIds: member.role === FarmRole.WORKER
            ? member.pondScopes.map((s) => s.pondId)
            : null,
    };
}
export function assertFarmActionAllowed(role, action) {
    if (!ROLE_ALLOWED_ACTIONS[role].has(action)) {
        throw new ForbiddenError(`${role} ভূমিকার জন্য এই কার্যক্রম অনুমোদিত নয়।`, "ROLE_PERMISSION_DENIED");
    }
}
export function assertPondInScope(assignedPondIds, pondId) {
    if (assignedPondIds !== null && !assignedPondIds.includes(pondId)) {
        throw new ForbiddenError("কর্মী হিসেবে কেবল নির্ধারিত পুকুরের তথ্য দেখতে বা লিখতে পারবেন।", "POND_SCOPE_DENIED");
    }
}
export function requireFarmAction(action) {
    return async (req, _res, next) => {
        try {
            if (!req.mobileUser) {
                throw new UnauthorizedError();
            }
            const prisma = getPrisma();
            let farmId = getOptionalParam(req, "farmId");
            const paramPondId = getOptionalParam(req, "pondId");
            const paramCycleId = getOptionalParam(req, "cycleId");
            const paramHarvestId = getOptionalParam(req, "harvestId");
            const paramSaleId = getOptionalParam(req, "saleId");
            const paramExpenseId = getOptionalParam(req, "expenseId");
            let resolvedPondId = paramPondId ?? (typeof req.body?.pondId === "string" ? req.body.pondId : undefined);
            if (!farmId && paramPondId) {
                const pond = await prisma.pond.findUnique({
                    where: { id: paramPondId },
                    select: { farmId: true },
                });
                if (!pond) {
                    throw new NotFoundError("পুকুরটি খুঁজে পাওয়া যায়নি।");
                }
                farmId = pond.farmId;
                resolvedPondId = paramPondId;
            }
            if (!farmId && paramCycleId) {
                const cycle = await prisma.cultureCycle.findUnique({
                    where: { id: paramCycleId },
                    select: { farmId: true, pondId: true },
                });
                if (!cycle) {
                    throw new NotFoundError("চাষ চক্রটি খুঁজে পাওয়া যায়নি।");
                }
                farmId = cycle.farmId;
                resolvedPondId = resolvedPondId ?? cycle.pondId;
            }
            if (!farmId && paramHarvestId) {
                const harvest = await prisma.harvest.findUnique({
                    where: { id: paramHarvestId },
                    select: { farmId: true, pondId: true },
                });
                if (!harvest) {
                    throw new NotFoundError("আহরণ রেকর্ডটি খুঁজে পাওয়া যায়নি।");
                }
                farmId = harvest.farmId;
                resolvedPondId = resolvedPondId ?? harvest.pondId;
            }
            if (!farmId && paramSaleId) {
                const sale = await prisma.sale.findUnique({
                    where: { id: paramSaleId },
                    select: { farmId: true, pondId: true },
                });
                if (!sale) {
                    throw new NotFoundError("বিক্রি রেকর্ডটি খুঁজে পাওয়া যায়নি।");
                }
                farmId = sale.farmId;
                resolvedPondId = resolvedPondId ?? sale.pondId ?? undefined;
            }
            if (!farmId && paramExpenseId) {
                const expense = await prisma.expense.findUnique({
                    where: { id: paramExpenseId },
                    select: { farmId: true, pondId: true },
                });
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
        }
        catch (err) {
            next(err);
        }
    };
}
//# sourceMappingURL=farm-scope.guard.js.map