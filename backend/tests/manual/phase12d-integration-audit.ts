import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  AuditRecorder,
  api,
  arrayOf,
  describeResponse,
  objectOf,
  stringOf,
} from "./phase12d-audit-helpers.js";
import {
  createFarmerWithFarm,
  createFiveAdmins,
} from "./phase12d-audit-fixtures.js";
import { evaluateBackupEvidence } from "../../src/common/domain/backup-evidence.js";

function numericRecord(value: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  for (const [key, item] of Object.entries(objectOf(value))) {
    if (typeof item === "number") {
      result[key] = item;
    }
  }
  return result;
}

function numericRecordsEqual(
  left: Record<string, number>,
  right: Record<string, number>
): boolean {
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }
  return leftKeys.every(
    (key, index) => key === rightKeys[index] && left[key] === right[key]
  );
}

function summarizeSubscriptions(
  rows: Array<{ plan: string; status: string; monthlyPriceBdt: unknown }>
) {
  const byPlan: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  let activeMrrBdt = 0;
  for (const row of rows) {
    byPlan[row.plan] = (byPlan[row.plan] ?? 0) + 1;
    byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
    if (row.status === "ACTIVE") {
      activeMrrBdt += Number(row.monthlyPriceBdt);
    }
  }
  return {
    total: rows.length,
    activeMrrBdt: Number(activeMrrBdt.toFixed(2)),
    byPlan,
    byStatus,
  };
}

