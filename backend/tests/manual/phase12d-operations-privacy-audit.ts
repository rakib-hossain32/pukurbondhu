import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  api,
  arrayOf,
  describeResponse,
  completeMfaLogin,
  hasForbiddenField,
  objectOf,
  stringOf,
  type AuditRecorder,
} from "./phase12d-audit-helpers.js";
import {
  createFarmerWithFarm,
  createFiveAdmins,
  createMobileUserOnly,
  type MobileFarmer,
} from "./phase12d-audit-fixtures.js";

function codeOfBody(response: Awaited<ReturnType<typeof api>>): string {
  return stringOf(objectOf(response.body).code) ?? "";
}

function hasDocumentedDeletionRetentionPolicy(): boolean {
  const relativePath =
    "docs/implementation/admin-console/ADMIN_PRIVACY_AUDIT.md";
  const candidates = [
    path.resolve(process.cwd(), relativePath),
    path.resolve(process.cwd(), "..", relativePath),
  ];
  const policyDoc = candidates.find((candidate) => fs.existsSync(candidate));
  if (!policyDoc) return false;
  const content = fs.readFileSync(policyDoc, "utf8").replace(/\s+/g, " ");
  return (
    content.includes("## Account Deletion Retention Policy") &&
    content.includes("Farm operational records") &&
    content.includes("Subscription records") &&
    content.includes("deleted:<id>")
  );
}

