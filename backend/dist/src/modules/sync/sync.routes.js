import { Router } from "express";
import { z } from "zod";
import { FarmRole, } from "../../../generated/prisma/client.js";
import { toAreaDecimal } from "../../common/domain/calculations.js";
import { assertFarmActionAllowed, assertPondInScope, resolveFarmMembership, } from "../../common/guards/farm-scope.guard.js";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { getPrisma } from "../../database/prisma-client.js";
const PushOperationSchema = z.object({
    clientMutationId: z.string().min(4).max(120),
    farmId: z.string().uuid(),
    entityType: z.enum(["POND", "FEED_LOG", "EXPENSE", "WATER_LOG"]),
    entityId: z.string().uuid().optional(),
    operation: z.enum(["CREATE", "UPDATE", "VOID", "ARCHIVE"]),
    baseVersion: z.number().int().positive().nullable().optional(),
    payload: z.record(z.string(), z.unknown()),
});
const SyncPushSchema = z.object({
    deviceId: z.string().min(2).max(120),
    operations: z.array(PushOperationSchema).min(1).max(50),
});
export function createSyncRouter() {
    const router = Router();
    router.use(requireMobileAuth);
    router.post("/push", validateBody(SyncPushSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const user = req.mobileUser;
            const body = req.body;
            const results = [];
            for (const op of body.operations) {
                const existingOp = await prisma.syncOperation.findUnique({
                    where: { clientMutationId: op.clientMutationId },
                });
                if (existingOp) {
                    results.push({
                        clientMutationId: op.clientMutationId,
                        status: existingOp.status,
                        serverEntityId: existingOp.entityId,
                        cursor: existingOp.cursor.toString(),
                    });
                    continue;
                }
                const membership = await resolveFarmMembership(user.id, op.farmId);
                if (op.entityType === "EXPENSE") {
                    assertFarmActionAllowed(membership.role, op.operation === "VOID" ? "finance_void" : "finance_write");
                }
                else if (op.entityType === "FEED_LOG") {
                    assertFarmActionAllowed(membership.role, "feed_log");
                    const pondId = String(op.payload.pondId ?? "");
                    if (membership.role === FarmRole.WORKER) {
                        assertPondInScope(membership.assignedPondIds, pondId);
                    }
                }
                else if (op.entityType === "POND") {
                    assertFarmActionAllowed(membership.role, "pond_write");
                }
                else if (op.entityType === "WATER_LOG") {
                    assertFarmActionAllowed(membership.role, "water_log");
                    const pondId = String(op.payload.pondId ?? "");
                    if (membership.role === FarmRole.WORKER) {
                        assertPondInScope(membership.assignedPondIds, pondId);
                    }
                }
                try {
                    const outcome = await prisma.$transaction(async (tx) => {
                        if (op.entityType === "POND" && op.operation === "UPDATE" && op.entityId) {
                            const serverPond = await tx.pond.findUniqueOrThrow({
                                where: { id: op.entityId },
                            });
                            if (op.baseVersion !== undefined &&
                                op.baseVersion !== null &&
                                serverPond.version !== op.baseVersion) {
                                const conflictOp = await tx.syncOperation.create({
                                    data: {
                                        farmId: op.farmId,
                                        userId: user.id,
                                        deviceId: body.deviceId,
                                        clientMutationId: op.clientMutationId,
                                        entityType: op.entityType,
                                        entityId: serverPond.id,
                                        operation: op.operation,
                                        baseVersion: op.baseVersion,
                                        status: "CONFLICT",
                                        payloadJson: op.payload,
                                        responseJson: { serverVersion: serverPond.version, serverRecord: serverPond },
                                        errorMessage: "Version mismatch on Pond update",
                                    },
                                });
                                return {
                                    status: "CONFLICT",
                                    serverEntityId: serverPond.id,
                                    cursor: conflictOp.cursor.toString(),
                                    conflictReason: "Version mismatch",
                                };
                            }
                            const nextAreaVal = Number(op.payload.areaValue ?? serverPond.areaValue);
                            const nextUnit = op.payload.areaUnit ?? serverPond.areaUnit;
                            await tx.pond.update({
                                where: { id: serverPond.id },
                                data: {
                                    nameBn: typeof op.payload.nameBn === "string"
                                        ? op.payload.nameBn
                                        : serverPond.nameBn,
                                    areaValue: nextAreaVal,
                                    areaUnit: nextUnit,
                                    areaDecimal: toAreaDecimal(nextAreaVal, nextUnit),
                                    version: { increment: 1 },
                                },
                            });
                            const appliedOp = await tx.syncOperation.create({
                                data: {
                                    farmId: op.farmId,
                                    userId: user.id,
                                    deviceId: body.deviceId,
                                    clientMutationId: op.clientMutationId,
                                    entityType: op.entityType,
                                    entityId: serverPond.id,
                                    operation: op.operation,
                                    baseVersion: op.baseVersion,
                                    status: "APPLIED",
                                    payloadJson: op.payload,
                                },
                            });
                            return {
                                status: "APPLIED",
                                serverEntityId: serverPond.id,
                                cursor: appliedOp.cursor.toString(),
                            };
                        }
                        if (op.entityType === "FEED_LOG" && op.operation === "CREATE") {
                            const cycleId = String(op.payload.cycleId);
                            const pondId = String(op.payload.pondId);
                            const feedProductId = String(op.payload.feedProductId);
                            const quantityKg = Number(op.payload.quantityKg);
                            const product = await tx.feedProduct.findFirstOrThrow({
                                where: { id: feedProductId, farmId: op.farmId },
                            });
                            const costSnapshot = Number((quantityKg * Number(product.pricePerKg)).toFixed(2));
                            const createdLog = await tx.feedLog.create({
                                data: {
                                    farmId: op.farmId,
                                    pondId,
                                    cycleId,
                                    feedProductId,
                                    feedNameSnapshotBn: product.nameBn,
                                    feedBrandSnapshotBn: product.brandBn,
                                    feedCategorySnapshotBn: product.categoryBn,
                                    occurredAt: new Date(String(op.payload.occurredAt)),
                                    feedingSession: String(op.payload.session ?? "MORNING").toUpperCase(),
                                    quantityKg,
                                    costSnapshot,
                                    recordedByUserId: user.id,
                                    recordedByBn: user.displayNameBn,
                                    clientMutationId: op.clientMutationId,
                                },
                            });
                            await tx.feedProduct.update({
                                where: { id: product.id },
                                data: {
                                    consumedKg: { increment: quantityKg },
                                    remainingKg: Math.max(0, Number(product.remainingKg) - quantityKg),
                                    version: { increment: 1 },
                                },
                            });
                            const appliedOp = await tx.syncOperation.create({
                                data: {
                                    farmId: op.farmId,
                                    userId: user.id,
                                    deviceId: body.deviceId,
                                    clientMutationId: op.clientMutationId,
                                    entityType: op.entityType,
                                    entityId: createdLog.id,
                                    operation: op.operation,
                                    status: "APPLIED",
                                    payloadJson: op.payload,
                                },
                            });
                            return {
                                status: "APPLIED",
                                serverEntityId: createdLog.id,
                                cursor: appliedOp.cursor.toString(),
                            };
                        }
                        if (op.entityType === "EXPENSE" && op.operation === "VOID" && op.entityId) {
                            const expense = await tx.expense.findFirstOrThrow({
                                where: { id: op.entityId, farmId: op.farmId },
                            });
                            if (op.baseVersion !== undefined &&
                                op.baseVersion !== null &&
                                expense.version !== op.baseVersion) {
                                const conflictOp = await tx.syncOperation.create({
                                    data: {
                                        farmId: op.farmId,
                                        userId: user.id,
                                        deviceId: body.deviceId,
                                        clientMutationId: op.clientMutationId,
                                        entityType: op.entityType,
                                        entityId: expense.id,
                                        operation: op.operation,
                                        baseVersion: op.baseVersion,
                                        status: "CONFLICT",
                                        payloadJson: op.payload,
                                        responseJson: { serverVersion: expense.version },
                                        errorMessage: "Financial conflict requires explicit resolution",
                                    },
                                });
                                return {
                                    status: "CONFLICT",
                                    serverEntityId: expense.id,
                                    cursor: conflictOp.cursor.toString(),
                                    conflictReason: "Expense version mismatch",
                                };
                            }
                            const reason = String(op.payload.voidReasonBn ?? "Offline void sync");
                            await tx.expense.update({
                                where: { id: expense.id },
                                data: {
                                    voided: true,
                                    voidedAt: new Date(),
                                    voidedById: user.id,
                                    voidedByBn: user.displayNameBn,
                                    voidReasonBn: reason,
                                    version: { increment: 1 },
                                },
                            });
                            const appliedOp = await tx.syncOperation.create({
                                data: {
                                    farmId: op.farmId,
                                    userId: user.id,
                                    deviceId: body.deviceId,
                                    clientMutationId: op.clientMutationId,
                                    entityType: op.entityType,
                                    entityId: expense.id,
                                    operation: op.operation,
                                    status: "APPLIED",
                                    payloadJson: op.payload,
                                },
                            });
                            return {
                                status: "APPLIED",
                                serverEntityId: expense.id,
                                cursor: appliedOp.cursor.toString(),
                            };
                        }
                        throw new Error(`Unsupported sync entity operation: ${op.entityType}:${op.operation}`);
                    });
                    results.push({ clientMutationId: op.clientMutationId, ...outcome });
                }
                catch (innerErr) {
                    results.push({
                        clientMutationId: op.clientMutationId,
                        status: "FAILED",
                        error: innerErr instanceof Error ? innerErr.message : "Sync execution failed",
                    });
                }
            }
            res.status(200).json({ results, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/pull", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const farmId = typeof req.query.farmId === "string" ? req.query.farmId : "";
            const cursorRaw = typeof req.query.cursor === "string" ? req.query.cursor : "0";
            const cursor = /^\d+$/.test(cursorRaw) ? BigInt(cursorRaw) : 0n;
            const membership = await resolveFarmMembership(req.mobileUser.id, farmId);
            const isWorker = membership.role === FarmRole.WORKER;
            const workerPondFilter = isWorker && membership.assignedPondIds
                ? { id: { in: membership.assignedPondIds } }
                : {};
            const [ponds, cycles, feedLogs, operations, expenses, sales] = await Promise.all([
                prisma.pond.findMany({ where: { farmId, ...workerPondFilter } }),
                prisma.cultureCycle.findMany({
                    where: {
                        farmId,
                        ...(isWorker && membership.assignedPondIds
                            ? { pondId: { in: membership.assignedPondIds } }
                            : {}),
                    },
                }),
                prisma.feedLog.findMany({
                    where: {
                        farmId,
                        ...(isWorker && membership.assignedPondIds
                            ? { pondId: { in: membership.assignedPondIds } }
                            : {}),
                    },
                    orderBy: { createdAt: "desc" },
                    take: 100,
                }),
                prisma.syncOperation.findMany({
                    where: { farmId, cursor: { gt: cursor }, status: "APPLIED" },
                    orderBy: { cursor: "asc" },
                    take: 100,
                }),
                // Strictly omit financial records for Workers on sync pull
                isWorker
                    ? Promise.resolve([])
                    : prisma.expense.findMany({ where: { farmId }, take: 100 }),
                isWorker
                    ? Promise.resolve([])
                    : prisma.sale.findMany({ where: { farmId }, take: 100 }),
            ]);
            const nextCursor = operations.length > 0
                ? operations[operations.length - 1].cursor.toString()
                : cursor.toString();
            res.status(200).json({
                farmId,
                role: membership.role,
                nextCursor,
                changes: {
                    ponds,
                    cycles,
                    feedLogs,
                    expenses,
                    sales,
                },
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=sync.routes.js.map