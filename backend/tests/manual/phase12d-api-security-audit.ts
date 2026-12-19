import crypto from "node:crypto";
import type { TestHarness } from "../helpers/test-harness.js";
import {
  api,
  arrayOf,
  describeResponse,
  hasForbiddenField,
  objectOf,
  stringOf,
  type AuditRecorder,
  type HttpMethod,
} from "./phase12d-audit-helpers.js";
import type { FiveAdmins, MobileFarmer } from "./phase12d-audit-fixtures.js";

function codeOfBody(response: Awaited<ReturnType<typeof api>>): string {
  return stringOf(objectOf(response.body).code) ?? "";
}

async function refreshAdminStepUp(
  h: TestHarness,
  sessionId: string
): Promise<void> {
  await h.prisma.adminSession.update({
    where: { id: sessionId },
    data: { stepUpVerifiedAt: new Date() },
  });
}

async function refreshAllAdminStepUps(
  h: TestHarness,
  admins: FiveAdmins
): Promise<void> {
  await h.prisma.adminSession.updateMany({
    where: {
      id: { in: Object.values(admins).map((actor) => actor.sessionId) },
    },
    data: { stepUpVerifiedAt: new Date() },
  });
}

export async function runApiSecurityAudit(params: {
  h: TestHarness;
  admins: FiveAdmins;
  farmerA: MobileFarmer;
  farmerB: MobileFarmer;
  audit: AuditRecorder;
}): Promise<void> {
  const { h, admins, farmerA, farmerB, audit } = params;
  const section = "3. API security";
  const { writeAdminAuditLog } = await import(
    "../../src/modules/admin/audit-logs/audit-writer.js"
  );

  const unauthenticatedCases: Array<{
    method: HttpMethod;
    path: string;
    body?: unknown;
    headers?: Record<string, string>;
  }> = [
    { method: "GET", path: "/api/v1/admin/dashboard/overview" },
    { method: "GET", path: "/api/v1/admin/users" },
    {
      method: "PATCH",
      path: `/api/v1/admin/users/${farmerA.userId}/status`,
      body: { status: "ACTIVE", reason: "Unauthenticated check" },
    },
    { method: "GET", path: "/api/v1/admin/farms" },
    {
      method: "POST",
      path: `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`,
      body: {
        targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
        durationMinutes: 15,
        reason: "Unauthenticated check",
      },
    },
    {
      method: "GET",
      path: `/api/v1/admin/farms/${farmerA.farmId}/support-inspect`,
      headers: { "x-support-reason": "Unauthenticated inspection check" },
    },
    { method: "GET", path: "/api/v1/admin/subscriptions" },
    { method: "GET", path: "/api/v1/admin/content/species" },
    { method: "GET", path: "/api/v1/admin/support/tickets" },
    { method: "GET", path: "/api/v1/admin/monitoring/overview" },
    { method: "GET", path: "/api/v1/admin/configuration/flags" },
    { method: "GET", path: "/api/v1/admin/staff" },
    { method: "GET", path: "/api/v1/admin/audit-logs" },
    { method: "GET", path: "/api/v1/admin/backup/status" },
  ];
  const unauthStatuses: Record<string, number> = {};
  for (const item of unauthenticatedCases) {
    const response = await api(h.app, item.method, item.path, {
      body: item.body,
      headers: item.headers,
    });
    unauthStatuses[`${item.method} ${item.path}`] = response.status;
  }
  audit.check({
    id: "API-01",
    section,
    name: "Privileged admin APIs reject unauthenticated calls server-side",
    expected: "HTTP 401 for every admin module endpoint without a bearer token",
    actual: `${Object.values(unauthStatuses).filter((status) => status === 401).length}/${unauthenticatedCases.length} returned 401`,
    pass: Object.values(unauthStatuses).every((status) => status === 401),
    evidence: { statuses: unauthStatuses },
  });

  // Farmer tenant isolation on mobile resources.
  const crossFarmRead = await api(
    h.app,
    "GET",
    `/api/v1/farms/${farmerA.farmId}`,
    { token: farmerB.accessToken }
  );
  const crossFarmPatch = await api(
    h.app,
    "PATCH",
    `/api/v1/farms/${farmerA.farmId}`,
    {
      token: farmerB.accessToken,
      body: { nameEn: "Injected Cross Farm Name" },
    }
  );
  const crossFarmPond = await api(
    h.app,
    "POST",
    `/api/v1/farms/${farmerA.farmId}/ponds`,
    {
      token: farmerB.accessToken,
      body: {
        nameBn: "Injected Pond",
        nameEn: "Injected Pond",
        areaValue: 10,
        areaUnit: "DECIMAL",
      },
    }
  );
  const crossFarmExpenses = await api(
    h.app,
    "GET",
    `/api/v1/farms/${farmerA.farmId}/expenses`,
    { token: farmerB.accessToken }
  );
  audit.check({
    id: "API-02",
    section,
    name: "Farmer cannot access another farmer's farm or financial records",
    expected: "HTTP 403 CROSS_FARM_FORBIDDEN on farm read/update, pond create and expenses",
    actual: `read=${describeResponse(crossFarmRead)}; patch=${describeResponse(crossFarmPatch)}; pond=${describeResponse(crossFarmPond)}; expenses=${describeResponse(crossFarmExpenses)}`,
    pass:
      [crossFarmRead, crossFarmPatch, crossFarmPond, crossFarmExpenses].every(
        (response) =>
          response.status === 403 &&
          codeOfBody(response) === "CROSS_FARM_FORBIDDEN"
      ),
  });

  // Support inspection requires an active grant and reason header.
  const reasonHeader = {
    "x-support-reason": "Investigating support ticket escalation",
  };
  const inspectWithoutGrant = await api(
    h.app,
    "GET",
    `/api/v1/admin/farms/${farmerA.farmId}/support-inspect`,
    { token: admins.SUPPORT_AGENT.accessToken, headers: reasonHeader }
  );
  audit.check({
    id: "API-03",
    section,
    name: "SUPPORT_AGENT cannot inspect a farm without an active grant",
    expected: "HTTP 403 SUPPORT_GRANT_REQUIRED",
    actual: describeResponse(inspectWithoutGrant),
    pass:
      inspectWithoutGrant.status === 403 &&
      codeOfBody(inspectWithoutGrant) === "SUPPORT_GRANT_REQUIRED",
  });

  const supportTicketCreate = await api(
    h.app,
    "POST",
    "/api/v1/admin/support/tickets",
    {
      token: admins.SUPPORT_AGENT.accessToken,
      body: {
        userId: farmerA.userId,
        farmId: farmerA.farmId,
        subject: "Phase 12D support grant binding ticket",
        initialMessage:
          "Active ticket used to bind time-limited support inspections.",
        priority: "NORMAL",
      },
    }
  );
  const supportTicketId =
    stringOf(objectOf(objectOf(supportTicketCreate.body).ticket).id) ?? "";

  // A SUPPORT_AGENT must not be able to self-authorize access.
  const selfGrant = await api(
    h.app,
    "POST",
    `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`,
    {
      token: admins.SUPPORT_AGENT.accessToken,
      body: {
        targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
        ticketId: supportTicketId,
        durationMinutes: 15,
        reason: "Support agent self-granted access during audit",
      },
    }
  );
  const selfGrantBody = objectOf(selfGrant.body);
  const selfGrantId = stringOf(objectOf(selfGrantBody.grant).id);
  const selfGrantRow = selfGrantId
    ? await h.prisma.supportAccessGrant.findUnique({
        where: { id: selfGrantId },
      })
    : null;
  audit.check({
    id: "API-04",
    section,
    name: "SUPPORT_AGENT cannot self-grant farm support access",
    expected: "HTTP 403 ADMIN_PERMISSION_DENIED; SUPPORT_AGENT lacks platform.support.grant.request",
    actual: `${describeResponse(selfGrant)} ticket=${supportTicketId ? "present" : "missing"} actorIsTarget=${selfGrantRow ? selfGrantRow.requestedByAdminId === selfGrantRow.adminId : "not-created"} grantId=${selfGrantId ?? "none"}`,
    pass:
      selfGrant.status === 403 &&
      codeOfBody(selfGrant) === "ADMIN_PERMISSION_DENIED",
    severity: "Critical",
    evidence: {
      status: selfGrant.status,
      grantId: selfGrantId,
      actorId: admins.SUPPORT_AGENT.adminAccount.id,
      targetAdminId: selfGrantRow?.adminId ?? null,
      requestedByAdminId: selfGrantRow?.requestedByAdminId ?? null,
      selfGranted: selfGrantRow
        ? selfGrantRow.adminId === selfGrantRow.requestedByAdminId
        : false,
    },
  });

  const selfGrantedInspect = await api(
    h.app,
    "GET",
    `/api/v1/admin/farms/${farmerA.farmId}/support-inspect`,
    {
      token: admins.SUPPORT_AGENT.accessToken,
      headers: { "x-support-reason": "Inspecting after self-granted approval" },
    }
  );
  audit.check({
    id: "API-05",
    section,
    name: "Self-granted approval bypasses independent farm authorization",
    expected: "HTTP 403 SUPPORT_GRANT_REQUIRED when no independently approved grant exists",
    actual: `${describeResponse(selfGrantedInspect)} ponds=${arrayOf(objectOf(objectOf(selfGrantedInspect.body).farm).ponds).length} policy=${stringOf(objectOf(selfGrantedInspect.body).redactionPolicy) ?? "none"}`,
    pass:
      selfGrantedInspect.status === 403 &&
      codeOfBody(selfGrantedInspect) === "SUPPORT_GRANT_REQUIRED",
    severity: "Critical",
    evidence: {
      status: selfGrantedInspect.status,
      redactionPolicy: stringOf(
        objectOf(selfGrantedInspect.body).redactionPolicy
      ),
      farmId: farmerA.farmId,
      grantId: selfGrantId,
    },
  });

  // Request a real grant, approve it independently, then simulate expiry.
  await refreshAdminStepUp(h, admins.OPERATIONS_ADMIN.sessionId);
  const expiringGrantRequest = await api(
    h.app,
    "POST",
    `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`,
    {
      token: admins.OPERATIONS_ADMIN.accessToken,
      body: {
        targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
        ticketId: supportTicketId,
        durationMinutes: 30,
        reason: "Operations requested grant used for expiry verification",
      },
    }
  );
  const expiringGrantId =
    stringOf(objectOf(objectOf(expiringGrantRequest.body).grant).id) ?? "";
  await refreshAdminStepUp(h, admins.SUPER_ADMIN.sessionId);
  const expiringGrantApproval = expiringGrantId
    ? await api(
        h.app,
        "POST",
        `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${expiringGrantId}/approve`,
        {
          token: admins.SUPER_ADMIN.accessToken,
          body: {
            reason: "Independent approval for support expiry verification",
          },
        }
      )
    : expiringGrantRequest;
  if (expiringGrantId) {
    const createdAt = new Date(Date.now() - 3 * 60 * 60 * 1000);
    const expiresAt = new Date(Date.now() - 60_000);
    await h.prisma.supportAccessGrant.update({
      where: { id: expiringGrantId },
      data: { createdAt, expiresAt },
    });
  }
  await refreshAdminStepUp(h, admins.SUPPORT_AGENT.sessionId);
  const expiredGrantInspect = await api(
    h.app,
    "GET",
    `/api/v1/admin/farms/${farmerA.farmId}/support-inspect`,
    {
      token: admins.SUPPORT_AGENT.accessToken,
      headers: { "x-support-reason": "Checking expiry enforcement" },
    }
  );
  audit.check({
    id: "API-06",
    section,
    name: "Expired support access grant is rejected",
    expected: "HTTP 403 SUPPORT_GRANT_REQUIRED after expiresAt is in the past",
    actual: `request=${describeResponse(expiringGrantRequest)} approve=${describeResponse(expiringGrantApproval)} inspect=${describeResponse(expiredGrantInspect)}`,
    pass:
      expiringGrantRequest.status === 201 &&
      expiringGrantApproval.status === 200 &&
      expiredGrantInspect.status === 403 &&
      codeOfBody(expiredGrantInspect) === "SUPPORT_GRANT_REQUIRED",
    evidence: {
      requestStatus: expiringGrantRequest.status,
      approvalStatus: expiringGrantApproval.status,
      inspectStatus: expiredGrantInspect.status,
      grantId: expiringGrantId || null,
    },
  });

  // Independent authorization enables a redacted, reason-logged inspection.
  await refreshAdminStepUp(h, admins.OPERATIONS_ADMIN.sessionId);
  const independentGrant = await api(
    h.app,
    "POST",
    `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants`,
    {
      token: admins.OPERATIONS_ADMIN.accessToken,
      body: {
        targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
        ticketId: supportTicketId,
        durationMinutes: 30,
        reason: "Operations approved limited support inspection",
      },
    }
  );
  const independentGrantId =
    stringOf(objectOf(objectOf(independentGrant.body).grant).id) ?? "";
  await refreshAdminStepUp(h, admins.SUPER_ADMIN.sessionId);
  const independentApproval = independentGrantId
    ? await api(
        h.app,
        "POST",
        `/api/v1/admin/farms/${farmerA.farmId}/support-access-grants/${independentGrantId}/approve`,
        {
          token: admins.SUPER_ADMIN.accessToken,
          body: {
            reason: "Independent approval for redacted support inspection",
          },
        }
      )
    : independentGrant;
  await refreshAdminStepUp(h, admins.SUPPORT_AGENT.sessionId);
  const approvedInspect = await api(
    h.app,
    "GET",
    `/api/v1/admin/farms/${farmerA.farmId}/support-inspect`,
    {
      token: admins.SUPPORT_AGENT.accessToken,
      headers: { "x-support-reason": "Reviewing approved ticket diagnostics" },
    }
  );
  const inspectJson = JSON.stringify(approvedInspect.body);
  audit.check({
    id: "API-07",
    section,
    name: "Independently approved support inspection is redacted and logged",
    expected: "Request 201 PENDING, independent approval 200 APPROVED, inspect 200 FINANCE_AND_OWNER_PII_REDACTED, no owner phone or finance fields",
    actual: `request=${describeResponse(independentGrant)} approve=${describeResponse(independentApproval)}; inspect=${describeResponse(approvedInspect)}; policy=${stringOf(objectOf(approvedInspect.body).redactionPolicy) ?? "none"}`,
    pass:
      independentGrant.status === 201 &&
      independentApproval.status === 200 &&
      approvedInspect.status === 200 &&
      stringOf(objectOf(approvedInspect.body).redactionPolicy) ===
        "FINANCE_AND_OWNER_PII_REDACTED" &&
      !inspectJson.includes(farmerA.phone) &&
      !hasForbiddenField(approvedInspect.body, [
        "sales",
        "expenses",
        "payments",
        "monthlyPriceBdt",
        "subscription",
      ]),
  });

  await refreshAdminStepUp(h, admins.OPERATIONS_ADMIN.sessionId);
  const missingReason = await api(
    h.app,
    "GET",
    `/api/v1/admin/farms/${farmerA.farmId}/support-inspect`,
    {
      token: admins.OPERATIONS_ADMIN.accessToken,
      headers: { "x-support-reason": "short" },
    }
  );
  audit.check({
    id: "API-08",
    section,
    name: "Farm inspection requires a descriptive x-support-reason header",
    expected: "HTTP 403 SUPPORT_REASON_REQUIRED for reason shorter than 8 chars",
    actual: describeResponse(missingReason),
    pass:
      missingReason.status === 403 &&
      codeOfBody(missingReason) === "SUPPORT_REASON_REQUIRED",
  });

  // IDOR and invalid identifier handling.
  await refreshAllAdminStepUps(h, admins);
  const randomUuid = crypto.randomUUID();
  const missingCampaign = await api(
    h.app,
    "POST",
    `/api/v1/admin/content/campaigns/${randomUuid}/dispatch`,
    { token: admins.CONTENT_MANAGER.accessToken }
  );
  const invalidCampaign = await api(
    h.app,
    "POST",
    "/api/v1/admin/content/campaigns/not-a-uuid/dispatch",
    { token: admins.CONTENT_MANAGER.accessToken }
  );
  audit.check({
    id: "API-09",
    section,
    name: "Campaign dispatch handles unknown and malformed identifiers safely",
    expected: "unknown UUID -> 404; malformed UUID -> 422 VALIDATION_ERROR",
    actual: `unknown=${describeResponse(missingCampaign)}; malformed=${describeResponse(invalidCampaign)}`,
    pass:
      missingCampaign.status === 404 &&
      invalidCampaign.status === 422 &&
      codeOfBody(invalidCampaign) === "VALIDATION_ERROR",
  });

  const missingUserPatch = await api(
    h.app,
    "PATCH",
    `/api/v1/admin/users/${randomUuid}/status`,
    {
      token: admins.OPERATIONS_ADMIN.accessToken,
      body: { status: "SUSPENDED", reason: "IDOR unknown user check" },
    }
  );
  const malformedUserPatch = await api(
    h.app,
    "PATCH",
    "/api/v1/admin/users/not-a-uuid/status",
    {
      token: admins.OPERATIONS_ADMIN.accessToken,
      body: { status: "SUSPENDED", reason: "IDOR malformed user check" },
    }
  );
  audit.check({
    id: "API-10",
    section,
    name: "User status update handles unknown and malformed IDs safely",
    expected: "unknown UUID -> 404; malformed UUID -> 422 VALIDATION_ERROR",
    actual: `unknown=${describeResponse(missingUserPatch)}; malformed=${describeResponse(malformedUserPatch)}`,
    pass:
      missingUserPatch.status === 404 &&
      malformedUserPatch.status === 422 &&
      codeOfBody(malformedUserPatch) === "VALIDATION_ERROR",
  });

  const missingTicket = await api(
    h.app,
    "GET",
    `/api/v1/admin/support/tickets/${randomUuid}`,
    { token: admins.SUPPORT_AGENT.accessToken }
  );
  const malformedTicket = await api(
    h.app,
    "GET",
    "/api/v1/admin/support/tickets/not-a-uuid",
    { token: admins.SUPPORT_AGENT.accessToken }
  );
  audit.check({
    id: "API-11",
    section,
    name: "Support ticket lookup handles unknown and malformed IDs safely",
    expected: "unknown UUID -> 404; malformed UUID -> 422 VALIDATION_ERROR",
    actual: `unknown=${describeResponse(missingTicket)}; malformed=${describeResponse(malformedTicket)}`,
    pass:
      missingTicket.status === 404 &&
      malformedTicket.status === 422 &&
      codeOfBody(malformedTicket) === "VALIDATION_ERROR",
  });

  const missingSubscription = await api(
    h.app,
    "PATCH",
    `/api/v1/admin/subscriptions/${randomUuid}`,
    {
      token: admins.FINANCE_ADMIN.accessToken,
      body: { plan: "PRO", reason: "IDOR unknown subscription check" },
    }
  );
  const malformedSubscription = await api(
    h.app,
    "PATCH",
    "/api/v1/admin/subscriptions/not-a-uuid",
    {
      token: admins.FINANCE_ADMIN.accessToken,
      body: { plan: "PRO", reason: "IDOR malformed subscription check" },
    }
  );
  audit.check({
    id: "API-12",
    section,
    name: "Subscription update handles unknown and malformed IDs safely",
    expected: "unknown UUID -> 404; malformed UUID -> 422 VALIDATION_ERROR",
    actual: `unknown=${describeResponse(missingSubscription)}; malformed=${describeResponse(malformedSubscription)}`,
    pass:
      missingSubscription.status === 404 &&
      malformedSubscription.status === 422 &&
      codeOfBody(malformedSubscription) === "VALIDATION_ERROR",
  });

  // Mass assignment protection (unknown JSON fields are stripped by Zod).
  const userBefore = await h.prisma.user.findUniqueOrThrow({
    where: { id: farmerA.userId },
  });
  const massUserPatch = await api(
    h.app,
    "PATCH",
    `/api/v1/admin/users/${farmerA.userId}/status`,
    {
      token: admins.OPERATIONS_ADMIN.accessToken,
      body: {
        status: "SUSPENDED",
        reason: "Mass assignment verification",
        phone: "+8801999999999",
        displayNameEn: "Injected Display Name",
        failedLoginAttempts: 0,
      },
    }
  );
  const userAfter = await h.prisma.user.findUniqueOrThrow({
    where: { id: farmerA.userId },
  });
  audit.check({
    id: "API-13",
    section,
    name: "User status endpoint ignores mass-assignment fields",
    expected: "status changes to SUSPENDED; phone/displayNameEn remain unchanged",
    actual: `${describeResponse(massUserPatch)} status=${userAfter.status} phoneUnchanged=${userAfter.phone === userBefore.phone} displayNameUnchanged=${userAfter.displayNameEn === userBefore.displayNameEn}`,
    pass:
      massUserPatch.status === 200 &&
      userAfter.status === "SUSPENDED" &&
      userAfter.phone === userBefore.phone &&
      userAfter.displayNameEn === userBefore.displayNameEn,
  });

  const subscriptionBefore = await h.prisma.subscription.findUniqueOrThrow({
    where: { farmId: farmerA.farmId },
  });
  const massSubscriptionPatch = await api(
    h.app,
    "PATCH",
    `/api/v1/admin/subscriptions/${farmerA.farmId}`,
    {
      token: admins.FINANCE_ADMIN.accessToken,
      body: {
        plan: "PRO",
        status: "ACTIVE",
        monthlyPriceBdt: 299,
        reason: "Mass assignment subscription verification",
        farmId: farmerB.farmId,
        id: randomUuid,
        updatedByAdminId: admins.SUPER_ADMIN.adminAccount.id,
      },
    }
  );
  const subscriptionAfter = await h.prisma.subscription.findUniqueOrThrow({
    where: { id: subscriptionBefore.id },
  });
  audit.check({
    id: "API-14",
    section,
    name: "Subscription endpoint ignores mass-assignment identifiers",
    expected: "subscription id/farmId unchanged; plan/status/price updated; updatedByAdminId is caller",
    actual: `${describeResponse(massSubscriptionPatch)} idUnchanged=${subscriptionAfter.id === subscriptionBefore.id} farmUnchanged=${subscriptionAfter.farmId === subscriptionBefore.farmId} updatedByCaller=${subscriptionAfter.updatedByAdminId === admins.FINANCE_ADMIN.adminAccount.id}`,
    pass:
      massSubscriptionPatch.status === 200 &&
      subscriptionAfter.id === subscriptionBefore.id &&
      subscriptionAfter.farmId === subscriptionBefore.farmId &&
      subscriptionAfter.plan === "PRO" &&
      subscriptionAfter.status === "ACTIVE" &&
      Number(subscriptionAfter.monthlyPriceBdt) === 299 &&
      subscriptionAfter.updatedByAdminId ===
        admins.FINANCE_ADMIN.adminAccount.id,
  });

  const ticketWithExtras = await api(
    h.app,
    "POST",
    "/api/v1/admin/support/tickets",
    {
      token: admins.SUPPORT_AGENT.accessToken,
      body: {
        userId: farmerB.userId,
        farmId: farmerB.farmId,
        subject: "Mass assignment support ticket check",
        initialMessage: "Mass assignment payload with extra fields.",
        priority: "HIGH",
        status: "CLOSED",
        ticketNumber: "HACKED-123",
      },
    }
  );
  const createdTicket = objectOf(objectOf(ticketWithExtras.body).ticket);
  audit.check({
    id: "API-15",
    section,
    name: "Support ticket creation ignores mass-assignment status/number",
    expected: "HTTP 201, server-generated TCK number, status OPEN",
    actual: `${describeResponse(ticketWithExtras)} ticketNumber=${stringOf(createdTicket.ticketNumber) ?? "none"} status=${stringOf(createdTicket.status) ?? "none"}`,
    pass:
      ticketWithExtras.status === 201 &&
      stringOf(createdTicket.ticketNumber)?.startsWith("TCK-") === true &&
      stringOf(createdTicket.ticketNumber) !== "HACKED-123" &&
      stringOf(createdTicket.status) === "OPEN",
  });

  const massStaffEmail = "phase12d-mass-staff@pukurbondhu.test";
  const massStaffCreate = await api(h.app, "POST", "/api/v1/admin/staff", {
    token: admins.SUPER_ADMIN.accessToken,
    body: {
      email: massStaffEmail,
      displayName: "Mass Assignment Staff",
      password: "MassAssignmentPass123!",
      roleCode: "CONTENT_MANAGER",
      reason: "Mass assignment staff verification",
      status: "SUSPENDED",
      failedLoginAttempts: 99,
      mfa: { isEnabled: true },
    },
  });
  const storedMassStaff = await h.prisma.adminAccount.findUnique({
    where: { email: massStaffEmail },
    include: { mfa: true },
  });
  audit.check({
    id: "API-16",
    section,
    name: "Staff creation ignores mass-assignment status/MFA fields",
    expected: "new account ACTIVE, failedLoginAttempts=0, MFA record absent",
    actual: `${describeResponse(massStaffCreate)} status=${storedMassStaff?.status ?? "missing"} attempts=${String(storedMassStaff?.failedLoginAttempts)} mfa=${storedMassStaff?.mfa ? "present" : "absent"}`,
    pass:
      massStaffCreate.status === 201 &&
      storedMassStaff?.status === "ACTIVE" &&
      storedMassStaff.failedLoginAttempts === 0 &&
      storedMassStaff.mfa === null,
  });

  // Malformed and invalid payloads.
  await refreshAllAdminStepUps(h, admins);
  const malformedJson = await api(
    h.app,
    "POST",
    "/api/v1/admin/auth/login",
    { rawBody: '{"email":"broken@pukurbondhu.test","password":' }
  );
  audit.check({
    id: "API-17",
    section,
    name: "Malformed JSON is rejected as a client error",
    expected: "HTTP 400 INVALID_JSON",
    actual: describeResponse(malformedJson),
    pass: malformedJson.status === 400,
    severity: "Medium",
    evidence: {
      status: malformedJson.status,
      code: codeOfBody(malformedJson),
    },
  });

  const oversizedJson = JSON.stringify({
    code: "BIG_BODY",
    nameBn: "x".repeat(1_100_000),
    nameEn: "Oversized",
    scientificName: "Oversized payload",
    category: "CARP",
    advisorySource: "Audit test",
  });
  const oversizedResponse = await api(
    h.app,
    "POST",
    "/api/v1/admin/content/species",
    {
      token: admins.CONTENT_MANAGER.accessToken,
      rawBody: oversizedJson,
    }
  );
  audit.check({
    id: "API-18",
    section,
    name: "Oversized JSON body is rejected as payload too large",
    expected: "HTTP 413 PAYLOAD_TOO_LARGE",
    actual: describeResponse(oversizedResponse),
    pass: oversizedResponse.status === 413,
    severity: "Medium",
    evidence: {
      status: oversizedResponse.status,
      code: codeOfBody(oversizedResponse),
      bodyBytes: oversizedJson.length,
    },
  });

  const invalidSubscriptionPayload = await api(
    h.app,
    "PATCH",
    `/api/v1/admin/subscriptions/${farmerA.farmId}`,
    {
      token: admins.FINANCE_ADMIN.accessToken,
      body: {
        status: "BOGUS_STATUS",
        monthlyPriceBdt: -10,
        reason: "Invalid subscription payload check",
      },
    }
  );
  audit.check({
    id: "API-19",
    section,
    name: "Invalid enum and negative numeric payloads return validation errors",
    expected: "HTTP 422 VALIDATION_ERROR with fieldErrors",
    actual: describeResponse(invalidSubscriptionPayload),
    pass:
      invalidSubscriptionPayload.status === 422 &&
      Object.keys(
        objectOf(objectOf(invalidSubscriptionPayload.body).fieldErrors)
      ).length >= 2,
  });

  const injectionQuery = await api(
    h.app,
    "GET",
    `/api/v1/admin/users?q=${encodeURIComponent("' OR 1=1 --")}`,
    { token: admins.SUPER_ADMIN.accessToken }
  );
  audit.check({
    id: "API-20",
    section,
    name: "Search filter handles SQL-like input as data, not SQL",
    expected: "HTTP 200 with zero matching users, no 500 error",
    actual: `${describeResponse(injectionQuery)} total=${String(objectOf(injectionQuery.body).total)}`,
    pass:
      injectionQuery.status === 200 &&
      objectOf(injectionQuery.body).total === 0,
  });

  // Repeated campaign dispatch duplicates side effects.
  await refreshAdminStepUp(h, admins.CONTENT_MANAGER.sessionId);
  const activeUserCount = await h.prisma.user.count({
    where: { status: "ACTIVE" },
  });
  const campaignCreate = await api(
    h.app,
    "POST",
    "/api/v1/admin/content/campaigns",
    {
      token: admins.CONTENT_MANAGER.accessToken,
      body: {
        titleBn: "পুনরাবৃত্তি পরীক্ষা",
        titleEn: "Repeated dispatch verification",
        bodyBn: "এটি একটি নিরাপদ পরীক্ষামূলক বার্তা।",
        bodyEn: "This is a safe audit verification campaign.",
        targetRole: "ALL",
      },
    }
  );
  const campaignId = stringOf(
    objectOf(objectOf(campaignCreate.body).campaign).id
  );
  let firstDispatch = campaignCreate;
  let secondDispatch = campaignCreate;
  let firstDispatchCount = 0;
  let secondDispatchCount = 0;
  if (campaignId) {
    firstDispatch = await api(
      h.app,
      "POST",
      `/api/v1/admin/content/campaigns/${campaignId}/dispatch`,
      { token: admins.CONTENT_MANAGER.accessToken }
    );
    firstDispatchCount = await h.prisma.notification.count({
      where: { campaignId },
    });
    secondDispatch = await api(
      h.app,
      "POST",
      `/api/v1/admin/content/campaigns/${campaignId}/dispatch`,
      { token: admins.CONTENT_MANAGER.accessToken }
    );
    secondDispatchCount = await h.prisma.notification.count({
      where: { campaignId },
    });
  }
  audit.check({
    id: "API-21",
    section,
    name: "Repeated campaign dispatch is idempotent or rejected after first dispatch",
    expected: `first dispatch creates ${activeUserCount} notification(s); second dispatch returns 409/400 and creates none`,
    actual: `campaign=${describeResponse(campaignCreate)} first=${describeResponse(firstDispatch)} notificationsAfterFirst=${firstDispatchCount} second=${describeResponse(secondDispatch)} notificationsAfterSecond=${secondDispatchCount}`,
    pass:
      campaignCreate.status === 201 &&
      firstDispatch.status === 200 &&
      firstDispatchCount === activeUserCount &&
      (secondDispatch.status === 409 || secondDispatch.status === 400) &&
      secondDispatchCount === firstDispatchCount,
    severity: "Medium",
    evidence: {
      campaignId,
      activeUserCount,
      firstDispatchStatus: firstDispatch.status,
      secondDispatchStatus: secondDispatch.status,
      notificationsAfterFirst: firstDispatchCount,
      notificationsAfterSecond: secondDispatchCount,
    },
  });

  const mobileNotifications = await api(
    h.app,
    "GET",
    "/api/v1/notifications",
    { token: farmerB.accessToken }
  );
  const campaignNotifications = arrayOf(
    objectOf(mobileNotifications.body).notifications
  )
    .map(objectOf)
    .filter((notification) => notification.campaignId === campaignId);
  const firstNotification = campaignNotifications[0];
  const firstNotificationId = firstNotification
    ? stringOf(firstNotification.id)
    : null;
  const readResponse = firstNotificationId
    ? await api(
        h.app,
        "POST",
        `/api/v1/notifications/${firstNotificationId}/read`,
        { token: farmerB.accessToken }
      )
    : null;
  const storedNotification = firstNotificationId
    ? await h.prisma.notification.findUnique({
        where: { id: firstNotificationId },
      })
    : null;
  audit.check({
    id: "API-22",
    section,
    name: "In-app notification creation and read-state transition work",
    expected: "mobile list contains campaign notification; mark-read returns 200 and persists readAt",
    actual: `list=${describeResponse(mobileNotifications)} campaignNotifications=${campaignNotifications.length} readStatus=${readResponse?.status ?? "n/a"} readAtSet=${storedNotification?.readAt !== null && storedNotification?.readAt !== undefined}`,
    pass:
      mobileNotifications.status === 200 &&
      campaignNotifications.length > 0 &&
      readResponse?.status === 200 &&
      storedNotification?.readAt !== null &&
      storedNotification?.readAt !== undefined,
  });

  // Audit payload redaction.
  await writeAdminAuditLog({
    adminId: admins.SUPER_ADMIN.adminAccount.id,
    action: "PHASE12D_REDACTION_CHECK",
    targetType: "security_test",
    targetId: farmerB.userId,
    reason: "Synthetic sensitive payload redaction verification",
    requestId: "phase12d-redaction-request",
    ip: "::ffff:127.0.0.1",
    before: {
      password: "PlainPassword123!",
      authorization: "Bearer raw-jwt-token",
      nested: {
        token: "raw-token-value",
        phone: "+8801712345678",
        safe: "visible",
      },
    },
    after: {
      secret: "s3cr3t-value",
      maskedList: [{ mobile: "+8801811111111" }],
    },
  });
  const redactionRead = await api(
    h.app,
    "GET",
    "/api/v1/admin/audit-logs?action=PHASE12D_REDACTION_CHECK",
    { token: admins.SUPER_ADMIN.accessToken }
  );
  const redactionLog = objectOf(
    arrayOf(objectOf(redactionRead.body).logs)[0]
  );
  const beforeJson = objectOf(redactionLog.beforeJson);
  const nestedBefore = objectOf(beforeJson.nested);
  const afterJson = objectOf(redactionLog.afterJson);
  const firstMasked = objectOf(arrayOf(afterJson.maskedList)[0]);
  const redactionText = JSON.stringify(redactionRead.body);
  audit.check({
    id: "API-23",
    section,
    name: "Sensitive audit before/after fields are redacted and phones masked",
    expected: "password/token/secret/authorization => [REDACTED]; phone/mobile masked; raw IP hashed",
    actual: `password=${String(beforeJson.password)} token=${String(nestedBefore.token)} authorization=${String(beforeJson.authorization)} secret=${String(afterJson.secret)} phone=${String(nestedBefore.phone)} mobile=${String(firstMasked.mobile)} ipHashLength=${String(redactionLog.ipHash).length}`,
    pass:
      redactionRead.status === 200 &&
      beforeJson.password === "[REDACTED]" &&
      nestedBefore.token === "[REDACTED]" &&
      beforeJson.authorization === "[REDACTED]" &&
      afterJson.secret === "[REDACTED]" &&
      stringOf(nestedBefore.phone)?.includes("***") === true &&
      stringOf(firstMasked.mobile)?.includes("***") === true &&
      !redactionText.includes("PlainPassword123!") &&
      !redactionText.includes("raw-jwt-token") &&
      !redactionText.includes("+8801712345678") &&
      !redactionText.includes("+8801811111111") &&
      stringOf(redactionLog.ipHash)?.length === 32 &&
      !redactionText.includes("::ffff:127.0.0.1"),
    evidence: {
      ipHashLength: stringOf(redactionLog.ipHash)?.length ?? 0,
      requestId: stringOf(redactionLog.requestId),
    },
  });

  // Audit API has no mutation route and the DB trigger blocks tampering.
  const auditPatch = await api(h.app, "PATCH", "/api/v1/admin/audit-logs", {
    token: admins.SUPER_ADMIN.accessToken,
    body: { reason: "tamper attempt" },
  });
  const auditLogId = stringOf(redactionLog.id) ?? "";
  let dbMutationBlocked = false;
  let dbMutationMessage = "";
  if (auditLogId) {
    try {
      await h.pglite.query(
        `UPDATE "admin_audit_logs" SET "reason" = 'tampered' WHERE "id" = $1`,
        [auditLogId]
      );
    } catch (err) {
      dbMutationMessage = err instanceof Error ? err.message : String(err);
      dbMutationBlocked = /append-only/i.test(dbMutationMessage);
    }
  }
  audit.check({
    id: "API-24",
    section,
    name: "Audit history cannot be modified through API or direct SQL",
    expected: "PATCH /audit-logs -> 404; SQL UPDATE rejected by append-only trigger",
    actual: `api=${describeResponse(auditPatch)}; sqlBlocked=${dbMutationBlocked}`,
    pass: auditPatch.status === 404 && dbMutationBlocked,
    evidence: {
      sqlError: dbMutationMessage.slice(0, 200),
    },
  });

  // Support access operations are traceable in the immutable ledger.
  const farmAuditRead = await api(
    h.app,
    "GET",
    "/api/v1/admin/audit-logs?targetType=farm&pageSize=100",
    { token: admins.SUPER_ADMIN.accessToken }
  );
  const farmLogs = arrayOf(objectOf(farmAuditRead.body).logs).map(objectOf);
  const actionCounts: Record<string, number> = {};
  let auditFieldsComplete = true;
  for (const log of farmLogs) {
    const action = stringOf(log.action) ?? "unknown";
    actionCounts[action] = (actionCounts[action] ?? 0) + 1;
    if (
      !stringOf(log.reason) ||
      !stringOf(log.requestId) ||
      stringOf(log.ipHash)?.length !== 32
    ) {
      auditFieldsComplete = false;
    }
  }
  audit.check({
    id: "API-25",
    section,
    name: "Support grant, inspection and denial events are audit-logged",
    expected: "SUPPORT_ACCESS_REQUESTED, SUPPORT_ACCESS_APPROVED, FARM_SUPPORT_INSPECT and FARM_SUPPORT_INSPECT_DENIED rows with actor/reason/requestId/ipHash",
    actual: `HTTP ${farmAuditRead.status} actions=${JSON.stringify(actionCounts)} auditFieldsComplete=${auditFieldsComplete}`,
    pass:
      farmAuditRead.status === 200 &&
      (actionCounts.SUPPORT_ACCESS_REQUESTED ?? 0) >= 2 &&
      (actionCounts.SUPPORT_ACCESS_APPROVED ?? 0) >= 2 &&
      (actionCounts.FARM_SUPPORT_INSPECT ?? 0) >= 1 &&
      (actionCounts.FARM_SUPPORT_INSPECT_DENIED ?? 0) >= 2 &&
      auditFieldsComplete,
    evidence: { actionCounts, auditFieldsComplete },
  });
}
