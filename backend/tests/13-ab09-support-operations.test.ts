import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import type { AdminRoleCode } from "../generated/prisma/client.js";
import {
  isSupportTicketStatusTransitionAllowed,
} from "../src/modules/admin/support/support-policy.js";
import { generateSupportTicketNumber } from "../src/modules/admin/support/support-ticket-number.js";
import {
  createBackendTestHarness,
  type TestHarness,
} from "./helpers/test-harness.js";

const PASSWORD = "Ab09SupportPass123!";

type AdminActor = Awaited<
  ReturnType<TestHarness["createAndAuthenticateAdmin"]>
>;

async function withHarness(fn: (h: TestHarness) => Promise<void>): Promise<void> {
  const h = await createBackendTestHarness();
  try {
    await fn(h);
  } finally {
    await h.cleanup();
  }
}

async function loginAs(
  h: TestHarness,
  roleCode: AdminRoleCode,
  suffix: string
): Promise<AdminActor> {
  return h.createAndAuthenticateAdmin({
    email: `ab09-${suffix}-${roleCode.toLowerCase()}-${randomUUID().slice(0, 6)}@pukurbondhu.test`,
    displayName: `AB-09 ${roleCode} ${suffix}`,
    password: PASSWORD,
    roleCode,
  });
}

let phoneSequence = 0;

async function createFarmerFarm(h: TestHarness, suffix: string) {
  phoneSequence += 1;
  const phone = `+8801755${String(phoneSequence).padStart(6, "0")}`;
  const mobile = await h.loginMobileUser({
    phone,
    displayNameBn: `AB-09 কৃষক ${suffix}`,
    displayNameEn: `AB-09 Farmer ${suffix}`,
  });
  const farmRes = await request(h.app)
    .post("/api/v1/farms")
    .set("Authorization", `Bearer ${mobile.accessToken}`)
    .send({
      nameBn: `AB-09 খামার ${suffix}`,
      nameEn: `AB-09 Farm ${suffix}`,
      districtBn: "ঢাকা",
      upazilaBn: "সাভার",
    })
    .expect(201);

  return {
    userId: mobile.user.id as string,
    accessToken: mobile.accessToken as string,
    farmId: farmRes.body.farm.id as string,
    phone,
  };
}

function bearer(actor: AdminActor): { Authorization: string } {
  return { Authorization: `Bearer ${actor.accessToken}` };
}

async function createTicket(
  h: TestHarness,
  actor: AdminActor,
  payload: Record<string, unknown>
): Promise<request.Response> {
  return request(h.app)
    .post("/api/v1/admin/support/tickets")
    .set(bearer(actor))
    .send({
      subject: "AB-09 support workflow ticket",
      initialMessage: "AB-09 support workflow initial message.",
      ...payload,
    });
}