async function main(): Promise<void> {
  process.env.NODE_ENV = "test";
  const { createBackendTestHarness } = await import(
    "../helpers/test-harness.js"
  );
  const audit = new AuditRecorder();
  const h = await createBackendTestHarness();

  try {
    const admins = await createFiveAdmins(h, "Phase12dIntegration");
    const farmerA = await createFarmerWithFarm(h, {
      phone: "+8801712000141",
      displayNameEn: "Integration Farmer A",
      farmNameEn: "Integration Farm A",
      districtBn: "ঢাকা",
      upazilaBn: "সাভার",
      withPond: true,
    });
    const farmerB = await createFarmerWithFarm(h, {
      phone: "+8801712000142",
      displayNameEn: "Integration Farmer B",
      farmNameEn: "Integration Farm B",
      districtBn: "চট্টগ্রাম",
      upazilaBn: "পটিয়া",
      withPond: true,
    });
    const section = "6. Integration";

    // INT-01: Dashboard overview metrics must equal PostgreSQL records.
    const overview = await api(
      h.app,
      "GET",
      "/api/v1/admin/dashboard/overview?days=30&tz=Asia/Dhaka",
      { token: admins.SUPER_ADMIN.accessToken }
    );
    const overviewBody = objectOf(overview.body);
    const overviewMetrics = objectOf(overviewBody.metrics);
    const overviewWindow = objectOf(overviewBody.window);
    const windowFrom = new Date(stringOf(overviewWindow.from) ?? "");
    const windowTo = new Date(stringOf(overviewWindow.to) ?? "");
    const dayThreshold = new Date(windowTo.getTime() - 24 * 60 * 60 * 1000);
    const monthThreshold = new Date(
      windowTo.getTime() - 30 * 24 * 60 * 60 * 1000
    );
    const expectedOverview = {
      registeredUsers: await h.prisma.user.count({
        where: { status: { not: "DELETED" } },
      }),
      activeFarms: await h.prisma.farm.count({ where: { status: "ACTIVE" } }),
      registeredPonds: await h.prisma.pond.count({
        where: { status: "ACTIVE" },
      }),
      activeCultureCycles: await h.prisma.cultureCycle.count({
        where: { status: "ACTIVE" },
      }),
      activeSubscriptions: await h.prisma.subscription.count({
        where: { status: "ACTIVE" },
      }),
      trialSubscriptions: await h.prisma.subscription.count({
        where: { status: "TRIALING" },
      }),
      dailyActiveUsers: await h.prisma.user.count({
        where: { status: "ACTIVE", lastActiveAt: { gte: dayThreshold } },
      }),
      monthlyActiveUsers: await h.prisma.user.count({
        where: { status: "ACTIVE", lastActiveAt: { gte: monthThreshold } },
      }),
      newRegistrations: await h.prisma.user.count({
        where: { createdAt: { gte: windowFrom, lte: windowTo } },
      }),
      failedSyncCount: await h.prisma.syncOperation.count({
        where: { status: { in: ["FAILED", "CONFLICT"] } },
      }),
    };
    const overviewMismatchKeys = Object.entries(expectedOverview)
      .filter(([key, expectedValue]) => overviewMetrics[key] !== expectedValue)
      .map(([key]) => key);
    audit.check({
      id: "INT-01",
      section,
      name: "Dashboard overview metrics match PostgreSQL aggregate counts",
      expected: `HTTP 200; registeredUsers=${expectedOverview.registeredUsers}, activeFarms=${expectedOverview.activeFarms}, registeredPonds=${expectedOverview.registeredPonds}, trialSubscriptions=${expectedOverview.trialSubscriptions}, DAU=${expectedOverview.dailyActiveUsers}; all 10 KPI counts exact`,
      actual: `${describeResponse(overview)} windowDays=${String(overviewWindow.days)} tz=${String(overviewWindow.timezone)} mismatched=${overviewMismatchKeys.join(",") || "none"} metrics=${JSON.stringify(overviewMetrics)}`,
      pass:
        overview.status === 200 &&
        overviewWindow.days === 30 &&
        overviewWindow.timezone === "Asia/Dhaka" &&
        overviewMismatchKeys.length === 0 &&
        typeof overviewMetrics.apiSampleCount === "number" &&
        (overviewMetrics.apiErrorRatePct === null ||
          typeof overviewMetrics.apiErrorRatePct === "number"),
      evidence: { expectedOverview, actualMetrics: overviewMetrics },
    });

    // INT-02: Subscription analytics initial state matches DB.
    const initialAnalytics = await api(
      h.app,
      "GET",
      "/api/v1/admin/dashboard/subscription-analytics",
      { token: admins.FINANCE_ADMIN.accessToken }
    );
    const initialDbSubscriptions = await h.prisma.subscription.findMany({
      select: { plan: true, status: true, monthlyPriceBdt: true },
    });
    const initialExpected = summarizeSubscriptions(initialDbSubscriptions);
    const initialBody = objectOf(initialAnalytics.body);
    audit.check({
      id: "INT-02",
      section,
      name: "Subscription analytics initial totals, plan/status mix and MRR match PostgreSQL",
      expected: `HTTP 200; total=${initialExpected.total}, activeMrrBdt=${initialExpected.activeMrrBdt}, byPlan=${JSON.stringify(initialExpected.byPlan)}, byStatus=${JSON.stringify(initialExpected.byStatus)}`,
      actual: `${describeResponse(initialAnalytics)} total=${String(initialBody.totalSubscriptions)} activeMrrBdt=${String(initialBody.activeMrrBdt)} byPlan=${JSON.stringify(initialBody.byPlan)} byStatus=${JSON.stringify(initialBody.byStatus)}`,
      pass:
        initialAnalytics.status === 200 &&
        initialBody.totalSubscriptions === initialExpected.total &&
        initialBody.activeMrrBdt === initialExpected.activeMrrBdt &&
        initialBody.currency === "BDT" &&
        numericRecordsEqual(
          numericRecord(initialBody.byPlan),
          initialExpected.byPlan
        ) &&
        numericRecordsEqual(
          numericRecord(initialBody.byStatus),
          initialExpected.byStatus
        ),
      evidence: { expected: initialExpected },
    });

    // INT-03: Finance mutation propagates through Admin API to dashboard analytics.
    const subscriptionEndAt = new Date(
      Date.now() + 30 * 24 * 60 * 60 * 1000
    ).toISOString();
    const subscriptionUpdate = await api(
      h.app,
      "PATCH",
      `/api/v1/admin/subscriptions/${farmerA.farmId}`,
      {
        token: admins.FINANCE_ADMIN.accessToken,
        body: {
          plan: "PRO",
          status: "ACTIVE",
          monthlyPriceBdt: 299,
          endAt: subscriptionEndAt,
          reason: "Phase 12D integration subscription change",
        },
      }
    );
    const updatedAnalytics = await api(
      h.app,
      "GET",
      "/api/v1/admin/dashboard/subscription-analytics",
      { token: admins.FINANCE_ADMIN.accessToken }
    );
    const updatedDbSubscriptions = await h.prisma.subscription.findMany({
      select: { plan: true, status: true, monthlyPriceBdt: true },
    });
    const updatedExpected = summarizeSubscriptions(updatedDbSubscriptions);
    const updatedBody = objectOf(updatedAnalytics.body);
    audit.check({
      id: "INT-03",
      section,
      name: "Finance subscription update is reflected exactly in dashboard MRR and status analytics",
      expected: `PATCH 200; analytics total=2, activeMrrBdt=299, PRO=1/FREE=1, ACTIVE=1/TRIALING=1 matching PostgreSQL`,
      actual: `update=${describeResponse(subscriptionUpdate)} analytics=${describeResponse(updatedAnalytics)} total=${String(updatedBody.totalSubscriptions)} activeMrrBdt=${String(updatedBody.activeMrrBdt)} byPlan=${JSON.stringify(updatedBody.byPlan)} byStatus=${JSON.stringify(updatedBody.byStatus)}`,
      pass:
        subscriptionUpdate.status === 200 &&
        updatedAnalytics.status === 200 &&
        updatedExpected.total === 2 &&
        updatedExpected.activeMrrBdt === 299 &&
        updatedBody.totalSubscriptions === updatedExpected.total &&
        updatedBody.activeMrrBdt === updatedExpected.activeMrrBdt &&
        numericRecordsEqual(
          numericRecord(updatedBody.byPlan),
          updatedExpected.byPlan
        ) &&
        numericRecordsEqual(
          numericRecord(updatedBody.byStatus),
          updatedExpected.byStatus
        ),
      evidence: { expected: updatedExpected },
    });

    // INT-04: Subscriptions list matches persisted records.
    const subscriptionsList = await api(
      h.app,
      "GET",
      "/api/v1/admin/subscriptions",
      { token: admins.FINANCE_ADMIN.accessToken }
    );
    const subscriptionRows = arrayOf(
      objectOf(subscriptionsList.body).subscriptions
    ).map(objectOf);
    const listedSubscriptionA = subscriptionRows.find(
      (row) => row.farmId === farmerA.farmId
    );
    const listedSubscriptionB = subscriptionRows.find(
      (row) => row.farmId === farmerB.farmId
    );
    audit.check({
      id: "INT-04",
      section,
      name: "Admin subscriptions list matches persisted farm subscription rows",
      expected: "HTTP 200; 2 rows; farm A PRO/ACTIVE/299 updated by FINANCE_ADMIN; farm B TRIAL/TRIALING/0",
      actual: `${describeResponse(subscriptionsList)} rows=${subscriptionRows.length} farmA=${JSON.stringify({ plan: listedSubscriptionA?.plan, status: listedSubscriptionA?.status, price: listedSubscriptionA?.monthlyPriceBdt })} farmB=${JSON.stringify({ plan: listedSubscriptionB?.plan, status: listedSubscriptionB?.status, price: listedSubscriptionB?.monthlyPriceBdt })}`,
      pass:
        subscriptionsList.status === 200 &&
        subscriptionRows.length === updatedDbSubscriptions.length &&
        listedSubscriptionA?.plan === "PRO" &&
        listedSubscriptionA.status === "ACTIVE" &&
        listedSubscriptionA.monthlyPriceBdt === 299 &&
        listedSubscriptionA.updatedByAdminId ===
          admins.FINANCE_ADMIN.adminAccount.id &&
        listedSubscriptionB?.plan === "TRIAL" &&
        listedSubscriptionB.status === "TRIALING" &&
        listedSubscriptionB.monthlyPriceBdt === 0,
    });

    // INT-05: Users registry matches PostgreSQL users and owned farm counts.
    const usersResponse = await api(
      h.app,
      "GET",
      "/api/v1/admin/users?pageSize=50",
      { token: admins.OPERATIONS_ADMIN.accessToken }
    );
    const userRows = arrayOf(objectOf(usersResponse.body).users).map(objectOf);
    const dbUsers = await h.prisma.user.findMany({
      select: { id: true, status: true, phone: true },
    });
    const dbUserIds = new Set(dbUsers.map((user) => user.id));
    const userRowIds = new Set(userRows.map((row) => stringOf(row.id) ?? ""));
    const farmCountChecks = await Promise.all(
      userRows.map(async (row) => {
        const userId = stringOf(row.id) ?? "";
        const dbFarmCount = await h.prisma.farm.count({
          where: { ownerUserId: userId },
        });
        return row.ownedFarmCount === dbFarmCount;
      })
    );
    const usersText = JSON.stringify(usersResponse.body);
    audit.check({
      id: "INT-05",
      section,
      name: "Admin users list total, IDs, status and owned farm counts match PostgreSQL with masked PII",
      expected: `HTTP 200; total=${dbUsers.length}; exact user ID set; ownedFarmCount matches DB; no raw phone`,
      actual: `${describeResponse(usersResponse)} total=${String(objectOf(usersResponse.body).total)} rows=${userRows.length} idSetMatches=${userRows.length === dbUserIds.size && Array.from(dbUserIds).every((id) => userRowIds.has(id))} farmCountsMatch=${farmCountChecks.every(Boolean)} rawPhoneLeak=${usersText.includes(farmerA.phone) || usersText.includes(farmerB.phone)}`,
      pass:
        usersResponse.status === 200 &&
        objectOf(usersResponse.body).total === dbUsers.length &&
        userRows.length === dbUserIds.size &&
        Array.from(dbUserIds).every((id) => userRowIds.has(id)) &&
        farmCountChecks.every(Boolean) &&
        userRows.every(
          (row) =>
            typeof row.maskedPhone === "string" &&
            row.maskedPhone.includes("***") &&
            !("phone" in row)
        ) &&
        !usersText.includes(farmerA.phone) &&
        !usersText.includes(farmerB.phone),
    });

    // INT-06: Farms registry counts and subscription summary match PostgreSQL.
    const farmsResponse = await api(
      h.app,
      "GET",
      "/api/v1/admin/farms?pageSize=50",
      { token: admins.OPERATIONS_ADMIN.accessToken }
    );
    const farmRows = arrayOf(objectOf(farmsResponse.body).farms).map(objectOf);
    const dbFarms = await h.prisma.farm.findMany({
      select: {
        id: true,
        subscription: { select: { plan: true, status: true } },
        _count: { select: { ponds: true, members: true, cultureCycles: true } },
      },
    });
    const dbFarmMap = new Map(dbFarms.map((farm) => [farm.id, farm]));
    const farmRowsMatch = farmRows.every((row) => {
      const farmId = stringOf(row.id) ?? "";
      const dbFarm = dbFarmMap.get(farmId);
      if (!dbFarm) {
        return false;
      }
      const rowCounts = objectOf(row._count);
      const rowSubscription = objectOf(row.subscription);
      return (
        rowCounts.ponds === dbFarm._count.ponds &&
        rowCounts.members === dbFarm._count.members &&
        rowCounts.cultureCycles === dbFarm._count.cultureCycles &&
        rowSubscription.plan === dbFarm.subscription?.plan &&
        rowSubscription.status === dbFarm.subscription?.status
      );
    });
    audit.check({
      id: "INT-06",
      section,
      name: "Admin farms registry totals, pond/member/cycle counts and subscriptions match PostgreSQL",
      expected: `HTTP 200; total=${dbFarms.length}; 2 farm rows; every count and subscription plan/status matches DB`,
      actual: `${describeResponse(farmsResponse)} total=${String(objectOf(farmsResponse.body).total)} rows=${farmRows.length} dbFarms=${dbFarms.length} rowsMatch=${farmRowsMatch}`,
      pass:
        farmsResponse.status === 200 &&
        objectOf(farmsResponse.body).total === dbFarms.length &&
        farmRows.length === dbFarms.length &&
        farmRowsMatch &&
        farmRows.some(
          (row) =>
            stringOf(row.id) === farmerA.farmId &&
            objectOf(row.subscription).plan === "PRO" &&
            objectOf(row.subscription).status === "ACTIVE"
        ),
    });

    // INT-07: Support ticket create/list/detail chain matches PostgreSQL.
    const ticketCreate = await api(
      h.app,
      "POST",
      "/api/v1/admin/support/tickets",
      {
        token: admins.SUPPORT_AGENT.accessToken,
        body: {
          userId: farmerA.userId,
          farmId: farmerA.farmId,
          subject: "Phase 12D integration ticket persistence",
          category: "GENERAL",
          channel: "APP_CHAT",
          priority: "HIGH",
          initialMessage: "Safe integration verification ticket.",
        },
      }
    );
    const ticketId =
      stringOf(objectOf(objectOf(ticketCreate.body).ticket).id) ?? "";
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
    const dbTicket = ticketId
      ? await h.prisma.supportTicket.findUnique({
          where: { id: ticketId },
          include: { messages: true },
        })
      : null;
    const dbTicketCount = await h.prisma.supportTicket.count();
    const ticketListRows = arrayOf(objectOf(ticketList.body).tickets).map(
      objectOf
    );
    const detailTicket = objectOf(objectOf(ticketDetail.body).ticket);
    const detailMessages = arrayOf(detailTicket.messages).map(objectOf);
    const detailUser = objectOf(detailTicket.user);
    const ticketListText = JSON.stringify(ticketList.body);
    const ticketDetailText = JSON.stringify(ticketDetail.body);
    audit.check({
      id: "INT-07",
      section,
      name: "Support ticket create, list and detail responses match PostgreSQL and mask farmer phone",
      expected: "create 201; list total equals DB ticket count and contains ticket; detail subject/userId/farmId/priority/status/messages match DB; user maskedPhone; no raw phone",
      actual: `create=${describeResponse(ticketCreate)} list=${describeResponse(ticketList)} listTotal=${String(objectOf(ticketList.body).total)} dbTickets=${dbTicketCount} detail=${describeResponse(ticketDetail)} dbTicketFound=${dbTicket !== null} detailMessages=${detailMessages.length} dbMessages=${dbTicket?.messages.length ?? -1} maskedPhone=${String(detailUser.maskedPhone)} rawPhoneLeak=${ticketListText.includes(farmerA.phone) || ticketDetailText.includes(farmerA.phone)}`,
      pass:
        ticketCreate.status === 201 &&
        ticketList.status === 200 &&
        ticketDetail.status === 200 &&
        dbTicket !== null &&
        objectOf(ticketList.body).total === dbTicketCount &&
        ticketListRows.some((row) => stringOf(row.id) === ticketId) &&
        detailTicket.id === dbTicket.id &&
        detailTicket.userId === dbTicket.userId &&
        detailTicket.farmId === dbTicket.farmId &&
        detailTicket.subject === dbTicket.subject &&
        detailTicket.priority === dbTicket.priority &&
        detailTicket.status === dbTicket.status &&
        detailMessages.length === dbTicket.messages.length &&
        detailMessages.length >= 1 &&
        typeof detailUser.maskedPhone === "string" &&
        detailUser.maskedPhone.includes("***") &&
        !ticketListText.includes(farmerA.phone) &&
        !ticketDetailText.includes(farmerA.phone),
      evidence: {
        ticketId,
        dbTicketCount,
        dbMessageCount: dbTicket?.messages.length ?? 0,
      },
    });

    // INT-08: Audit API and recent dashboard activity reflect the latest persisted audit entry.
    const dbAuditCount = await h.prisma.adminAuditLog.count();
    const latestDbAudit = await h.prisma.adminAuditLog.findFirst({
      orderBy: { createdAt: "desc" },
    });
    const auditList = await api(
      h.app,
      "GET",
      "/api/v1/admin/audit-logs?pageSize=100",
      { token: admins.SUPER_ADMIN.accessToken }
    );
    const auditRows = arrayOf(objectOf(auditList.body).logs).map(objectOf);
    const recentActivities = await api(
      h.app,
      "GET",
      "/api/v1/admin/dashboard/recent-activities?limit=5",
      { token: admins.SUPER_ADMIN.accessToken }
    );
    const recentRows = arrayOf(
      objectOf(recentActivities.body).activities
    ).map(objectOf);
    const latestRecent = objectOf(recentRows[0]);
    const latestRecentAdmin = objectOf(latestRecent.admin);
    const recentMatchesDb =
      latestDbAudit !== null &&
      latestRecent.id === latestDbAudit.id &&
      latestRecent.action === latestDbAudit.action &&
      latestRecent.targetId === latestDbAudit.targetId &&
      latestRecent.reason === latestDbAudit.reason &&
      latestRecent.result === latestDbAudit.result &&
      latestRecentAdmin.id === latestDbAudit.adminId;
    audit.check({
      id: "INT-08",
      section,
      name: "Audit log API and dashboard recent activities match persisted PostgreSQL audit rows",
      expected: `audit total=${dbAuditCount}; returned rows=${Math.min(100, dbAuditCount)}; latest recent activity equals latest DB audit row (SUPPORT_TICKET_CREATED)`,
      actual: `auditList=${describeResponse(auditList)} total=${String(objectOf(auditList.body).total)} rows=${auditRows.length} dbTotal=${dbAuditCount} recent=${describeResponse(recentActivities)} recentRows=${recentRows.length} latestAction=${String(latestRecent.action)} latestDbAction=${String(latestDbAudit?.action)} recentMatchesDb=${recentMatchesDb}`,
      pass:
        auditList.status === 200 &&
        objectOf(auditList.body).total === dbAuditCount &&
        auditRows.length === Math.min(100, dbAuditCount) &&
        latestDbAudit !== null &&
        auditRows.some((row) => row.id === latestDbAudit.id) &&
        recentActivities.status === 200 &&
        recentRows.length === Math.min(5, dbAuditCount) &&
        recentMatchesDb,
    });

    // INT-09: Monitoring overview storage, sync and backup metrics match PostgreSQL.
    const monitoring = await api(
      h.app,
      "GET",
      "/api/v1/admin/monitoring/overview?hours=24",
      { token: admins.OPERATIONS_ADMIN.accessToken }
    );
    const monitoringBody = objectOf(monitoring.body);
    const attachmentStats = await h.prisma.attachment.aggregate({
      _sum: { sizeBytes: true },
      _count: { id: true },
    });
    const syncCounts = await h.prisma.syncOperation.groupBy({
      by: ["status"],
      _count: { _all: true },
    });
    const syncCountFor = (status: string): number =>
      syncCounts.find((row) => row.status === status)?._count._all ?? 0;
    const failedSyncTotal = await h.prisma.syncOperation.count({
      where: { status: { in: ["FAILED", "CONFLICT"] } },
    });
    const latestBackup = await h.prisma.backupRecord.findFirst({
      orderBy: { createdAt: "desc" },
    });
    const storageUsage = objectOf(monitoringBody.storageUsage);
    const syncQueue = objectOf(monitoringBody.syncQueue);
    const failedSyncRows = arrayOf(monitoringBody.failedSynchronization);
    const backupStatus = objectOf(monitoringBody.backupStatus);
    const expectedBackupStatus = latestBackup
      ? evaluateBackupEvidence(latestBackup).status
      : null;
    const backupMatches = latestBackup
      ? backupStatus.status === expectedBackupStatus &&
        backupStatus.lastBackupAt === latestBackup.createdAt.toISOString()
      : backupStatus.status === "NOT_CONFIGURED" ||
        backupStatus.status === "NO_RUNS_RECORDED";
    const expectedAttachmentCount = attachmentStats._count.id;
    const expectedAttachmentBytes = Number(
      attachmentStats._sum.sizeBytes ?? 0
    );
    audit.check({
      id: "INT-09",
      section,
      name: "Monitoring overview attachment, sync queue and backup metrics match PostgreSQL",
      expected: `HTTP 200; window=24; DB HEALTHY; attachments=${expectedAttachmentCount}/${expectedAttachmentBytes}B; sync APPLIED=${syncCountFor("APPLIED")}, FAILED=${syncCountFor("FAILED")}, CONFLICT=${syncCountFor("CONFLICT")}; failed list=${Math.min(25, failedSyncTotal)}; backup state consistent`,
      actual: `${describeResponse(monitoring)} window=${String(monitoringBody.windowHours)} db=${String(objectOf(monitoringBody.databaseHealth).status)} attachments=${String(storageUsage.attachmentCount)}/${String(storageUsage.attachmentBytes)}B sync=${JSON.stringify(syncQueue)} failedList=${failedSyncRows.length} backupStatus=${String(backupStatus.status)} backupMatches=${backupMatches}`,
      pass:
        monitoring.status === 200 &&
        monitoringBody.windowHours === 24 &&
        objectOf(monitoringBody.databaseHealth).status === "HEALTHY" &&
        storageUsage.attachmentCount === expectedAttachmentCount &&
        storageUsage.attachmentBytes === expectedAttachmentBytes &&
        syncQueue.appliedTotal === syncCountFor("APPLIED") &&
        syncQueue.failedTotal === syncCountFor("FAILED") &&
        syncQueue.conflictTotal === syncCountFor("CONFLICT") &&
        failedSyncRows.length === Math.min(25, failedSyncTotal) &&
        backupMatches,
      evidence: {
        expectedAttachmentCount,
        expectedAttachmentBytes,
        syncQueue,
        failedSyncTotal,
      },
    });
  } catch (error) {
    audit.add({
      id: "INFRA-INTEGRATION",
      section: "6. Integration",
      name: "Integration audit completed without infrastructure errors",
      expected: "Suite runs to completion",
      actual: error instanceof Error ? error.message : String(error),
      pass: false,
      severity: "High",
    });
    process.exitCode = 2;
  } finally {
    await h.cleanup();
  }

  const summary = audit.summary();
  audit.printFailures();
  console.log(
    `SUMMARY integration total=${summary.total} passed=${summary.passed} failed=${summary.failed} critical=${summary.critical} high=${summary.high} medium=${summary.medium} low=${summary.low}`
  );
  const outputPath =
    process.env.PB_AUDIT_OUTPUT ??
    path.join(os.tmpdir(), "pb_phase12d_integration.json");
  fs.writeFileSync(
    outputPath,
    JSON.stringify(
      {
        suite: "integration",
        generatedAt: new Date().toISOString(),
        summary,
        outcomes: audit.outcomes,
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`REPORT ${outputPath}`);
}

void main();
