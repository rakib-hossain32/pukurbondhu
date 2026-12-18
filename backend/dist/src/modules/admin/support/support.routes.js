import { Router } from "express";
import { z } from "zod";
import { NotFoundError } from "../../../common/errors/app-error.js";
import { requireAdminAuth } from "../../../common/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../../../common/guards/admin-permission.guard.js";
import { maskPhoneNumber } from "../../../common/middleware/redact-sensitive.js";
import { validateBody } from "../../../common/validation/validate.js";
import { getUuidParam } from "../../../common/validation/params.js";
import { getPrisma } from "../../../database/prisma-client.js";
import { writeAdminAuditLog } from "../audit-logs/audit-writer.js";
const CreateTicketSchema = z.object({
    userId: z.string().uuid().optional(),
    farmId: z.string().uuid().optional(),
    subject: z.string().min(4).max(200),
    category: z.string().max(60).default("GENERAL"),
    channel: z.enum(["APP_CHAT", "EMAIL", "PHONE"]).default("APP_CHAT"),
    priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
    initialMessage: z.string().min(1).max(2000),
});
const UpdateTicketSchema = z.object({
    assignedAdminId: z.string().uuid().nullable().optional(),
    priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
    status: z
        .enum(["OPEN", "WAITING", "IN_PROGRESS", "SNOOZED", "RESOLVED", "CLOSED"])
        .optional(),
    csatScore: z.number().int().min(1).max(5).optional(),
    reason: z.string().min(4).max(300),
});
const ReplyTicketSchema = z.object({
    body: z.string().min(1).max(2000),
    isInternalNote: z.boolean().default(false),
});
export function createAdminSupportRouter() {
    const router = Router();
    router.use(requireAdminAuth);
    router.use(requireAdminPermission("admin.support.manage"));
    router.get("/tickets", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const status = typeof req.query.status === "string"
                ? req.query.status
                : undefined;
            const tickets = await prisma.supportTicket.findMany({
                where: { ...(status ? { status } : {}) },
                include: {
                    user: { select: { id: true, phone: true, displayNameBn: true } },
                    farm: { select: { id: true, nameBn: true, districtBn: true } },
                    assignedAdmin: { select: { id: true, displayName: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 50,
            });
            res.status(200).json({
                tickets: tickets.map((t) => ({
                    ...t,
                    user: t.user
                        ? {
                            id: t.user.id,
                            displayNameBn: t.user.displayNameBn,
                            maskedPhone: maskPhoneNumber(t.user.phone),
                        }
                        : null,
                })),
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/tickets", validateBody(CreateTicketSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const body = req.body;
            const ticketNumber = `TCK-${Date.now().toString().slice(-6)}`;
            const ticket = await prisma.$transaction(async (tx) => {
                const created = await tx.supportTicket.create({
                    data: {
                        ticketNumber,
                        userId: body.userId,
                        farmId: body.farmId,
                        subject: body.subject,
                        category: body.category,
                        channel: body.channel,
                        priority: body.priority,
                        status: "OPEN",
                        slaDueAt: new Date(Date.now() + 4 * 60 * 60 * 1000),
                    },
                });
                await tx.supportTicketMessage.create({
                    data: {
                        ticketId: created.id,
                        senderType: body.userId ? "FARMER" : "ADMIN",
                        senderUserId: body.userId,
                        senderAdminId: body.userId ? null : req.adminUser.id,
                        body: body.initialMessage,
                    },
                });
                return created;
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "SUPPORT_TICKET_CREATED",
                targetType: "support_ticket",
                targetId: ticket.id,
                reason: `Created support ticket ${ticketNumber}`,
                requestId: req.requestId,
                ip: req.ip,
            });
            res.status(201).json({ ticket, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.get("/tickets/:ticketId", async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const ticket = await prisma.supportTicket.findUnique({
                where: { id: getUuidParam(req, "ticketId") },
                include: {
                    user: { select: { id: true, phone: true, displayNameBn: true } },
                    farm: { select: { id: true, nameBn: true, districtBn: true } },
                    assignedAdmin: { select: { id: true, displayName: true } },
                    messages: { orderBy: { createdAt: "asc" } },
                },
            });
            if (!ticket) {
                throw new NotFoundError("Support ticket not found.");
            }
            res.status(200).json({
                ticket: {
                    ...ticket,
                    user: ticket.user
                        ? {
                            id: ticket.user.id,
                            displayNameBn: ticket.user.displayNameBn,
                            maskedPhone: maskPhoneNumber(ticket.user.phone),
                        }
                        : null,
                },
                requestId: req.requestId,
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch("/tickets/:ticketId", validateBody(UpdateTicketSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const ticketId = getUuidParam(req, "ticketId");
            const body = req.body;
            const existing = await prisma.supportTicket.findUnique({
                where: { id: ticketId },
            });
            if (!existing) {
                throw new NotFoundError("Support ticket not found.");
            }
            const updated = await prisma.supportTicket.update({
                where: { id: ticketId },
                data: {
                    ...(body.assignedAdminId !== undefined
                        ? { assignedAdminId: body.assignedAdminId }
                        : {}),
                    ...(body.priority
                        ? { priority: body.priority }
                        : {}),
                    ...(body.status
                        ? {
                            status: body.status,
                            resolvedAt: body.status === "RESOLVED" || body.status === "CLOSED"
                                ? new Date()
                                : null,
                        }
                        : {}),
                    ...(body.csatScore !== undefined ? { csatScore: body.csatScore } : {}),
                },
            });
            await writeAdminAuditLog({
                adminId: req.adminUser.id,
                action: "SUPPORT_TICKET_UPDATED",
                targetType: "support_ticket",
                targetId: ticketId,
                reason: body.reason,
                requestId: req.requestId,
                ip: req.ip,
                before: { status: existing.status, assignedAdminId: existing.assignedAdminId },
                after: { status: updated.status, assignedAdminId: updated.assignedAdminId },
            });
            res.status(200).json({ ticket: updated, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/tickets/:ticketId/messages", validateBody(ReplyTicketSchema), async (req, res, next) => {
        try {
            const prisma = getPrisma();
            const ticketId = getUuidParam(req, "ticketId");
            const body = req.body;
            const ticket = await prisma.supportTicket.findUnique({
                where: { id: ticketId },
            });
            if (!ticket) {
                throw new NotFoundError("Support ticket not found.");
            }
            const message = await prisma.$transaction(async (tx) => {
                const msg = await tx.supportTicketMessage.create({
                    data: {
                        ticketId,
                        senderType: "ADMIN",
                        senderAdminId: req.adminUser.id,
                        body: body.body,
                        isInternalNote: body.isInternalNote,
                    },
                });
                if (!body.isInternalNote && !ticket.firstRepliedAt) {
                    await tx.supportTicket.update({
                        where: { id: ticketId },
                        data: { firstRepliedAt: new Date(), status: "IN_PROGRESS" },
                    });
                }
                return msg;
            });
            res.status(201).json({ message, requestId: req.requestId });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=support.routes.js.map