describe("AB-09 Support Operations", () => {
  it("allocates collision-resistant ticket numbers and enforces authorization, farm consistency and assignment rules", async () => {
    await withHarness(async (h) => {
      const support = await loginAs(h, "SUPPORT_AGENT", "primary");
      const operations = await loginAs(h, "OPERATIONS_ADMIN", "primary");
      const content = await loginAs(h, "CONTENT_MANAGER", "primary");
      const suspendedSupport = await loginAs(h, "SUPPORT_AGENT", "suspended");

      const farmerA = await createFarmerFarm(h, "A");
      const farmerB = await createFarmerFarm(h, "B");

      await request(h.app)
        .get("/api/v1/admin/support/tickets")
        .set(bearer(content))
        .expect(403);

      const mismatch = await createTicket(h, support, {
        userId: farmerB.userId,
        farmId: farmerA.farmId,
      });
      expect(mismatch.status).toBe(403);
      expect(mismatch.body.code).toBe("SUPPORT_TICKET_FARM_MISMATCH");

      const missingFarm = await createTicket(h, support, {
        userId: farmerA.userId,
        farmId: randomUUID(),
      });
      expect(missingFarm.status).toBe(404);

      const deletedUser = await h.prisma.user.create({
        data: {
          phone: `+8801766${String(++phoneSequence).padStart(6, "0")}`,
          displayNameBn: "AB-09 মুছে ফেলা ব্যবহারকারী",
          displayNameEn: "AB-09 Deleted User",
          status: "DELETED",
        },
      });
      const deletedUserTicket = await createTicket(h, support, {
        userId: deletedUser.id,
      });
      expect(deletedUserTicket.status).toBe(404);

      const concurrent = await Promise.all(
        Array.from({ length: 12 }, (_, index) =>
          createTicket(h, support, {
            userId: farmerA.userId,
            farmId: farmerA.farmId,
            subject: `Concurrent ticket ${index}`,
          })
        )
      );
      expect(concurrent.every((response) => response.status === 201)).toBe(
        true
      );
      const ticketNumbers = concurrent.map(
        (response) => response.body.ticket.ticketNumber as string
      );
      expect(new Set(ticketNumbers).size).toBe(12);
      for (const ticketNumber of ticketNumbers) {
        expect(ticketNumber).toMatch(/^TCK-\d{8}-[0-9A-F]{8}$/);
      }

      const ticketId = concurrent[0]!.body.ticket.id as string;

      const assignToContent = await request(h.app)
        .patch(`/api/v1/admin/support/tickets/${ticketId}`)
        .set(bearer(support))
        .send({
          assignedAdminId: content.adminAccount.id,
          reason: "Content manager cannot handle support tickets",
        });
      expect(assignToContent.status).toBe(403);
      expect(assignToContent.body.code).toBe("SUPPORT_TICKET_ASSIGNEE_INVALID");

      const assignToMissing = await request(h.app)
        .patch(`/api/v1/admin/support/tickets/${ticketId}`)
        .set(bearer(support))
        .send({
          assignedAdminId: randomUUID(),
          reason: "Missing assignee must be rejected",
        });
      expect(assignToMissing.status).toBe(404);

      await h.prisma.adminAccount.update({
        where: { id: suspendedSupport.adminAccount.id },
        data: { status: "SUSPENDED" },
      });
      const assignToSuspended = await request(h.app)
        .patch(`/api/v1/admin/support/tickets/${ticketId}`)
        .set(bearer(support))
        .send({
          assignedAdminId: suspendedSupport.adminAccount.id,
          reason: "Suspended assignee must be rejected",
        });
      expect(assignToSuspended.status).toBe(404);

      const assigned = await request(h.app)
        .patch(`/api/v1/admin/support/tickets/${ticketId}`)
        .set(bearer(support))
        .send({
          assignedAdminId: operations.adminAccount.id,
          reason: "Assign to eligible operations administrator",
        })
        .expect(200);
      expect(assigned.body.ticket.assignedAdminId).toBe(
        operations.adminAccount.id
      );

      const unassigned = await request(h.app)
        .patch(`/api/v1/admin/support/tickets/${ticketId}`)
        .set(bearer(support))
        .send({
          assignedAdminId: null,
          reason: "Clear ticket assignment",
        })
        .expect(200);
      expect(unassigned.body.ticket.assignedAdminId).toBeNull();

      const audit = await h.prisma.adminAuditLog.findFirst({
        where: {
          action: "SUPPORT_TICKET_UPDATED",
          targetId: ticketId,
        },
      });
      expect(audit).not.toBeNull();
    });
  });

  it("enforces status transitions and blocks messages on resolved or closed tickets", async () => {
    await withHarness(async (h) => {
      const support = await loginAs(h, "SUPPORT_AGENT", "lifecycle");
      const farmer = await createFarmerFarm(h, "Lifecycle");

      const created = await createTicket(h, support, {
        userId: farmer.userId,
        farmId: farmer.farmId,
      });
      expect(created.status).toBe(201);
      const ticketId = created.body.ticket.id as string;

      const internalNote = await request(h.app)
        .post(`/api/v1/admin/support/tickets/${ticketId}/messages`)
        .set(bearer(support))
        .send({
          body: "Internal triage note",
          isInternalNote: true,
        })
        .expect(201);
      expect(internalNote.body.message.isInternalNote).toBe(true);

      let row = await h.prisma.supportTicket.findUniqueOrThrow({
        where: { id: ticketId },
      });
      expect(row.status).toBe("OPEN");
      expect(row.firstRepliedAt).toBeNull();

      await request(h.app)
        .post(`/api/v1/admin/support/tickets/${ticketId}/messages`)
        .set(bearer(support))
        .send({ body: "First farmer-facing reply" })
        .expect(201);

      row = await h.prisma.supportTicket.findUniqueOrThrow({
        where: { id: ticketId },
      });
      expect(row.status).toBe("IN_PROGRESS");
      expect(row.firstRepliedAt).not.toBeNull();

      const resolved = await request(h.app)
        .patch(`/api/v1/admin/support/tickets/${ticketId}`)
        .set(bearer(support))
        .send({
          status: "RESOLVED",
          reason: "Issue resolved with farmer confirmation",
        })
        .expect(200);
      expect(resolved.body.ticket.resolvedAt).not.toBeNull();
      const resolvedAt = resolved.body.ticket.resolvedAt as string;

      const invalidFromResolved = await request(h.app)
        .patch(`/api/v1/admin/support/tickets/${ticketId}`)
        .set(bearer(support))
        .send({
          status: "WAITING",
          reason: "Resolved tickets must reopen before waiting",
        });
      expect(invalidFromResolved.status).toBe(409);
      expect(invalidFromResolved.body.code).toBe(
        "SUPPORT_TICKET_INVALID_TRANSITION"
      );

      const replyOnResolved = await request(h.app)
        .post(`/api/v1/admin/support/tickets/${ticketId}/messages`)
        .set(bearer(support))
        .send({ body: "Reply after resolution must be rejected" });
      expect(replyOnResolved.status).toBe(409);
      expect(replyOnResolved.body.code).toBe("SUPPORT_TICKET_NOT_ACTIVE");

      const closed = await request(h.app)
        .patch(`/api/v1/admin/support/tickets/${ticketId}`)
        .set(bearer(support))
        .send({
          status: "CLOSED",
          reason: "Close resolved ticket",
        })
        .expect(200);
      expect(closed.body.ticket.resolvedAt).toBe(resolvedAt);

      const replyOnClosed = await request(h.app)
        .post(`/api/v1/admin/support/tickets/${ticketId}/messages`)
        .set(bearer(support))
        .send({ body: "Reply after close must be rejected" });
      expect(replyOnClosed.status).toBe(409);
      expect(replyOnClosed.body.code).toBe("SUPPORT_TICKET_NOT_ACTIVE");

      const noteOnClosed = await request(h.app)
        .post(`/api/v1/admin/support/tickets/${ticketId}/messages`)
        .set(bearer(support))
        .send({ body: "Internal note after close", isInternalNote: true });
      expect(noteOnClosed.status).toBe(409);

      const invalidReopen = await request(h.app)
        .patch(`/api/v1/admin/support/tickets/${ticketId}`)
        .set(bearer(support))
        .send({
          status: "IN_PROGRESS",
          reason: "Closed ticket must reopen to OPEN first",
        });
      expect(invalidReopen.status).toBe(409);
      expect(invalidReopen.body.code).toBe(
        "SUPPORT_TICKET_INVALID_TRANSITION"
      );

      const reopened = await request(h.app)
        .patch(`/api/v1/admin/support/tickets/${ticketId}`)
        .set(bearer(support))
        .send({
          status: "OPEN",
          reason: "Farmer reported a recurring issue",
        })
        .expect(200);
      expect(reopened.body.ticket.resolvedAt).toBeNull();

      const audits = await h.prisma.adminAuditLog.findMany({
        where: { targetId: ticketId },
        orderBy: { createdAt: "asc" },
      });
      expect(
        audits.some((audit) => audit.action === "SUPPORT_TICKET_CREATED")
      ).toBe(true);
      expect(
        audits.filter((audit) => audit.action === "SUPPORT_TICKET_REPLIED")
          .length
      ).toBeGreaterThanOrEqual(2);
      expect(
        audits.filter((audit) => audit.action === "SUPPORT_TICKET_UPDATED")
          .length
      ).toBeGreaterThanOrEqual(3);
    });
  });

  it("revokes ticket-bound support grants when a ticket closes and blocks unauthorized farm inspection", async () => {
    await withHarness(async (h) => {
      const support = await loginAs(h, "SUPPORT_AGENT", "inspect");
      const operations = await loginAs(h, "OPERATIONS_ADMIN", "inspect");
      const superAdmin = await loginAs(h, "SUPER_ADMIN", "inspect");
      const farmerA = await createFarmerFarm(h, "GrantA");
      const farmerB = await createFarmerFarm(h, "GrantB");

      const ticketRes = await createTicket(h, support, {
        userId: farmerA.userId,
        farmId: farmerA.farmId,
        subject: "Grant lifecycle ticket",
      });
      expect(ticketRes.status).toBe(201);
      const ticketId = ticketRes.body.ticket.id as string;
      const ticketNumber = ticketRes.body.ticket.ticketNumber as string;

      const ticketB = await createTicket(h, support, {
        userId: farmerB.userId,
        farmId: farmerB.farmId,
        subject: "Grant lifecycle ticket B",
      });
      const crossFarmTicket = await request(h.app)
        .post(`/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`)
        .set(bearer(operations))
        .send({
          targetAdminId: support.adminAccount.id,
          ticketId: ticketB.body.ticket.id,
          durationMinutes: 30,
          reason: "Cross-farm ticket must be rejected",
        });
      expect(crossFarmTicket.status).toBe(403);
      expect(crossFarmTicket.body.code).toBe("SUPPORT_TICKET_FARM_MISMATCH");

      const pending = await request(h.app)
        .post(`/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`)
        .set(bearer(operations))
        .send({
          targetAdminId: support.adminAccount.id,
          ticketId,
          durationMinutes: 30,
          reason: "Request support access for ticket diagnostics",
        })
        .expect(201);
      const grantId = pending.body.grant.id as string;

      const beforeApproval = await request(h.app)
        .get(`/api/v1/admin/farms/${farmerA.farmId}/support-inspect`)
        .set(bearer(support))
        .set("x-support-reason", "Checking pending grant enforcement");
      expect(beforeApproval.status).toBe(403);
      expect(beforeApproval.body.code).toBe("SUPPORT_GRANT_REQUIRED");

      await request(h.app)
        .post(
          `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${grantId}/approve`
        )
        .set(bearer(superAdmin))
        .send({ reason: "Independent approval for AB-09 diagnostics" })
        .expect(200);

      const missingReason = await request(h.app)
        .get(`/api/v1/admin/farms/${farmerA.farmId}/support-inspect`)
        .set(bearer(support));
      expect(missingReason.status).toBe(403);
      expect(missingReason.body.code).toBe("SUPPORT_REASON_REQUIRED");

      const otherFarm = await request(h.app)
        .get(`/api/v1/admin/farms/${farmerB.farmId}/support-inspect`)
        .set(bearer(support))
        .set("x-support-reason", "Cross-farm inspection must be denied");
      expect(otherFarm.status).toBe(403);
      expect(otherFarm.body.code).toBe("SUPPORT_GRANT_REQUIRED");

      await request(h.app)
        .get(`/api/v1/admin/farms/${farmerA.farmId}/support-inspect`)
        .set(bearer(support))
        .set("x-support-reason", "Reviewing ticket diagnostics for farm A")
        .expect(200);

      const inspectAudit = await h.prisma.adminAuditLog.findFirst({
        where: {
          action: "FARM_SUPPORT_INSPECT",
          targetId: farmerA.farmId,
          adminId: support.adminAccount.id,
        },
        orderBy: { createdAt: "desc" },
      });
      expect(inspectAudit?.reason).toBe(
        "Reviewing ticket diagnostics for farm A"
      );
      expect(inspectAudit?.afterJson).toMatchObject({
        grantId,
        ticketId,
      });

      await request(h.app)
        .patch(`/api/v1/admin/support/tickets/${ticketId}`)
        .set(bearer(support))
        .send({
          status: "CLOSED",
          reason: "Closing ticket after diagnostics complete",
        })
        .expect(200);

      const revokedGrant = await h.prisma.supportAccessGrant.findUniqueOrThrow({
        where: { id: grantId },
      });
      expect(revokedGrant.status).toBe("REVOKED");
      expect(revokedGrant.revokedAt).not.toBeNull();
      expect(revokedGrant.revokedByAdminId).toBe(support.adminAccount.id);
      expect(revokedGrant.revocationReason).toContain(ticketNumber);

      const revokeAudit = await h.prisma.adminAuditLog.findFirst({
        where: {
          action: "SUPPORT_ACCESS_REVOKED",
          targetId: farmerA.farmId,
        },
        orderBy: { createdAt: "desc" },
      });
      expect(revokeAudit?.afterJson).toMatchObject({
        grantId,
        ticketId,
        status: "REVOKED",
      });

      const afterClose = await request(h.app)
        .get(`/api/v1/admin/farms/${farmerA.farmId}/support-inspect`)
        .set(bearer(support))
        .set("x-support-reason", "Inspection after ticket close must fail");
      expect(afterClose.status).toBe(403);
      expect(afterClose.body.code).toBe("SUPPORT_GRANT_REQUIRED");

      const deniedAudit = await h.prisma.adminAuditLog.findFirst({
        where: {
          action: "FARM_SUPPORT_INSPECT_DENIED",
          targetId: farmerA.farmId,
        },
        orderBy: { createdAt: "desc" },
      });
      expect(deniedAudit).not.toBeNull();
    });
  });
});

