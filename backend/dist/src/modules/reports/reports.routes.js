import { Router } from "express";
import { calcCycleMetricsSummary } from "../../common/domain/calculations.js";
import { requireFarmAction } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { getUuidParam } from "../../common/validation/params.js";
import { getPrisma } from "../../database/prisma-client.js";
export function createReportsRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.get("/cycles/:cycleId/summary", requireFarmAction("reports_ops"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const cycleId = getUuidParam(req, "cycleId");
            const cycle = await prisma.cultureCycle.findUniqueOrThrow({
                where: { id: cycleId },
            });
            const [stockings, transfersIn, transfersOut, mortalities, harvests, growthLatest, feedAgg] = await Promise.all([
                prisma.stockingEvent.findMany({ where: { cycleId } }),
                prisma.fishTransfer.findMany({ where: { toCycleId: cycleId } }),
                prisma.fishTransfer.findMany({ where: { fromCycleId: cycleId } }),
                prisma.mortalityLog.findMany({ where: { cycleId } }),
                prisma.harvest.findMany({ where: { cycleId } }),
                prisma.growthSample.findFirst({
                    where: { cycleId },
                    orderBy: { sampleDate: "desc" },
                }),
                prisma.feedLog.aggregate({
                    where: { cycleId },
                    _sum: { quantityKg: true },
                }),
            ]);
            const production = calcCycleMetricsSummary({
                stockedCount: stockings.reduce((s, r) => s + r.fingerlingCount, 0),
                stockedKg: stockings.reduce((s, r) => s + Number(r.initialBiomassKg), 0),
                transferInCount: transfersIn.reduce((s, r) => s + r.fishCount, 0),
                transferInKg: transfersIn.reduce((s, r) => s + Number(r.estimatedWeightKg), 0),
                transferOutCount: transfersOut.reduce((s, r) => s + r.fishCount, 0),
                transferOutKg: transfersOut.reduce((s, r) => s + Number(r.estimatedWeightKg), 0),
                mortalityCount: mortalities.reduce((s, r) => s + r.mortalityCount, 0),
                mortalityKg: mortalities.reduce((s, r) => s + Number(r.estimatedWeightKg ?? 0), 0),
                harvestedCount: harvests.reduce((s, r) => s + r.fishCount, 0),
                harvestedKg: harvests.reduce((s, r) => s + Number(r.totalWeightKg), 0),
                latestSampleAvgWeightG: growthLatest ? Number(growthLatest.avgWeightG) : null,
                totalFeedConsumedKg: Number(feedAgg._sum?.quantityKg ?? 0),
            });
            res.status(200).json({
                cycle: {
                    id: cycle.id,
                    nameBn: cycle.nameBn,
                    status: cycle.status,
                    speciesBn: cycle.speciesBn,
                },
                production,
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    // Financial P&L report strictly restricted to OWNER and ACCOUNTANT
    router.get("/farms/:farmId/financial-summary", requireFarmAction("reports_finance"), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = getUuidParam(req, "farmId");
            const [expenses, feedLogsAgg, sales] = await Promise.all([
                prisma.expense.findMany({
                    where: { farmId, voided: false },
                }),
                prisma.feedLog.aggregate({
                    where: { farmId },
                    _sum: { costSnapshot: true },
                }),
                prisma.sale.findMany({
                    where: { farmId, voided: false },
                }),
            ]);
            const nonInventoryOperatingExpenses = expenses
                .filter((e) => !e.isInventoryPurchase)
                .reduce((sum, e) => sum + Number(e.amount), 0);
            const inventoryPurchasesCashPaid = expenses
                .filter((e) => e.isInventoryPurchase)
                .reduce((sum, e) => sum + Number(e.amount), 0);
            const feedConsumedCost = Number(feedLogsAgg._sum?.costSnapshot ?? 0);
            const totalOperatingExpenses = Number((nonInventoryOperatingExpenses + feedConsumedCost).toFixed(2));
            const totalRevenue = Number(sales.reduce((sum, s) => sum + Number(s.netTotal), 0).toFixed(2));
            const cashReceived = Number(sales.reduce((sum, s) => sum + Number(s.receivedAmount), 0).toFixed(2));
            const totalReceivable = Number(sales.reduce((sum, s) => sum + Number(s.dueAmount), 0).toFixed(2));
            const estimatedOperatingProfit = Number((totalRevenue - totalOperatingExpenses).toFixed(2));
            res.status(200).json({
                currency: "BDT",
                totalRevenue,
                cashReceived,
                totalReceivable,
                nonInventoryOperatingExpenses: Number(nonInventoryOperatingExpenses.toFixed(2)),
                inventoryPurchasesCashPaid: Number(inventoryPurchasesCashPaid.toFixed(2)),
                feedConsumedCost: Number(feedConsumedCost.toFixed(2)),
                totalOperatingExpenses,
                estimatedOperatingProfit,
                isEstimated: true,
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=reports.routes.js.map