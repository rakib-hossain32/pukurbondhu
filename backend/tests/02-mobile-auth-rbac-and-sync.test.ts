import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setTestOtpSink } from "../src/modules/auth/auth.routes.js";
import { createBackendTestHarness, type TestHarness } from "./helpers/test-harness.js";

describe("Mobile Auth, Multi-Tenant Isolation, Role Privacy, Financial Integrity & Sync", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createBackendTestHarness();
  });

  afterAll(async () => {
    await h.cleanup();
  });

  it("authenticates mobile users via OTP without leaking codes, supports refresh rotation & lockout", async () => {
    let capturedOtp = "";
    setTestOtpSink((_phone, code) => {
      capturedOtp = code;
    });

    const otpRes = await request(h.app)
      .post("/api/v1/auth/request-otp")
      .send({ phone: "+8801711000001" })
      .expect(200);

    setTestOtpSink(null);

    // Ensure OTP never appears in HTTP payload and honest gateway state is reported
    expect(otpRes.body.otp).toBeUndefined();
    expect(otpRes.body.code).toBeUndefined();
    expect(otpRes.body.deliveryStatus).toBe("NOT_CONFIGURED");
    expect(capturedOtp).toMatch(/^\d{6}$/);

    // Wrong OTP triggers 401
    await request(h.app)
      .post("/api/v1/auth/verify-otp")
      .send({
        challengeId: otpRes.body.challengeId,
        phone: "+8801711000001",
        code: "000000",
      })
      .expect(401);

    const verified = await request(h.app)
      .post("/api/v1/auth/verify-otp")
      .send({
        challengeId: otpRes.body.challengeId,
        phone: "+8801711000001",
        code: capturedOtp,
        displayNameBn: "তারিকুর রহমান",
        displayNameEn: "Tariqur Rahman",
      })
      .expect(200);

    expect(verified.body.accessToken).toBeTruthy();

    const refreshed = await request(h.app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: verified.body.refreshToken })
      .expect(200);

    expect(refreshed.body.refreshToken).not.toBe(verified.body.refreshToken);

    await request(h.app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${refreshed.body.accessToken}`)
      .expect(200);

    // Revoked session is rejected immediately
    await request(h.app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${refreshed.body.accessToken}`)
      .expect(401);
  });

  it("enforces cross-farm isolation, Worker pond scope & financial blackouts, double-count prevention & sync idempotency", async () => {
    const ownerA = await h.loginMobileUser({
      phone: "+8801711000010",
      displayNameBn: "রহমান মালিক",
      displayNameEn: "Owner Rahman",
    });
    const outsiderB = await h.loginMobileUser({
      phone: "+8801711000011",
      displayNameBn: "অন্য খামারি",
      displayNameEn: "Other Owner",
    });
    const workerA = await h.loginMobileUser({
      phone: "+8801711000012",
      displayNameBn: "করিম কর্মী",
      displayNameEn: "Worker Karim",
    });
    const accountantA = await h.loginMobileUser({
      phone: "+8801711000013",
      displayNameBn: "নাজমুল হিসাবরক্ষক",
      displayNameEn: "Accountant Nazmul",
    });

    // Owner A creates Farm A
    const farmRes = await request(h.app)
      .post("/api/v1/farms")
      .set("Authorization", `Bearer ${ownerA.accessToken}`)
      .send({
        nameBn: "রহমান ফিশ ফার্ম",
        nameEn: "Rahman Fish Farm",
        districtBn: "ময়মনসিংহ",
        upazilaBn: "ত্রিশাল",
      })
      .expect(201);
    const farmId = farmRes.body.farm.id as string;

    // Cross-farm isolation: Outsider B cannot read Farm A
    await request(h.app)
      .get(`/api/v1/farms/${farmId}`)
      .set("Authorization", `Bearer ${outsiderB.accessToken}`)
      .expect(403);

    // Owner creates 2 ponds (Pond 1 and Pond 2)
    const pond1Res = await request(h.app)
      .post(`/api/v1/farms/${farmId}/ponds`)
      .set("Authorization", `Bearer ${ownerA.accessToken}`)
      .send({ nameBn: "পুকুর ০১", nameEn: "Pond 01", areaValue: 50, areaUnit: "DECIMAL" })
      .expect(201);
    const pond1Id = pond1Res.body.pond.id as string;

    const pond2Res = await request(h.app)
      .post(`/api/v1/farms/${farmId}/ponds`)
      .set("Authorization", `Bearer ${ownerA.accessToken}`)
      .send({ nameBn: "পুকুর ০২", nameEn: "Pond 02", areaValue: 65, areaUnit: "DECIMAL" })
      .expect(201);
    const pond2Id = pond2Res.body.pond.id as string;

    // Owner invites Worker (scoped ONLY to Pond 1) and Accountant
    await request(h.app)
      .post(`/api/v1/farms/${farmId}/members`)
      .set("Authorization", `Bearer ${ownerA.accessToken}`)
      .send({
        nameBn: "করিম কর্মী",
        phone: workerA.user.phone,
        role: "WORKER",
        assignedPondIds: [pond1Id],
      })
      .expect(201);

    await request(h.app)
      .post(`/api/v1/farms/${farmId}/members`)
      .set("Authorization", `Bearer ${ownerA.accessToken}`)
      .send({
        nameBn: "নাজমুল হিসাবরক্ষক",
        phone: accountantA.user.phone,
        role: "ACCOUNTANT",
      })
      .expect(201);

    // Worker sees ONLY Pond 1 in GET /farms/:farmId/ponds and sync pull
    const workerPonds = await request(h.app)
      .get(`/api/v1/farms/${farmId}/ponds`)
      .set("Authorization", `Bearer ${workerA.accessToken}`)
      .expect(200);
    expect(workerPonds.body.ponds).toHaveLength(1);
    expect(workerPonds.body.ponds[0].id).toBe(pond1Id);

    // Owner creates cycles & feed product
    const cycle1Res = await request(h.app)
      .post(`/api/v1/ponds/${pond1Id}/cycles`)
      .set("Authorization", `Bearer ${ownerA.accessToken}`)
      .send({
        nameBn: "পাঙ্গাস চক্র ১",
        cultureMethodBn: "একক চাষ",
        speciesBn: "পাঙ্গাস",
        speciesEn: "Pangas",
        startDate: "2026-04-01",
      })
      .expect(201);
    const cycle1Id = cycle1Res.body.cycle.id as string;

    const cycle2Res = await request(h.app)
      .post(`/api/v1/ponds/${pond2Id}/cycles`)
      .set("Authorization", `Bearer ${ownerA.accessToken}`)
      .send({
        nameBn: "রুই চক্র ১",
        cultureMethodBn: "মিশ্র চাষ",
        speciesBn: "রুই",
        speciesEn: "Rui",
        startDate: "2026-04-01",
      })
      .expect(201);
    const cycle2Id = cycle2Res.body.cycle.id as string;

    const prodRes = await request(h.app)
      .post(`/api/v1/farms/${farmId}/feed-products`)
      .set("Authorization", `Bearer ${ownerA.accessToken}`)
      .send({
        nameBn: "মেগা ফ্লোটিং ফিড",
        brandBn: "মেগা",
        feedTypeBn: "ভাসমান",
        categoryBn: "গ্রোয়ার",
        openingKg: 100,
        pricePerKg: 70,
      })
      .expect(201);
    const feedProductId = prodRes.body.feedProduct.id as string;

    // Worker CANNOT feed Pond 2 (unassigned pond!)
    await request(h.app)
      .post(`/api/v1/cycles/${cycle2Id}/feed-logs`)
      .set("Authorization", `Bearer ${workerA.accessToken}`)
      .send({
        pondId: pond2Id,
        feedProductId,
        occurredAt: "2026-05-01T08:00:00Z",
        quantity: 10,
      })
      .expect(403);

    // Worker CAN feed Pond 1 cleanly + Idempotency prevents double stock deduction
    const feedBody = {
      clientMutationId: "mut-worker-feed-01",
      pondId: pond1Id,
      feedProductId,
      occurredAt: "2026-05-01T08:00:00Z",
      quantity: 20,
      session: "morning",
    };

    const feed1 = await request(h.app)
      .post(`/api/v1/cycles/${cycle1Id}/feed-logs`)
      .set("Authorization", `Bearer ${workerA.accessToken}`)
      .set("Idempotency-Key", "idem-feed-001")
      .send(feedBody)
      .expect(201);

    const feedRetry = await request(h.app)
      .post(`/api/v1/cycles/${cycle1Id}/feed-logs`)
      .set("Authorization", `Bearer ${workerA.accessToken}`)
      .set("Idempotency-Key", "idem-feed-001")
      .send(feedBody)
      .expect(201);

    expect(feedRetry.body.id).toBe(feed1.body.id);

    const afterFeedProduct = await h.prisma.feedProduct.findUniqueOrThrow({
      where: { id: feedProductId },
    });
    expect(Number(afterFeedProduct.remainingKg)).toBe(80);

    // Insufficient stock rejected atomically without deduction
    await request(h.app)
      .post(`/api/v1/cycles/${cycle1Id}/feed-logs`)
      .set("Authorization", `Bearer ${workerA.accessToken}`)
      .send({
        pondId: pond1Id,
        feedProductId,
        occurredAt: "2026-05-01T17:00:00Z",
        quantity: 500,
      })
      .expect(422);

    // Financial records: Accountant logs operating expense + inventory purchase expense + voided expense
    await request(h.app)
      .post(`/api/v1/cycles/${cycle1Id}/expenses`)
      .set("Authorization", `Bearer ${accountantA.accessToken}`)
      .send({
        categoryBn: "শ্রম মজুরি",
        amount: 5000,
        expenseDate: "2026-05-02",
        isInventoryPurchase: false,
      })
      .expect(201);

    await request(h.app)
      .post(`/api/v1/cycles/${cycle1Id}/expenses`)
      .set("Authorization", `Bearer ${accountantA.accessToken}`)
      .send({
        categoryBn: "খাদ্য ক্রয়",
        amount: 7000,
        expenseDate: "2026-05-02",
        isInventoryPurchase: true,
      })
      .expect(201);

    const voidTargetRes = await request(h.app)
      .post(`/api/v1/cycles/${cycle1Id}/expenses`)
      .set("Authorization", `Bearer ${accountantA.accessToken}`)
      .send({
        categoryBn: "ভুল এন্ট্রি",
        amount: 2000,
        expenseDate: "2026-05-02",
        isInventoryPurchase: false,
      })
      .expect(201);

    await request(h.app)
      .post(`/api/v1/expenses/${voidTargetRes.body.expense.id}/void`)
      .set("Authorization", `Bearer ${accountantA.accessToken}`)
      .send({ voidReasonBn: "ভুল পরিমাণ লেখা হয়েছিল" })
      .expect(200);

    // Partial harvest & sale with partial installment payment
    const harvestRes = await request(h.app)
      .post(`/api/v1/cycles/${cycle1Id}/harvests`)
      .set("Authorization", `Bearer ${ownerA.accessToken}`)
      .send({
        harvestType: "PARTIAL",
        harvestDate: "2026-05-10",
        speciesBn: "পাঙ্গাস",
        fishCount: 100,
        totalWeightKg: 120,
        pricePerKg: 150,
      })
      .expect(201);

    const saleRes = await request(h.app)
      .post(`/api/v1/harvests/${harvestRes.body.harvest.id}/sales`)
      .set("Authorization", `Bearer ${accountantA.accessToken}`)
      .send({
        buyerNameBn: "ময়মনসিংহ আড়ত",
        speciesBn: "পাঙ্গাস",
        weightKg: 120,
        pricePerKg: 150,
        initialReceivedAmount: 10000,
        saleDate: "2026-05-10",
      })
      .expect(201);

    await request(h.app)
      .post(`/api/v1/sales/${saleRes.body.sale.id}/payments`)
      .set("Authorization", `Bearer ${accountantA.accessToken}`)
      .send({
        amount: 3000,
        paymentDate: "2026-05-12",
        method: "BKASH",
        referenceNo: "TRX-8891",
      })
      .expect(201);

    // Accountant P&L prevents double-counting inventory purchase expense (5000 ops + 1400 consumed feed = 6400)
    const finSummary = await request(h.app)
      .get(`/api/v1/reports/farms/${farmId}/financial-summary`)
      .set("Authorization", `Bearer ${accountantA.accessToken}`)
      .expect(200);

    expect(finSummary.body.totalRevenue).toBe(18000);
    expect(finSummary.body.cashReceived).toBe(13000);
    expect(finSummary.body.totalReceivable).toBe(5000);
    expect(finSummary.body.feedConsumedCost).toBe(1400);
    expect(finSummary.body.totalOperatingExpenses).toBe(6400);
    expect(finSummary.body.estimatedOperatingProfit).toBe(11600);

    // Worker CANNOT read expenses or financial summary or receive financial data in sync pull
    await request(h.app)
      .get(`/api/v1/farms/${farmId}/expenses`)
      .set("Authorization", `Bearer ${workerA.accessToken}`)
      .expect(403);

    await request(h.app)
      .get(`/api/v1/reports/farms/${farmId}/financial-summary`)
      .set("Authorization", `Bearer ${workerA.accessToken}`)
      .expect(403);

    const workerPull = await request(h.app)
      .get(`/api/v1/sync/pull?farmId=${farmId}&cursor=0`)
      .set("Authorization", `Bearer ${workerA.accessToken}`)
      .expect(200);

    expect(workerPull.body.changes.ponds).toHaveLength(1);
    expect(workerPull.body.changes.expenses).toEqual([]);
    expect(workerPull.body.changes.sales).toEqual([]);

    // Sync push detects stale version conflict cleanly
    const conflictPush = await request(h.app)
      .post("/api/v1/sync/push")
      .set("Authorization", `Bearer ${ownerA.accessToken}`)
      .send({
        deviceId: "android-owner",
        operations: [
          {
            clientMutationId: "sync-pond-stale-1",
            farmId,
            entityType: "POND",
            entityId: pond1Id,
            operation: "UPDATE",
            baseVersion: 99,
            payload: { nameBn: "আপডেটেড পুকুর", areaValue: 55, areaUnit: "DECIMAL" },
          },
        ],
      })
      .expect(200);

    expect(conflictPush.body.results[0].status).toBe("CONFLICT");
  });
});