describe("AB-09 Support Policy Unit Tests", () => {
  it("generates collision-resistant ticket numbers with the TCK-YYYYMMDD-XXXXXXXX format", () => {
    expect(
      generateSupportTicketNumber(
        new Date("2026-12-19T10:00:00.000Z"),
        () => "abc12345"
      )
    ).toBe("TCK-20261219-ABC12345");
    expect(
      generateSupportTicketNumber(
        new Date("2026-12-19T10:00:00.000Z"),
        () => "a1"
      )
    ).toBe("TCK-20261219-A1000000");

    const numbers = new Set<string>();
    for (let index = 0; index < 1_000; index += 1) {
      numbers.add(generateSupportTicketNumber());
    }
    expect(numbers.size).toBe(1_000);
  });

  it("defines explicit support status transitions", () => {
    expect(isSupportTicketStatusTransitionAllowed("OPEN", "IN_PROGRESS")).toBe(
      true
    );
    expect(isSupportTicketStatusTransitionAllowed("RESOLVED", "CLOSED")).toBe(
      true
    );
    expect(isSupportTicketStatusTransitionAllowed("CLOSED", "OPEN")).toBe(true);
    expect(
      isSupportTicketStatusTransitionAllowed("CLOSED", "IN_PROGRESS")
    ).toBe(false);
    expect(
      isSupportTicketStatusTransitionAllowed("RESOLVED", "WAITING")
    ).toBe(false);
  });
});