export async function runOperationsPrivacyAudit(
  audit: AuditRecorder
): Promise<void> {
  process.env.NODE_ENV = "test";
  const { createBackendTestHarness } = await import(
    "../helpers/test-harness.js"
  );
  const h = await createBackendTestHarness();
  let opsFarmer: MobileFarmer;

  try {
    const admins = await createFiveAdmins(h, "Phase12dOps");
    opsFarmer = await createFarmerWithFarm(h, {
      phone: "+8801712000120",
      displayNameEn: "Operations Farmer",
      farmNameEn: "Operations Farm",
      districtBn: "ঢাকা",
      upazilaBn: "সাভার",
      withPond: true,
    });
    const secondFarmer = await createFarmerWithFarm(h, {
      phone: "+8801712000121",
      displayNameEn: "Chattogram Segment Farmer",
      farmNameEn: "Chattogram Segment Farm",
      districtBn: "চট্টগ্রাম",
      upazilaBn: "পটিয়া",
      withPond: true,
    });
    const deleteFarmer = await createFarmerWithFarm(h, {
      phone: "+8801712000122",
      displayNameEn: "Deletion Farmer",
      farmNameEn: "Deletion Farm",
      districtBn: "খুলনা",
      upazilaBn: "ডুমুরিয়া",
      withPond: false,
    });
    const deleteFarmerTwo = await createMobileUserOnly(h, {
      phone: "+8801712000123",
      displayNameEn: "Second Deletion Farmer",
    });
    const rejectFarmer = await createMobileUserOnly(h, {
      phone: "+8801712000124",
      displayNameEn: "Rejected Deletion Farmer",
    });

    const opsSection = "5. Admin operations";

    // User suspension and reactivation.
    const suspendResponse = await api(
      h.app,
      "PATCH",
      `/api/v1/admin/users/${opsFarmer.userId}/status`,
      {
        token: admins.OPERATIONS_ADMIN.accessToken,
        body: {
          status: "SUSPENDED",
          reason: "Phase 12D suspension verification",
        },
      }
    );
    const suspendedUser = await h.prisma.user.findUniqueOrThrow({
      where: { id: opsFarmer.userId },
    });
    const activeSessionsAfterSuspend = await h.prisma.userSession.count({
      where: { userId: opsFarmer.userId, revokedAt: null },
    });
    const suspendedAccess = await api(h.app, "GET", "/api/v1/farms", {
      token: opsFarmer.accessToken,
    });
    audit.check({
      id: "OPS-01",
      section: opsSection,
      name: "User suspension revokes sessions and blocks mobile access",
      expected: "PATCH 200, status SUSPENDED, reason/date saved, active sessions=0, old token HTTP 403 ACCOUNT_INACTIVE",
      actual: `${describeResponse(suspendResponse)} status=${suspendedUser.status} activeSessions=${activeSessionsAfterSuspend} oldToken=${describeResponse(suspendedAccess)}`,
      pass:
        suspendResponse.status === 200 &&
        suspendedUser.status === "SUSPENDED" &&
        suspendedUser.suspendedReason !== null &&
        suspendedUser.suspendedAt !== null &&
        activeSessionsAfterSuspend === 0 &&
        suspendedAccess.status === 403 &&
        codeOfBody(suspendedAccess) === "ACCOUNT_INACTIVE",
    });

    const reactivateResponse = await api(
      h.app,
      "PATCH",
      `/api/v1/admin/users/${opsFarmer.userId}/status`,
      {
        token: admins.OPERATIONS_ADMIN.accessToken,
        body: {
          status: "ACTIVE",
          reason: "Phase 12D reactivation verification",
        },
      }
    );
    const reactivatedUser = await h.prisma.user.findUniqueOrThrow({
      where: { id: opsFarmer.userId },
    });
    const oldTokenAfterReactivate = await api(h.app, "GET", "/api/v1/farms", {
      token: opsFarmer.accessToken,
    });
    const relogin = await h.loginMobileUser({
      phone: opsFarmer.phone,
      displayNameBn: "Operations Farmer BN",
      displayNameEn: "Operations Farmer",
      deviceId: "phase12d-relogin",
    });
    opsFarmer.accessToken = relogin.accessToken;
    audit.check({
      id: "OPS-02",
      section: opsSection,
      name: "User reactivation restores login while revoked old tokens stay invalid",
      expected: "PATCH 200, status ACTIVE, old token 401 SESSION_REVOKED, fresh OTP login 200",
      actual: `${describeResponse(reactivateResponse)} status=${reactivatedUser.status} oldToken=${describeResponse(oldTokenAfterReactivate)} freshUserId=${relogin.user.id}`,
      pass:
        reactivateResponse.status === 200 &&
        reactivatedUser.status === "ACTIVE" &&
        reactivatedUser.suspendedReason === null &&
        oldTokenAfterReactivate.status === 401 &&
        relogin.user.id === opsFarmer.userId,
    });

    // Subscription status change by FINANCE_ADMIN.
    const subscriptionEndAt = new Date(
      Date.now() + 30 * 24 * 60 * 60 * 1000
    ).toISOString();
    const subscriptionUpdate = await api(
      h.app,
      "PATCH",
      `/api/v1/admin/subscriptions/${opsFarmer.farmId}`,
      {
        token: admins.FINANCE_ADMIN.accessToken,
        body: {
          plan: "PRO",
          status: "ACTIVE",
          monthlyPriceBdt: 299,
          endAt: subscriptionEndAt,
          reason: "Finance verified manual subscription payment",
        },
      }
    );
    const storedSubscription = await h.prisma.subscription.findUniqueOrThrow({
      where: { farmId: opsFarmer.farmId },
    });
    const subscriptionAudit = await h.prisma.adminAuditLog.findFirst({
      where: {
        action: "SUBSCRIPTION_UPDATED",
        targetId: storedSubscription.id,
      },
    });
    audit.check({
      id: "OPS-03",
      section: opsSection,
      name: "FINANCE_ADMIN can change subscription plan, status and price with audit",
      expected: "PATCH 200, DB PRO/ACTIVE/299 BDT, SUBSCRIPTION_UPDATED audit present",
      actual: `${describeResponse(subscriptionUpdate)} plan=${storedSubscription.plan} status=${storedSubscription.status} price=${String(storedSubscription.monthlyPriceBdt)} audit=${Boolean(subscriptionAudit)}`,
      pass:
        subscriptionUpdate.status === 200 &&
        storedSubscription.plan === "PRO" &&
        storedSubscription.status === "ACTIVE" &&
        Number(storedSubscription.monthlyPriceBdt) === 299 &&
        subscriptionAudit !== null &&
        storedSubscription.updatedByAdminId ===
          admins.FINANCE_ADMIN.adminAccount.id,
    });

    const repeatedSubscriptionUpdate = await api(
      h.app,
      "PATCH",
      `/api/v1/admin/subscriptions/${opsFarmer.farmId}`,
      {
        token: admins.FINANCE_ADMIN.accessToken,
        body: {
          plan: "PRO",
          status: "ACTIVE",
          monthlyPriceBdt: 299,
          endAt: subscriptionEndAt,
          reason: "Finance verified manual subscription payment",
        },
      }
    );
    const subscriptionAuditCount = await h.prisma.adminAuditLog.count({
      where: {
        action: "SUBSCRIPTION_UPDATED",
        targetId: storedSubscription.id,
      },
    });
    audit.check({
      id: "OPS-04",
      section: opsSection,
      name: "Repeated subscription update is state-idempotent and fully audited",
      expected: "second PATCH 200, final state unchanged, two separate audit records",
      actual: `${describeResponse(repeatedSubscriptionUpdate)} auditRows=${subscriptionAuditCount}`,
      pass: repeatedSubscriptionUpdate.status === 200 && subscriptionAuditCount === 2,
      evidence: { subscriptionAuditCount },
    });

    // Staff lifecycle: create, login, suspend, reactivate, role change.
    const staffPassword = "Phase12dOpsStaffPass123!";
    const createStaff = await api(h.app, "POST", "/api/v1/admin/staff", {
      token: admins.SUPER_ADMIN.accessToken,
      body: {
        email: "phase12d-ops-lifecycle@pukurbondhu.test",
        displayName: "Lifecycle Staff",
        password: staffPassword,
        roleCode: "SUPPORT_AGENT",
        reason: "Phase 12D staff lifecycle verification",
      },
    });
    const staffLoginOne = await completeMfaLogin(h.app, {
      email: "phase12d-ops-lifecycle@pukurbondhu.test",
      password: staffPassword,
    });
    const staffTokenOne = staffLoginOne.token;
    const staffAccountId =
      stringOf(objectOf(objectOf(createStaff.body).adminAccount).id) ?? "";
    const suspendStaff = await api(
      h.app,
      "PATCH",
      `/api/v1/admin/staff/${staffAccountId}/status`,
      {
        token: admins.SUPER_ADMIN.accessToken,
        body: {
          status: "SUSPENDED",
          reason: "Phase 12D staff suspension verification",
        },
      }
    );
    const suspendedStaffMe = await api(h.app, "GET", "/api/v1/admin/auth/me", {
      token: staffTokenOne,
    });
    const suspendedStaffLogin = await api(
      h.app,
      "POST",
      "/api/v1/admin/auth/login",
      {
        body: {
          email: "phase12d-ops-lifecycle@pukurbondhu.test",
          password: staffPassword,
        },
      }
    );
    const reactivateStaff = await api(
      h.app,
      "PATCH",
      `/api/v1/admin/staff/${staffAccountId}/status`,
      {
        token: admins.SUPER_ADMIN.accessToken,
        body: {
          status: "ACTIVE",
          reason: "Phase 12D staff reactivation verification",
        },
      }
    );
    const staffLoginTwo = await completeMfaLogin(h.app, {
      email: "phase12d-ops-lifecycle@pukurbondhu.test",
      password: staffPassword,
      totpSecret: staffLoginOne.secret,
    });
    const staffTokenTwo = staffLoginTwo.token;
    const staffRoleChange = await api(
      h.app,
      "PATCH",
      `/api/v1/admin/staff/${staffAccountId}/role`,
      {
        token: admins.SUPER_ADMIN.accessToken,
        body: {
          roleCode: "CONTENT_MANAGER",
          reason: "Phase 12D staff role change verification",
        },
      }
    );
    const oldStaffTokenAfterRoleChange = await api(
      h.app,
      "GET",
      "/api/v1/admin/auth/me",
      { token: staffTokenTwo }
    );
    audit.check({
      id: "OPS-05",
      section: opsSection,
      name: "Staff create, suspend, reactivate and role change revoke sessions correctly",
      expected: "create 201, suspend blocks token/login, reactivate restores login, role change revokes old token",
      actual: `create=${describeResponse(createStaff)} suspend=${describeResponse(suspendStaff)} suspendedMe=${suspendedStaffMe.status} suspendedLogin=${describeResponse(suspendedStaffLogin)} reactivate=${describeResponse(reactivateStaff)} login2TokenPresent=${Boolean(staffTokenTwo)} roleChange=${describeResponse(staffRoleChange)} oldToken=${oldStaffTokenAfterRoleChange.status}`,
      pass:
        createStaff.status === 201 &&
        suspendStaff.status === 200 &&
        suspendedStaffMe.status === 401 &&
        suspendedStaffLogin.status === 403 &&
        codeOfBody(suspendedStaffLogin) === "ADMIN_ACCOUNT_INACTIVE" &&
        reactivateStaff.status === 200 &&
        Boolean(staffTokenTwo) &&
        staffRoleChange.status === 200 &&
        oldStaffTokenAfterRoleChange.status === 401,
    });

    const selfSuspend = await api(
      h.app,
      "PATCH",
      `/api/v1/admin/staff/${admins.SUPER_ADMIN.adminAccount.id}/status`,
      {
        token: admins.SUPER_ADMIN.accessToken,
        body: {
          status: "SUSPENDED",
          reason: "Self suspension must be blocked",
        },
      }
    );
    audit.check({
      id: "OPS-06",
      section: opsSection,
      name: "Administrator cannot suspend their own account",
      expected: "HTTP 403",
      actual: describeResponse(selfSuspend),
      pass: selfSuspend.status === 403,
    });

    // Content publishing.
    const draftSpecies = await api(
      h.app,
      "POST",
      "/api/v1/admin/content/species",
      {
        token: admins.CONTENT_MANAGER.accessToken,
        body: {
          code: "PHASE12D_CARP",
          nameBn: "ফেজ ১২ডি কার্প",
          nameEn: "Phase 12D Carp",
          scientificName: "Cyprinus auditus",
          category: "CARP",
          advisorySource: "Phase 12D audit suite",
          isPublished: false,
        },
      }
    );
    const publishedSpecies = await api(
      h.app,
      "POST",
      "/api/v1/admin/content/species",
      {
        token: admins.CONTENT_MANAGER.accessToken,
        body: {
          code: "PHASE12D_CARP",
          nameBn: "ফেজ ১২ডি কার্প",
          nameEn: "Phase 12D Carp",
          scientificName: "Cyprinus auditus",
          category: "CARP",
          advisoryNotesBn: "প্রকাশিত নিরাপদ পরীক্ষামূলক নির্দেশনা।",
          advisorySource: "Phase 12D audit suite",
          isPublished: true,
        },
      }
    );
    const storedSpecies = await h.prisma.species.findUniqueOrThrow({
      where: { code: "PHASE12D_CARP" },
    });
    const speciesAuditCount = await h.prisma.adminAuditLog.count({
      where: {
        action: "SPECIES_CATALOG_UPSERTED",
        targetId: storedSpecies.id,
      },
    });
    audit.check({
      id: "OPS-07",
      section: opsSection,
      name: "CONTENT_MANAGER can draft and publish species content",
      expected: "draft 201, publish upsert 201, DB isPublished=true, >=2 audit rows",
      actual: `draft=${describeResponse(draftSpecies)} publish=${describeResponse(publishedSpecies)} isPublished=${storedSpecies.isPublished} auditRows=${speciesAuditCount}`,
      pass:
        draftSpecies.status === 201 &&
        publishedSpecies.status === 201 &&
        storedSpecies.isPublished === true &&
        storedSpecies.updatedByAdminId ===
          admins.CONTENT_MANAGER.adminAccount.id &&
        speciesAuditCount >= 2,
    });

    const maintenanceAnnouncement = await api(
      h.app,
      "POST",
      "/api/v1/admin/content/announcements",
      {
        token: admins.CONTENT_MANAGER.accessToken,
        body: {
          titleBn: "নির্ধারিত রক্ষণাবেক্ষণ বিজ্ঞপ্তি",
          titleEn: "Scheduled maintenance notice",
          bodyBn: "আজ রাত ২টা থেকে ২টা ১৫ মিনিট পর্যন্ত রক্ষণাবেক্ষণ চলবে।",
          bodyEn: "Scheduled maintenance tonight from 02:00 to 02:15.",
          category: "MAINTENANCE",
          audienceRole: "ALL",
          isPublished: true,
        },
      }
    );
    const storedAnnouncement = await h.prisma.announcement.findUnique({
      where: {
        id:
          stringOf(
            objectOf(objectOf(maintenanceAnnouncement.body).announcement).id
          ) ?? crypto.randomUUID(),
      },
    });
    audit.check({
      id: "OPS-08",
      section: opsSection,
      name: "Maintenance announcement can be published and persisted",
      expected: "POST 201, DB category=MAINTENANCE, isPublished=true, publishAt set, ANN- audit",
      actual: `${describeResponse(maintenanceAnnouncement)} category=${storedAnnouncement?.category ?? "missing"} published=${String(storedAnnouncement?.isPublished)} publishAtSet=${Boolean(storedAnnouncement?.publishAt)}`,
      pass:
        maintenanceAnnouncement.status === 201 &&
        storedAnnouncement?.category === "MAINTENANCE" &&
        storedAnnouncement.isPublished === true &&
        storedAnnouncement.publishAt !== null,
    });

    // Notification campaign creation and one-time dispatch.
    const activeUsers = await h.prisma.user.findMany({
      where: { status: "ACTIVE" },
      select: { id: true },
    });
    const campaignCreate = await api(
      h.app,
      "POST",
      "/api/v1/admin/content/campaigns",
      {
        token: admins.CONTENT_MANAGER.accessToken,
        body: {
          titleBn: "ফেজ ১২ডি পরীক্ষামূলক বিজ্ঞপ্তি",
          titleEn: "Phase 12D audit campaign",
          bodyBn: "এটি একটি নিরাপদ পরীক্ষামূলক বার্তা।",
          bodyEn: "This is a safe audit verification campaign.",
          targetRole: "ALL",
        },
      }
    );
    const campaignId =
      stringOf(objectOf(objectOf(campaignCreate.body).campaign).id) ?? "";
    const campaignDispatch =
      campaignCreate.status === 201 && campaignId
        ? await api(
            h.app,
            "POST",
            `/api/v1/admin/content/campaigns/${campaignId}/dispatch`,
            { token: admins.CONTENT_MANAGER.accessToken }
          )
        : campaignCreate;
    const campaignNotifications = campaignId
      ? await h.prisma.notification.findMany({
          where: { campaignId },
          select: { userId: true },
        })
      : [];
    const campaignRow = campaignId
      ? await h.prisma.notificationCampaign.findUnique({
          where: { id: campaignId },
        })
      : null;
    const campaignAudits = campaignId
      ? await h.prisma.adminAuditLog.findMany({
          where: {
            targetId: campaignId,
            action: { in: ["CAMPAIGN_CREATED", "CAMPAIGN_DISPATCHED"] },
          },
          select: { action: true },
        })
      : [];
    const campaignAuditActions = new Set(
      campaignAudits.map((row) => row.action)
    );
    const uniqueRecipients = new Set(
      campaignNotifications.map((row) => row.userId)
    ).size;
    audit.check({
      id: "OPS-09",
      section: opsSection,
      name: "Notification campaign creation and dispatch persist in-app notifications",
      expected: `POST 201, dispatch 200, ${activeUsers.length} unique active-user notification(s), sentAt and delivered count saved, audit rows recorded`,
      actual: `create=${describeResponse(campaignCreate)} dispatch=${describeResponse(campaignDispatch)} notifications=${campaignNotifications.length} uniqueRecipients=${uniqueRecipients} delivered=${String(campaignRow?.inAppDeliveredCount)} sentAtSet=${Boolean(campaignRow?.sentAt)} audits=${Array.from(campaignAuditActions).join(",")}`,
      pass:
        campaignCreate.status === 201 &&
        campaignDispatch.status === 200 &&
        campaignNotifications.length === activeUsers.length &&
        uniqueRecipients === activeUsers.length &&
        campaignRow?.inAppDeliveredCount === activeUsers.length &&
        campaignRow.sentAt !== null &&
        campaignRow.createdByAdminId ===
          admins.CONTENT_MANAGER.adminAccount.id &&
        campaignAuditActions.has("CAMPAIGN_CREATED") &&
        campaignAuditActions.has("CAMPAIGN_DISPATCHED"),
      evidence: {
        campaignId,
        activeUserCount: activeUsers.length,
        notificationCount: campaignNotifications.length,
      },
    });

    // Campaign audience targeting must filter recipients.
    const unmatchedCampaignCreate = await api(
      h.app,
      "POST",
      "/api/v1/admin/content/campaigns",
      {
        token: admins.CONTENT_MANAGER.accessToken,
        body: {
          titleBn: "লক্ষ্যভুক্ত নয় এমন পরীক্ষামূলক বিজ্ঞপ্তি",
          titleEn: "Non-matching audience campaign",
          bodyBn: "এই বার্তাটি শুধুই নিরাপদ অডিট পরীক্ষার জন্য।",
          bodyEn: "This message exists only for safe audience-filter verification.",
          targetRole: "NO_SUCH_ROLE",
          targetDistrict: "NO_SUCH_DISTRICT",
          targetPlan: "TEAM",
        },
      }
    );
    const unmatchedCampaignId =
      stringOf(objectOf(objectOf(unmatchedCampaignCreate.body).campaign).id) ??
      "";
    const unmatchedDispatch =
      unmatchedCampaignCreate.status === 201 && unmatchedCampaignId
        ? await api(
            h.app,
            "POST",
            `/api/v1/admin/content/campaigns/${unmatchedCampaignId}/dispatch`,
            { token: admins.CONTENT_MANAGER.accessToken }
          )
        : unmatchedCampaignCreate;
    const unmatchedNotifications = unmatchedCampaignId
      ? await h.prisma.notification.count({
          where: { campaignId: unmatchedCampaignId },
        })
      : -1;
    audit.check({
      id: "OPS-10",
      section: opsSection,
      name: "Campaign dispatch enforces targetRole, targetDistrict and targetPlan filters",
      expected: "Non-matching audience campaign creates 0 notifications",
      actual: `create=${describeResponse(unmatchedCampaignCreate)} dispatch=${describeResponse(unmatchedDispatch)} notifications=${unmatchedNotifications}`,
      pass:
        unmatchedCampaignCreate.status === 201 &&
        unmatchedDispatch.status === 200 &&
        unmatchedNotifications === 0,
      severity: "Medium",
      evidence: {
        campaignId: unmatchedCampaignId,
        targetRole: "NO_SUCH_ROLE",
        targetDistrict: "NO_SUCH_DISTRICT",
        targetPlan: "TEAM",
        notificationsCreated: unmatchedNotifications,
      },
    });

    // Support ticket assignment and replies.
    const ticketCreate = await api(
      h.app,
      "POST",
      "/api/v1/admin/support/tickets",
      {
        token: admins.SUPPORT_AGENT.accessToken,
        body: {
          userId: opsFarmer.userId,
          farmId: opsFarmer.farmId,
          subject: "Phase 12D support workflow verification",
          category: "GENERAL",
          channel: "APP_CHAT",
          priority: "NORMAL",
          initialMessage: "Safe audit support ticket created for workflow verification.",
        },
      }
    );
    const ticketId =
      stringOf(objectOf(objectOf(ticketCreate.body).ticket).id) ?? "";
    const ticketUpdate =
      ticketCreate.status === 201 && ticketId
        ? await api(
            h.app,
            "PATCH",
            `/api/v1/admin/support/tickets/${ticketId}`,
            {
              token: admins.SUPPORT_AGENT.accessToken,
              body: {
                assignedAdminId: admins.SUPPORT_AGENT.adminAccount.id,
                priority: "HIGH",
                status: "IN_PROGRESS",
                reason: "Phase 12D ticket assignment verification",
              },
            }
          )
        : ticketCreate;
    const ticketAfterUpdate = ticketId
      ? await h.prisma.supportTicket.findUnique({ where: { id: ticketId } })
      : null;
    const publicReply =
      ticketId
        ? await api(
            h.app,
            "POST",
            `/api/v1/admin/support/tickets/${ticketId}/messages`,
            {
              token: admins.SUPPORT_AGENT.accessToken,
              body: {
                body: "Public Phase 12D support reply.",
                isInternalNote: false,
              },
            }
          )
        : ticketCreate;
    const internalNote =
      ticketId
        ? await api(
            h.app,
            "POST",
            `/api/v1/admin/support/tickets/${ticketId}/messages`,
            {
              token: admins.SUPPORT_AGENT.accessToken,
              body: {
                body: "Internal Phase 12D support handoff note.",
                isInternalNote: true,
              },
            }
          )
        : ticketCreate;
    const ticketAfterReply = ticketId
      ? await h.prisma.supportTicket.findUnique({ where: { id: ticketId } })
      : null;
    const ticketMessages = ticketId
      ? await h.prisma.supportTicketMessage.findMany({
          where: { ticketId },
        })
      : [];
    const publicMessage = ticketMessages.find(
      (message) =>
        !message.isInternalNote &&
        message.body === "Public Phase 12D support reply."
    );
    const internalMessage = ticketMessages.find(
      (message) =>
        message.isInternalNote &&
        message.body === "Internal Phase 12D support handoff note."
    );
    const ticketAuditCounts = ticketId
      ? await Promise.all(
          [
            "SUPPORT_TICKET_CREATED",
            "SUPPORT_TICKET_UPDATED",
            "SUPPORT_TICKET_REPLIED",
          ].map((action) =>
            h.prisma.adminAuditLog.count({
              where: { action, targetId: ticketId },
            })
          )
        )
      : [0, 0, 0];
    audit.check({
      id: "OPS-11",
      section: opsSection,
      name: "Support ticket assignment, public reply and internal note work and are audited",
      expected: "create 201, update 200 with assignee/HIGH/IN_PROGRESS, public reply 201 sets firstRepliedAt, internal note stored, 3 audit actions present",
      actual: `create=${describeResponse(ticketCreate)} update=${describeResponse(ticketUpdate)} assigneeMatches=${ticketAfterUpdate?.assignedAdminId === admins.SUPPORT_AGENT.adminAccount.id} priority=${String(ticketAfterUpdate?.priority)} status=${String(ticketAfterUpdate?.status)} publicReply=${describeResponse(publicReply)} firstRepliedAtSet=${Boolean(ticketAfterReply?.firstRepliedAt)} internalNote=${describeResponse(internalNote)} publicStored=${Boolean(publicMessage)} internalStored=${Boolean(internalMessage)} audits=${ticketAuditCounts.join(",")}`,
      pass:
        ticketCreate.status === 201 &&
        ticketUpdate.status === 200 &&
        ticketAfterUpdate?.assignedAdminId ===
          admins.SUPPORT_AGENT.adminAccount.id &&
        ticketAfterUpdate.priority === "HIGH" &&
        ticketAfterUpdate.status === "IN_PROGRESS" &&
        publicReply.status === 201 &&
        ticketAfterReply !== null &&
        ticketAfterReply.firstRepliedAt !== null &&
        ticketAfterReply.status === "IN_PROGRESS" &&
        internalNote.status === 201 &&
        publicMessage !== undefined &&
        publicMessage.senderAdminId === admins.SUPPORT_AGENT.adminAccount.id &&
        internalMessage !== undefined &&
        ticketAuditCounts.every((count) => count >= 1),
      evidence: {
        ticketId,
        auditCounts: {
          created: ticketAuditCounts[0],
          updated: ticketAuditCounts[1],
          replied: ticketAuditCounts[2],
        },
      },
    });

    // Feature flag update and before/after audit.
    const flagKey = "phase12d_feature_flag";
    const flagFirst = await api(
      h.app,
      "PUT",
      "/api/v1/admin/configuration/flags",
      {
        token: admins.OPERATIONS_ADMIN.accessToken,
        body: {
          key: flagKey,
          name: "Phase 12D Feature Flag",
          description: "Safe audit feature flag",
          enabled: true,
          rolloutPercent: 25,
          targetEnv: "test",
          reason: "Phase 12D enable feature flag verification",
        },
      }
    );
    const flagAfterFirst = await h.prisma.featureFlag.findUnique({
      where: { key: flagKey },
    });
    const flagSecond = await api(
      h.app,
      "PUT",
      "/api/v1/admin/configuration/flags",
      {
        token: admins.OPERATIONS_ADMIN.accessToken,
        body: {
          key: flagKey,
          name: "Phase 12D Feature Flag",
          description: "Safe audit feature flag",
          enabled: false,
          rolloutPercent: 10,
          targetEnv: "test",
          reason: "Phase 12D rollback feature flag verification",
        },
      }
    );
    const flagAfterSecond = await h.prisma.featureFlag.findUnique({
      where: { key: flagKey },
    });
    const flagList = await api(
      h.app,
      "GET",
      "/api/v1/admin/configuration/flags",
      { token: admins.OPERATIONS_ADMIN.accessToken }
    );
    const listedFlag = arrayOf(objectOf(flagList.body).flags)
      .map(objectOf)
      .find((flag) => flag.key === flagKey);
    const flagAudits = flagAfterSecond
      ? await h.prisma.adminAuditLog.findMany({
          where: {
            action: "FEATURE_FLAG_UPDATED",
            targetId: flagAfterSecond.id,
          },
          orderBy: { createdAt: "asc" },
        })
      : [];
    const invalidFlag = await api(
      h.app,
      "PUT",
      "/api/v1/admin/configuration/flags",
      {
        token: admins.OPERATIONS_ADMIN.accessToken,
        body: {
          key: "phase12d_invalid_flag",
          name: "Invalid Flag",
          enabled: true,
          rolloutPercent: 120,
          reason: "Phase 12D invalid rollout verification",
        },
      }
    );
    const firstFlagAuditAfter = objectOf(flagAudits[0]?.afterJson);
    const secondFlagAuditBefore = objectOf(flagAudits[1]?.beforeJson);
    const secondFlagAuditAfter = objectOf(flagAudits[1]?.afterJson);
    audit.check({
      id: "OPS-12",
      section: opsSection,
      name: "Feature flag toggle persists, validates rollout bounds and writes before/after audit",
      expected: "two PUT 200s, final enabled=false rollout=10, listed, >=2 FEATURE_FLAG_UPDATED rows with before/after, rollout=120 -> 422",
      actual: `first=${describeResponse(flagFirst)} second=${describeResponse(flagSecond)} enabled=${String(flagAfterSecond?.enabled)} rollout=${String(flagAfterSecond?.rolloutPercent)} listed=${Boolean(listedFlag)} auditRows=${flagAudits.length} firstAfterEnabled=${String(firstFlagAuditAfter.enabled)} secondBeforeEnabled=${String(secondFlagAuditBefore.enabled)} secondAfterEnabled=${String(secondFlagAuditAfter.enabled)} invalid=${describeResponse(invalidFlag)}`,
      pass:
        flagFirst.status === 200 &&
        flagSecond.status === 200 &&
        flagAfterFirst?.enabled === true &&
        flagAfterFirst.rolloutPercent === 25 &&
        flagAfterSecond?.enabled === false &&
        flagAfterSecond.rolloutPercent === 10 &&
        flagAfterSecond.updatedByAdminId ===
          admins.OPERATIONS_ADMIN.adminAccount.id &&
        listedFlag !== undefined &&
        flagAudits.length >= 2 &&
        firstFlagAuditAfter.enabled === true &&
        secondFlagAuditBefore.enabled === true &&
        secondFlagAuditAfter.enabled === false &&
        invalidFlag.status === 422,
    });

    // Monitoring overview and window clamps.
    const monitoringDefault = await api(
      h.app,
      "GET",
      "/api/v1/admin/monitoring/overview",
      { token: admins.OPERATIONS_ADMIN.accessToken }
    );
    const monitoringHigh = await api(
      h.app,
      "GET",
      "/api/v1/admin/monitoring/overview?hours=500",
      { token: admins.OPERATIONS_ADMIN.accessToken }
    );
    const monitoringZero = await api(
      h.app,
      "GET",
      "/api/v1/admin/monitoring/overview?hours=0",
      { token: admins.OPERATIONS_ADMIN.accessToken }
    );
    const monitoringBody = objectOf(monitoringDefault.body);
    const providerStates = {
      crashFreeSessions: stringOf(
        objectOf(monitoringBody.crashFreeSessions).status
      ),
      androidAnr: stringOf(objectOf(monitoringBody.androidAnr).status),
      objectStorage: stringOf(
        objectOf(monitoringBody.storageUsage).objectStorageProvider
      ),
      backup: stringOf(objectOf(monitoringBody.backupStatus).status),
    };
    audit.check({
      id: "OPS-13",
      section: opsSection,
      name: "Monitoring overview reports database health, metrics and clamped windows",
      expected: "HTTP 200, default hours=24, hours=500 -> 168, hours=0 -> 24, DB HEALTHY, provider states reported honestly",
      actual: `${describeResponse(monitoringDefault)} window=${String(monitoringBody.windowHours)} highWindow=${String(objectOf(monitoringHigh.body).windowHours)} zeroWindow=${String(objectOf(monitoringZero.body).windowHours)} db=${String(objectOf(monitoringBody.databaseHealth).status)} providers=${JSON.stringify(providerStates)}`,
      pass:
        monitoringDefault.status === 200 &&
        monitoringBody.windowHours === 24 &&
        monitoringHigh.status === 200 &&
        objectOf(monitoringHigh.body).windowHours === 168 &&
        monitoringZero.status === 200 &&
        objectOf(monitoringZero.body).windowHours === 24 &&
        objectOf(monitoringBody.databaseHealth).status === "HEALTHY" &&
        Array.isArray(monitoringBody.failedSynchronization) &&
        Object.values(providerStates).every(
          (state) => typeof state === "string" && state.length > 0
        ),
      evidence: {
        providerStates,
        syncQueue: objectOf(monitoringBody.syncQueue),
      },
    });

    // Audit history filtering, pagination and escalation visibility.
    const contentAuditDenied = await api(
      h.app,
      "GET",
      "/api/v1/admin/audit-logs",
      { token: admins.CONTENT_MANAGER.accessToken }
    );
    const filteredAudits = await api(
      h.app,
      "GET",
      "/api/v1/admin/audit-logs?action=FEATURE_FLAG_UPDATED&page=1&pageSize=2",
      { token: admins.OPERATIONS_ADMIN.accessToken }
    );
    const filteredLogs = arrayOf(objectOf(filteredAudits.body).logs).map(
      objectOf
    );
    const deniedAudits = await api(
      h.app,
      "GET",
      "/api/v1/admin/audit-logs?result=DENIED&pageSize=100",
      { token: admins.OPERATIONS_ADMIN.accessToken }
    );
    const deniedLogs = arrayOf(objectOf(deniedAudits.body).logs).map(objectOf);
    const invalidAuditPageSize = await api(
      h.app,
      "GET",
      "/api/v1/admin/audit-logs?pageSize=101",
      { token: admins.OPERATIONS_ADMIN.accessToken }
    );
    const auditText = JSON.stringify(filteredAudits.body);
    const containsRawSensitive =
      auditText.includes("Phase12dOpsStaffPass123!") ||
      auditText.includes(opsFarmer.phone) ||
      auditText.includes("Bearer ");
    const escalationVisible = deniedLogs.some(
      (log) =>
        log.action === "PERMISSION_ESCALATION_ATTEMPT" &&
        log.targetId === "platform.audit.read" &&
        log.result === "DENIED"
    );
    audit.check({
      id: "OPS-14",
      section: opsSection,
      name: "Audit history filters, paginates, records denied escalation and omits raw secrets",
      expected: "CONTENT denied 403; filtered FEATURE_FLAG_UPDATED pageSize=2; DENIED filter includes platform.audit.read escalation; pageSize=101 -> 422; no raw secrets",
      actual: `contentDenied=${describeResponse(contentAuditDenied)} filtered=${describeResponse(filteredAudits)} logs=${filteredLogs.length} total=${String(objectOf(filteredAudits.body).total)} pageSize=${String(objectOf(filteredAudits.body).pageSize)} escalationVisible=${escalationVisible} invalidPageSize=${describeResponse(invalidAuditPageSize)} rawSensitiveLeak=${containsRawSensitive}`,
      pass:
        contentAuditDenied.status === 403 &&
        filteredAudits.status === 200 &&
        filteredLogs.length === 2 &&
        (typeof objectOf(filteredAudits.body).total === "number" &&
          (objectOf(filteredAudits.body).total as number) >= 2) &&
        objectOf(filteredAudits.body).page === 1 &&
        objectOf(filteredAudits.body).pageSize === 2 &&
        filteredLogs.every((log) => log.action === "FEATURE_FLAG_UPDATED") &&
        deniedAudits.status === 200 &&
        escalationVisible &&
        invalidAuditPageSize.status === 422 &&
        !containsRawSensitive,
    });

    // Staff listing must not leak credential material; role catalog is complete.
    const staffList = await api(h.app, "GET", "/api/v1/admin/staff", {
      token: admins.SUPER_ADMIN.accessToken,
    });
    const staffRoles = await api(h.app, "GET", "/api/v1/admin/staff/roles", {
      token: admins.SUPER_ADMIN.accessToken,
    });
    const staffRows = arrayOf(objectOf(staffList.body).staff).map(objectOf);
    const roleRows = arrayOf(objectOf(staffRoles.body).roles).map(objectOf);
    const expectedRoleCodes = [
      "SUPER_ADMIN",
      "OPERATIONS_ADMIN",
      "FINANCE_ADMIN",
      "SUPPORT_AGENT",
      "CONTENT_MANAGER",
    ];
    const presentRoleCodes = new Set(
      roleRows.map((role) => stringOf(role.code) ?? "")
    );
    const staffJson = JSON.stringify(staffList.body);
    const credentialFieldExposed =
      hasForbiddenField(staffList.body, [
        "passwordHash",
        "secretEncrypted",
        "recoveryCodeHashes",
        "totpSecret",
        "password",
      ]) ||
      staffJson.includes("passwordHash") ||
      staffJson.includes("secretEncrypted");
    const rolesComplete =
      expectedRoleCodes.every((code) => presentRoleCodes.has(code)) &&
      roleRows.every(
        (role) =>
          Array.isArray(role.permissions) &&
          role.permissions.length > 0 &&
          typeof role.requiresMfa === "boolean"
      );
    const mfaRequirements: Record<string, unknown> = {};
    for (const role of roleRows) {
      const code = stringOf(role.code) ?? "unknown";
      mfaRequirements[code] = role.requiresMfa ?? null;
    }
    audit.check({
      id: "OPS-15",
      section: opsSection,
      name: "Staff and role catalogs omit credential secrets and expose all five roles",
      expected: "GET staff 200 with >=5 rows and no passwordHash/secretEncrypted/recovery secrets; GET roles 200 with five complete role definitions",
      actual: `${describeResponse(staffList)} staffRows=${staffRows.length} credentialFieldExposed=${credentialFieldExposed} roles=${describeResponse(staffRoles)} roles=${roleRows.length} rolesComplete=${rolesComplete}`,
      pass:
        staffList.status === 200 &&
        staffRows.length >= 5 &&
        !credentialFieldExposed &&
        staffRoles.status === 200 &&
        rolesComplete,
      evidence: { mfaRequirements },
    });

    // Backup monitoring and truthful not-configured reporting.
    const backupStatus = await api(
      h.app,
      "GET",
      "/api/v1/admin/backup/status",
      { token: admins.OPERATIONS_ADMIN.accessToken }
    );
    const backupStatusBody = objectOf(backupStatus.body);
    const backupProvider = objectOf(backupStatusBody.cloudBackupProvider);
    const providerStatus = stringOf(backupProvider.status) ?? "";
    const providerConfigured = providerStatus === "CONFIGURED";
    const triggerBackup = await api(
      h.app,
      "POST",
      "/api/v1/admin/backup/trigger",
      { token: admins.SUPER_ADMIN.accessToken }
    );
    const triggerBody = objectOf(triggerBackup.body);
    const triggerRecord = objectOf(triggerBody.backupRecord);
    const backupRecordId = stringOf(triggerRecord.id) ?? "";
    const backupRecordRow = backupRecordId
      ? await h.prisma.backupRecord.findUnique({
          where: { id: backupRecordId },
        })
      : null;
    const backupHistory = await api(
      h.app,
      "GET",
      "/api/v1/admin/backup/history",
      { token: admins.FINANCE_ADMIN.accessToken }
    );
    const historyRows = arrayOf(objectOf(backupHistory.body).history).map(
      objectOf
    );
    const historyContainsRecord = historyRows.some(
      (row) => row.id === backupRecordId
    );
    const backupAuditCount = backupRecordId
      ? await h.prisma.adminAuditLog.count({
          where: {
            action: "ADMIN_BACKUP_TRIGGERED",
            targetId: backupRecordId,
          },
        })
      : 0;
    const expectedTriggerHttp = 200;
    const expectedTriggerStatus = providerConfigured
      ? "FAILED"
      : "NOT_CONFIGURED";
    audit.check({
      id: "OPS-16",
      section: opsSection,
      name: "Backup monitoring reports provider state and records trigger attempts honestly",
      expected: `status 200 with requiredEnv=CLOUD_BACKUP_BUCKET; trigger HTTP ${expectedTriggerHttp} status=${expectedTriggerStatus} verified=false record-only; DB record, history and ADMIN_BACKUP_TRIGGERED audit present`,
      actual: `${describeResponse(backupStatus)} provider=${providerStatus} requiredEnv=${String(backupProvider.requiredEnv)} trigger=${describeResponse(triggerBackup)} triggerStatus=${String(triggerBody.status)} recordStatus=${String(backupRecordRow?.status)} sizeBytes=${String(backupRecordRow?.sizeBytes)} historyHasRecord=${historyContainsRecord} auditRows=${backupAuditCount}`,
      pass:
        backupStatus.status === 200 &&
        backupProvider.requiredEnv === "CLOUD_BACKUP_BUCKET" &&
        typeof backupStatusBody.totalRecordedRuns === "number" &&
        triggerBackup.status === expectedTriggerHttp &&
        triggerBody.status === expectedTriggerStatus &&
        triggerBody.verified === false &&
        backupRecordRow !== null &&
        backupRecordRow.status === expectedTriggerStatus &&
        backupRecordRow.backupType === "RECORD_ONLY" &&
        backupRecordRow.initiatedByAdminId ===
          admins.SUPER_ADMIN.adminAccount.id &&
        backupRecordRow.sizeBytes === null &&
        backupHistory.status === 200 &&
        historyContainsRecord &&
        backupAuditCount >= 1,
      evidence: {
        providerStatus,
        requiredEnv: backupProvider.requiredEnv ?? null,
        backupRecordId,
        recordStatus: backupRecordRow?.status ?? null,
        recordSizeBytes:
          backupRecordRow?.sizeBytes !== null &&
          backupRecordRow?.sizeBytes !== undefined
            ? Number(backupRecordRow.sizeBytes)
            : null,
        backupAuditCount,
      },
    });

    const privacySection = "4. Data privacy";
    const knownPhones = [
      opsFarmer.phone,
      secondFarmer.phone,
      deleteFarmer.phone,
      deleteFarmerTwo.phone,
      rejectFarmer.phone,
    ];

    // User list PII masking.
    const userList = await api(
      h.app,
      "GET",
      "/api/v1/admin/users?pageSize=50",
      { token: admins.SUPPORT_AGENT.accessToken }
    );
    const userRows = arrayOf(objectOf(userList.body).users).map(objectOf);
    const userListText = JSON.stringify(userList.body);
    const usersMasked = userRows.every(
      (row) =>
        typeof row.maskedPhone === "string" &&
        row.maskedPhone.includes("***") &&
        !("phone" in row)
    );
    const userPhoneLeak = knownPhones.some((phone) =>
      userListText.includes(phone)
    );
    audit.check({
      id: "PRIV-01",
      section: privacySection,
      name: "Admin user registry exposes masked phones only",
      expected: "HTTP 200; every user has maskedPhone with *** and no raw phone key/value in response",
      actual: `${describeResponse(userList)} users=${userRows.length} allMasked=${usersMasked} rawPhoneLeak=${userPhoneLeak}`,
      pass:
        userList.status === 200 &&
        userRows.length >= 5 &&
        usersMasked &&
        !userPhoneLeak &&
        !hasForbiddenField(userList.body, ["phone", "passwordHash"]),
      evidence: {
        userCount: userRows.length,
        sampleMaskedPhone: stringOf(userRows[0]?.maskedPhone) ?? null,
      },
    });

    // Support ticket PII masking in list and detail responses.
    const ticketList = await api(
      h.app,
      "GET",
      "/api/v1/admin/support/tickets?pageSize=50",
      { token: admins.SUPPORT_AGENT.accessToken }
    );
    const ticketDetail = ticketId
      ? await api(
          h.app,
          "GET",
          `/api/v1/admin/support/tickets/${ticketId}`,
          { token: admins.SUPPORT_AGENT.accessToken }
        )
      : ticketList;
    const detailTicket = objectOf(objectOf(ticketDetail.body).ticket);
    const detailUser = objectOf(detailTicket.user);
    const ticketListText = JSON.stringify(ticketList.body);
    const ticketDetailText = JSON.stringify(ticketDetail.body);
    audit.check({
      id: "PRIV-02",
      section: privacySection,
      name: "Support ticket list and detail mask farmer phone and omit raw PII",
      expected: "HTTP 200; ticket.user.maskedPhone includes ***, no phone key, no raw farmer phone in list/detail JSON",
      actual: `${describeResponse(ticketList)} detail=${describeResponse(ticketDetail)} maskedPhone=${String(detailUser.maskedPhone)} rawInList=${ticketListText.includes(opsFarmer.phone)} rawInDetail=${ticketDetailText.includes(opsFarmer.phone)}`,
      pass:
        ticketList.status === 200 &&
        ticketDetail.status === 200 &&
        typeof detailUser.maskedPhone === "string" &&
        detailUser.maskedPhone.includes("***") &&
        !("phone" in detailUser) &&
        !ticketListText.includes(opsFarmer.phone) &&
        !ticketDetailText.includes(opsFarmer.phone) &&
        !hasForbiddenField(ticketList.body, ["phone"]) &&
        !hasForbiddenField(ticketDetail.body, ["phone"]),
    });

    // Farm registry must not leak billing metadata or owner PII to support.
    const farmList = await api(
      h.app,
      "GET",
      "/api/v1/admin/farms?pageSize=50",
      { token: admins.SUPPORT_AGENT.accessToken }
    );
    const farmRows = arrayOf(objectOf(farmList.body).farms).map(objectOf);
    const farmListText = JSON.stringify(farmList.body);
    const farmsWithSubscription = farmRows.filter((farm) => {
      const subscription = objectOf(farm.subscription);
      return (
        stringOf(subscription.plan) !== null ||
        stringOf(subscription.status) !== null
      );
    });
    const farmRawPhoneLeak = knownPhones.some((phone) =>
      farmListText.includes(phone)
    );
    audit.check({
      id: "PRIV-03",
      section: privacySection,
      name: "Support farm registry omits financial subscription metadata and owner PII",
      expected: "HTTP 200; no raw phone/address/coordinates/price keys and no subscription plan/status for SUPPORT_AGENT",
      actual: `${describeResponse(farmList)} farms=${farmRows.length} subscriptionMetadataExposed=${farmsWithSubscription.length} sample=${JSON.stringify(farmsWithSubscription[0]?.subscription ?? null)} rawPhoneLeak=${farmRawPhoneLeak}`,
      pass:
        farmList.status === 200 &&
        !farmRawPhoneLeak &&
        !hasForbiddenField(farmList.body, [
          "phone",
          "ownerPhone",
          "addressBn",
          "coordinates",
          "monthlyPriceBdt",
        ]) &&
        farmsWithSubscription.length === 0,
      severity: "Medium",
      evidence: {
        farmCount: farmRows.length,
        subscriptionMetadataExposed: farmsWithSubscription.length,
        sampleSubscription:
          objectOf(farmsWithSubscription[0]?.subscription) ?? null,
      },
    });

    // Independently approved support inspection: redaction, reason gate, revocation and logging.
    await h.prisma.adminSession.update({
      where: { id: admins.OPERATIONS_ADMIN.sessionId },
      data: { stepUpVerifiedAt: new Date() },
    });
    const opsGrant = await api(
      h.app,
      "POST",
      `/api/v1/admin/farms/${opsFarmer.farmId}/support-access-grants`,
      {
        token: admins.OPERATIONS_ADMIN.accessToken,
        body: {
          targetAdminId: admins.SUPPORT_AGENT.adminAccount.id,
          ticketId,
          durationMinutes: 15,
          reason: "Phase 12D independent privacy inspection approval",
        },
      }
    );
    const opsGrantId =
      stringOf(objectOf(objectOf(opsGrant.body).grant).id) ?? "";
    await h.prisma.adminSession.update({
      where: { id: admins.SUPER_ADMIN.sessionId },
      data: { stepUpVerifiedAt: new Date() },
    });
    const opsGrantApproval = opsGrantId
      ? await api(
          h.app,
          "POST",
          `/api/v1/admin/farms/${opsFarmer.farmId}/support-access-grants/${opsGrantId}/approve`,
          {
            token: admins.SUPER_ADMIN.accessToken,
            body: {
              reason: "Phase 12D independent approval of support inspection",
            },
          }
        )
      : opsGrant;
    await h.prisma.adminSession.update({
      where: { id: admins.SUPPORT_AGENT.sessionId },
      data: { stepUpVerifiedAt: new Date() },
    });
    const approvedInspect =
      opsGrant.status === 201 && opsGrantApproval.status === 200
        ? await api(
            h.app,
            "GET",
            `/api/v1/admin/farms/${opsFarmer.farmId}/support-inspect`,
            {
              token: admins.SUPPORT_AGENT.accessToken,
              headers: {
                "x-support-reason":
                  "Phase 12D approved support privacy inspection",
              },
            }
          )
        : opsGrant;
    const inspectText = JSON.stringify(approvedInspect.body);
    const inspectFarm = objectOf(objectOf(approvedInspect.body).farm);
    const missingReasonInspect = await api(
      h.app,
      "GET",
      `/api/v1/admin/farms/${secondFarmer.farmId}/support-inspect`,
      { token: admins.SUPPORT_AGENT.accessToken }
    );
    const opsGrantRevoke = opsGrantId
      ? await api(
          h.app,
          "POST",
          `/api/v1/admin/farms/${opsFarmer.farmId}/support-access-grants/${opsGrantId}/revoke`,
          {
            token: admins.SUPER_ADMIN.accessToken,
            body: {
              reason: "Phase 12D independent revocation of support inspection",
            },
          }
        )
      : opsGrant;
    const revokedGrantInspect = await api(
      h.app,
      "GET",
      `/api/v1/admin/farms/${opsFarmer.farmId}/support-inspect`,
      {
        token: admins.SUPPORT_AGENT.accessToken,
        headers: {
          "x-support-reason": "Phase 12D revoked grant inspection check",
        },
      }
    );
    const farmAuditRows = await h.prisma.adminAuditLog.findMany({
      where: {
        targetType: "farm",
        targetId: { in: [opsFarmer.farmId, secondFarmer.farmId] },
        action: {
          in: [
            "SUPPORT_ACCESS_REQUESTED",
            "SUPPORT_ACCESS_APPROVED",
            "SUPPORT_ACCESS_REVOKED",
            "FARM_SUPPORT_INSPECT",
            "FARM_SUPPORT_INSPECT_DENIED",
          ],
        },
      },
    });
    const farmAuditActions = {
      requested: farmAuditRows.filter(
        (row) => row.action === "SUPPORT_ACCESS_REQUESTED"
      ).length,
      approved: farmAuditRows.filter(
        (row) => row.action === "SUPPORT_ACCESS_APPROVED"
      ).length,
      revoked: farmAuditRows.filter(
        (row) => row.action === "SUPPORT_ACCESS_REVOKED"
      ).length,
      inspected: farmAuditRows.filter(
        (row) => row.action === "FARM_SUPPORT_INSPECT"
      ).length,
      denied: farmAuditRows.filter(
        (row) => row.action === "FARM_SUPPORT_INSPECT_DENIED"
      ).length,
    };
    const auditTraceComplete = farmAuditRows.every(
      (row) =>
        row.reason.length > 0 &&
        row.requestId.length > 0 &&
        row.ipHash.length === 32 &&
        !row.ipHash.includes("127.0.0.1")
    );
    const forbiddenInspectFields = [
      "phone",
      "ownerPhone",
      "addressBn",
      "coordinates",
      "monthlyPriceBdt",
      "sales",
      "expenses",
      "payments",
      "subscription",
      "ownerUserId",
      "ownerName",
    ];
    audit.check({
      id: "PRIV-04",
      section: privacySection,
      name: "Support inspection enforces independent request/approval, reason header, redaction, revocation and audit logging",
      expected: "request 201; independent approval 200; approved inspect 200 FINANCE_AND_OWNER_PII_REDACTED with no financial/owner fields; missing reason 403 SUPPORT_REASON_REQUIRED; revoke 200; revoked grant 403 SUPPORT_GRANT_REQUIRED; request/approve/revoke/inspect/deny audit rows with requestId and ipHash",
      actual: `request=${describeResponse(opsGrant)} approve=${describeResponse(opsGrantApproval)} inspect=${describeResponse(approvedInspect)} policy=${String(objectOf(approvedInspect.body).redactionPolicy)} farmIdMatches=${inspectFarm.id === opsFarmer.farmId} noForbiddenFields=${!hasForbiddenField(approvedInspect.body, forbiddenInspectFields)} rawPhoneLeak=${inspectText.includes(opsFarmer.phone)} missingReason=${describeResponse(missingReasonInspect)} revoke=${describeResponse(opsGrantRevoke)} revokedInspect=${describeResponse(revokedGrantInspect)} audits=${JSON.stringify(farmAuditActions)} traceComplete=${auditTraceComplete}`,
      pass:
        opsGrant.status === 201 &&
        opsGrantApproval.status === 200 &&
        approvedInspect.status === 200 &&
        objectOf(approvedInspect.body).redactionPolicy ===
          "FINANCE_AND_OWNER_PII_REDACTED" &&
        inspectFarm.id === opsFarmer.farmId &&
        Array.isArray(inspectFarm.ponds) &&
        !hasForbiddenField(approvedInspect.body, forbiddenInspectFields) &&
        !inspectText.includes(opsFarmer.phone) &&
        missingReasonInspect.status === 403 &&
        codeOfBody(missingReasonInspect) === "SUPPORT_REASON_REQUIRED" &&
        opsGrantRevoke.status === 200 &&
        revokedGrantInspect.status === 403 &&
        codeOfBody(revokedGrantInspect) === "SUPPORT_GRANT_REQUIRED" &&
        farmAuditActions.requested >= 1 &&
        farmAuditActions.approved >= 1 &&
        farmAuditActions.revoked >= 1 &&
        farmAuditActions.inspected >= 1 &&
        farmAuditActions.denied >= 1 &&
        auditTraceComplete,
      evidence: {
        redactionPolicy:
          objectOf(approvedInspect.body).redactionPolicy ?? null,
        grantId: opsGrantId,
        farmAuditActions,
        auditTraceComplete,
      },
    });

    // Account deletion request: pending state, session revocation and masked admin visibility.
    const deleteAccountRequest = await api(
      h.app,
      "DELETE",
      "/api/v1/account",
      {
        token: deleteFarmer.accessToken,
        body: { reason: "Phase 12D deletion workflow verification" },
      }
    );
    const deletionRequestId =
      stringOf(objectOf(deleteAccountRequest.body).deletionRequestId) ?? "";
    const deletionRequestRow = deletionRequestId
      ? await h.prisma.accountDeletionRequest.findUnique({
          where: { id: deletionRequestId },
        })
      : null;
    const deleteUserAfterRequest = await h.prisma.user.findUniqueOrThrow({
      where: { id: deleteFarmer.userId },
    });
    const deleteActiveSessions = await h.prisma.userSession.count({
      where: { userId: deleteFarmer.userId, revokedAt: null },
    });
    const deleteTokenAfterRequest = await api(
      h.app,
      "GET",
      "/api/v1/farms",
      { token: deleteFarmer.accessToken }
    );
    const pendingRequestsList = await api(
      h.app,
      "GET",
      "/api/v1/admin/users/deletion-requests",
      { token: admins.OPERATIONS_ADMIN.accessToken }
    );
    const pendingRows = arrayOf(
      objectOf(pendingRequestsList.body).deletionRequests
    ).map(objectOf);
    const pendingRequestRow = pendingRows.find(
      (row) => row.id === deletionRequestId
    );
    const pendingListText = JSON.stringify(pendingRequestsList.body);
    const pendingUser = objectOf(pendingRequestRow?.user);
    const scheduledDays =
      deletionRequestRow?.scheduledEraseAt !== null &&
      deletionRequestRow?.scheduledEraseAt !== undefined
        ? (deletionRequestRow.scheduledEraseAt.getTime() - Date.now()) /
          (24 * 60 * 60 * 1000)
        : -1;
    audit.check({
      id: "PRIV-05",
      section: privacySection,
      name: "Account deletion request moves user to DELETION_PENDING, revokes sessions and masks phone in admin queue",
      expected: "DELETE /account 202; request PENDING with ~14-day schedule; user DELETION_PENDING; active sessions 0; old token 403 ACCOUNT_INACTIVE; admin queue shows masked phone without raw phone",
      actual: `${describeResponse(deleteAccountRequest)} requestStatus=${String(deletionRequestRow?.status)} scheduledDays=${scheduledDays.toFixed(2)} userStatus=${deleteUserAfterRequest.status} activeSessions=${deleteActiveSessions} oldToken=${describeResponse(deleteTokenAfterRequest)} queue=${describeResponse(pendingRequestsList)} listed=${Boolean(pendingRequestRow)} maskedPhone=${String(pendingUser.maskedPhone)} rawPhoneLeak=${pendingListText.includes(deleteFarmer.phone)}`,
      pass:
        deleteAccountRequest.status === 202 &&
        deletionRequestRow?.status === "PENDING" &&
        scheduledDays >= 13.5 &&
        scheduledDays <= 14.5 &&
        deleteUserAfterRequest.status === "DELETION_PENDING" &&
        deleteActiveSessions === 0 &&
        deleteTokenAfterRequest.status === 403 &&
        codeOfBody(deleteTokenAfterRequest) === "ACCOUNT_INACTIVE" &&
        pendingRequestsList.status === 200 &&
        pendingRequestRow !== undefined &&
        typeof pendingUser.maskedPhone === "string" &&
        pendingUser.maskedPhone.includes("***") &&
        !pendingListText.includes(deleteFarmer.phone) &&
        !hasForbiddenField(pendingRequestsList.body, ["phone"]),
      evidence: {
        deletionRequestId,
        scheduledDays: Number(scheduledDays.toFixed(2)),
      },
    });

    // Execute the deletion and verify PII erasure and audit trail.
    const executeDecision = deletionRequestId
      ? await api(
          h.app,
          "POST",
          `/api/v1/admin/users/deletion-requests/${deletionRequestId}/decision`,
          {
            token: admins.OPERATIONS_ADMIN.accessToken,
            body: {
              decision: "EXECUTED",
              reviewNote: "Phase 12D verified account deletion execution",
            },
          }
        )
      : deleteAccountRequest;
    const requestAfterExecute = deletionRequestId
      ? await h.prisma.accountDeletionRequest.findUnique({
          where: { id: deletionRequestId },
        })
      : null;
    const userAfterExecute = await h.prisma.user.findUniqueOrThrow({
      where: { id: deleteFarmer.userId },
    });
    const deletionDecisionAudit = deletionRequestId
      ? await h.prisma.adminAuditLog.count({
          where: {
            action: "USER_DELETION_REQUEST_DECISION",
            targetId: deletionRequestId,
          },
        })
      : 0;
    const usersAfterExecute = await api(
      h.app,
      "GET",
      "/api/v1/admin/users?pageSize=50",
      { token: admins.OPERATIONS_ADMIN.accessToken }
    );
    const listedDeletedUser = arrayOf(objectOf(usersAfterExecute.body).users)
      .map(objectOf)
      .find((row) => row.id === deleteFarmer.userId);
    const usersAfterExecuteText = JSON.stringify(usersAfterExecute.body);
    audit.check({
      id: "PRIV-06",
      section: privacySection,
      name: "Executing account deletion anonymizes user PII and records review audit",
      expected: "decision 200; request EXECUTED with executedAt/reviewer; user DELETED with deleted:<id> phone and Deleted User names; audit row present; raw phone absent from admin list",
      actual: `${describeResponse(executeDecision)} requestStatus=${String(requestAfterExecute?.status)} executedAtSet=${Boolean(requestAfterExecute?.executedAt)} reviewerMatches=${requestAfterExecute?.reviewedByAdminId === admins.OPERATIONS_ADMIN.adminAccount.id} userStatus=${userAfterExecute.status} phoneErased=${userAfterExecute.phone === `deleted:${deleteFarmer.userId}`} nameEn=${userAfterExecute.displayNameEn} nameBn=${userAfterExecute.displayNameBn} auditRows=${deletionDecisionAudit} listedMasked=${String(listedDeletedUser?.maskedPhone)} rawPhoneLeak=${usersAfterExecuteText.includes(deleteFarmer.phone)}`,
      pass:
        executeDecision.status === 200 &&
        requestAfterExecute?.status === "EXECUTED" &&
        requestAfterExecute.executedAt !== null &&
        requestAfterExecute.reviewedByAdminId ===
          admins.OPERATIONS_ADMIN.adminAccount.id &&
        userAfterExecute.status === "DELETED" &&
        userAfterExecute.phone === `deleted:${deleteFarmer.userId}` &&
        userAfterExecute.displayNameEn === "Deleted User" &&
        userAfterExecute.displayNameBn === "মুছে ফেলা ব্যবহারকারী" &&
        deletionDecisionAudit >= 1 &&
        usersAfterExecute.status === 200 &&
        listedDeletedUser !== undefined &&
        typeof listedDeletedUser.maskedPhone === "string" &&
        listedDeletedUser.maskedPhone.includes("***") &&
        !usersAfterExecuteText.includes(deleteFarmer.phone) &&
        listedDeletedUser.displayNameEn === "Deleted User" &&
        listedDeletedUser.displayNameBn === "মুছে ফেলা ব্যবহারকারী",
      evidence: {
        deletionRequestId,
        deletionDecisionAudit,
      },
    });

    // Residual relational data after deletion.
    const residualFarm = await h.prisma.farm.findUnique({
      where: { id: deleteFarmer.farmId },
    });
    const residualSubscriptionCount = await h.prisma.subscription.count({
      where: { farmId: deleteFarmer.farmId },
    });
    const residualMemberCount = await h.prisma.farmMember.count({
      where: { farmId: deleteFarmer.farmId },
    });
    const residualMembers = await h.prisma.farmMember.findMany({
      where: { farmId: deleteFarmer.farmId },
      select: {
        phone: true,
        nameBn: true,
        status: true,
        inviteStatus: true,
      },
    });
    const residualMemberPiiErased =
      residualMembers.length > 0 &&
      residualMembers.every(
        (member) =>
          member.phone === `deleted:${deleteFarmer.userId}` &&
          member.nameBn === "মুছে ফেলা সদস্য" &&
          member.status === "ARCHIVED" &&
          member.inviteStatus === "REVOKED"
      );
    const deletionRetentionPolicyDocumented =
      hasDocumentedDeletionRetentionPolicy();
    const residualTicketCount = await h.prisma.supportTicket.count({
      where: { farmId: deleteFarmer.farmId },
    });
    const ownerLinkRetained =
      residualFarm?.ownerUserId === deleteFarmer.userId;
    const retainedOwnerAnonymized =
      residualFarm !== null &&
      userAfterExecute.status === "DELETED" &&
      ownerLinkRetained &&
      residualMemberPiiErased &&
      deletionRetentionPolicyDocumented;
    audit.check({
      id: "PRIV-07",
      section: privacySection,
      name: "Account deletion detaches or erases residual farm and billing records",
      expected: "Owned farm, subscription and farm membership removed/detached/anonymized (or explicit retention policy documented)",
      actual: `farmRemains=${residualFarm !== null} farmStatus=${String(residualFarm?.status)} ownerLinkRetained=${ownerLinkRetained} ownerAnonymized=${userAfterExecute.status === "DELETED"} memberPiiErased=${residualMemberPiiErased} subscriptions=${residualSubscriptionCount} members=${residualMemberCount} tickets=${residualTicketCount} retentionPolicyDocumented=${deletionRetentionPolicyDocumented}`,
      pass:
        (residualFarm === null &&
          residualSubscriptionCount === 0 &&
          residualMemberCount === 0) ||
        retainedOwnerAnonymized,
      severity: "Medium",
      evidence: {
        farmId: deleteFarmer.farmId,
        farmRemains: residualFarm !== null,
        farmStatus: residualFarm?.status ?? null,
        ownerLinkRetained,
        residualMemberPiiErased,
        deletionRetentionPolicyDocumented,
        residualSubscriptionCount,
        residualMemberCount,
        residualTicketCount,
      },
    });

    // Deleted accounts must not be reactivatable through generic status updates.
    const reactivateDeleted = await api(
      h.app,
      "PATCH",
      `/api/v1/admin/users/${deleteFarmer.userId}/status`,
      {
        token: admins.OPERATIONS_ADMIN.accessToken,
        body: {
          status: "ACTIVE",
          reason: "Phase 12D deleted user reactivation check",
        },
      }
    );
    const userAfterReactivationAttempt =
      await h.prisma.user.findUniqueOrThrow({
        where: { id: deleteFarmer.userId },
      });
    audit.check({
      id: "PRIV-08",
      section: privacySection,
      name: "Deleted account cannot be reactivated through user status PATCH",
      expected: "HTTP 409/403 state-transition rejection; user status remains DELETED",
      actual: `${describeResponse(reactivateDeleted)} userStatus=${userAfterReactivationAttempt.status}`,
      pass:
        (reactivateDeleted.status === 409 ||
          reactivateDeleted.status === 403 ||
          reactivateDeleted.status === 400) &&
        userAfterReactivationAttempt.status === "DELETED",
      severity: "High",
      evidence: {
        userId: deleteFarmer.userId,
        statusAfterAttempt: userAfterReactivationAttempt.status,
      },
    });

    // Terminal deletion decisions must not be repeatable.
    const repeatedDeletionRequest = await api(
      h.app,
      "DELETE",
      "/api/v1/account",
      {
        token: deleteFarmerTwo.accessToken,
        body: { reason: "Phase 12D repeated deletion decision check" },
      }
    );
    const repeatedRequestId =
      stringOf(objectOf(repeatedDeletionRequest.body).deletionRequestId) ?? "";
    const firstExecute = repeatedRequestId
      ? await api(
          h.app,
          "POST",
          `/api/v1/admin/users/deletion-requests/${repeatedRequestId}/decision`,
          {
            token: admins.OPERATIONS_ADMIN.accessToken,
            body: {
              decision: "EXECUTED",
              reviewNote: "Phase 12D first deletion execution",
            },
          }
        )
      : repeatedDeletionRequest;
    const repeatExecute = repeatedRequestId
      ? await api(
          h.app,
          "POST",
          `/api/v1/admin/users/deletion-requests/${repeatedRequestId}/decision`,
          {
            token: admins.OPERATIONS_ADMIN.accessToken,
            body: {
              decision: "EXECUTED",
              reviewNote: "Phase 12D duplicate deletion execution attempt",
            },
          }
        )
      : repeatedDeletionRequest;
    const repeatedUserRow = await h.prisma.user.findUniqueOrThrow({
      where: { id: deleteFarmerTwo.userId },
    });
    const repeatedDecisionAuditRows = repeatedRequestId
      ? await h.prisma.adminAuditLog.count({
          where: {
            action: "USER_DELETION_REQUEST_DECISION",
            targetId: repeatedRequestId,
          },
        })
      : 0;
    audit.check({
      id: "PRIV-09",
      section: privacySection,
      name: "Terminal EXECUTED deletion decision rejects repeated execution",
      expected: "First EXECUTED 200; second EXECUTED returns 409/400/403 and does not write another decision audit",
      actual: `request=${describeResponse(repeatedDeletionRequest)} first=${describeResponse(firstExecute)} repeat=${describeResponse(repeatExecute)} userStatus=${repeatedUserRow.status} decisionAuditRows=${repeatedDecisionAuditRows}`,
      pass:
        repeatedDeletionRequest.status === 202 &&
        firstExecute.status === 200 &&
        (repeatExecute.status === 409 ||
          repeatExecute.status === 400 ||
          repeatExecute.status === 403) &&
        repeatedUserRow.status === "DELETED" &&
        repeatedDecisionAuditRows === 1,
      severity: "Medium",
      evidence: {
        requestId: repeatedRequestId,
        repeatDecisionStatus: repeatExecute.status,
        decisionAuditRows: repeatedDecisionAuditRows,
      },
    });

    // Rejected deletion restores the account and allows subsequent login.
    const rejectedDeletionRequest = await api(
      h.app,
      "DELETE",
      "/api/v1/account",
      {
        token: rejectFarmer.accessToken,
        body: { reason: "Phase 12D rejected deletion workflow check" },
      }
    );
    const rejectedRequestId =
      stringOf(objectOf(rejectedDeletionRequest.body).deletionRequestId) ?? "";
    const rejectDecision = rejectedRequestId
      ? await api(
          h.app,
          "POST",
          `/api/v1/admin/users/deletion-requests/${rejectedRequestId}/decision`,
          {
            token: admins.OPERATIONS_ADMIN.accessToken,
            body: {
              decision: "REJECTED",
              reviewNote: "Phase 12D rejection restores active account",
            },
          }
        )
      : rejectedDeletionRequest;
    const rejectedRequestRow = rejectedRequestId
      ? await h.prisma.accountDeletionRequest.findUnique({
          where: { id: rejectedRequestId },
        })
      : null;
    const rejectedUserRow = await h.prisma.user.findUniqueOrThrow({
      where: { id: rejectFarmer.userId },
    });
    const reloginAfterReject = await h.loginMobileUser({
      phone: rejectFarmer.phone,
      displayNameBn: "Rejected Deletion Farmer BN",
      displayNameEn: "Rejected Deletion Farmer",
      deviceId: "phase12d-reject-relogin",
    });
    audit.check({
      id: "PRIV-10",
      section: privacySection,
      name: "Rejected deletion request restores ACTIVE status and mobile login",
      expected: "DELETE 202, REJECTED decision 200, request REJECTED with reviewer, user ACTIVE with original phone, mobile OTP login succeeds",
      actual: `request=${describeResponse(rejectedDeletionRequest)} decision=${describeResponse(rejectDecision)} requestStatus=${String(rejectedRequestRow?.status)} reviewerMatches=${rejectedRequestRow?.reviewedByAdminId === admins.OPERATIONS_ADMIN.adminAccount.id} userStatus=${rejectedUserRow.status} phonePreserved=${rejectedUserRow.phone === rejectFarmer.phone} reloginUserIdMatches=${reloginAfterReject.user.id === rejectFarmer.userId}`,
      pass:
        rejectedDeletionRequest.status === 202 &&
        rejectDecision.status === 200 &&
        rejectedRequestRow?.status === "REJECTED" &&
        rejectedRequestRow.reviewedByAdminId ===
          admins.OPERATIONS_ADMIN.adminAccount.id &&
        rejectedUserRow.status === "ACTIVE" &&
        rejectedUserRow.phone === rejectFarmer.phone &&
        reloginAfterReject.user.id === rejectFarmer.userId,
      evidence: {
        requestId: rejectedRequestId,
        userStatusAfterReject: rejectedUserRow.status,
      },
    });
  } finally {
    await h.cleanup();
  }
}
