import { describe, expect, it, vi } from "vitest";
import { FarmRole, FeedingSession } from "../../../../generated/prisma/client.js";
import {
  ConflictError,
  InsufficientStockError,
} from "../../../common/errors/app-error.js";
import type { AuthenticatedMobileUser } from "../../../types/express.js";
import { FeedService } from "../services/feed.service.js";
import type { FeedRepository } from "../repositories/feed.repository.js";

const actor: AuthenticatedMobileUser = {
  id: "user-1",
  phone: "+8801711000001",
  displayNameBn: "মালিক",
  displayNameEn: "Owner",
  locale: "bn",
  sessionId: "sess-1",
};

describe("FeedService", () => {
  it("rejects feed consumption exceeding remaining stock without override", async () => {
    const repo = {
      findCycleByIdTx: vi.fn().mockResolvedValue({
        id: "c1",
        farmId: "f1",
        pondId: "p1",
      }),
      findFeedProductInFarmTx: vi.fn().mockResolvedValue({
        id: "fp1",
        farmId: "f1",
        remainingKg: 5,
        pricePerKg: 70,
        version: 1,
      }),
      decrementStockAtomicTx: vi.fn(),
    } as unknown as FeedRepository;

    const service = new FeedService(repo);
    await expect(
      service.recordFeedLogInTx({} as never, {
        cycleId: "c1",
        actor,
        farmContext: {
          farmId: "f1",
          role: FarmRole.OWNER,
          memberId: null,
          assignedPondIds: null,
        },
        body: {
          pondId: "p1",
          feedProductId: "fp1",
          occurredAt: "2026-05-01T08:00:00Z",
          quantity: 12,
          unit: "kg",
          session: "morning",
        },
        requestId: "req-1",
      })
    ).rejects.toThrow(InsufficientStockError);
  });

  it("allows explicit overrideReasonBn without SQL stock guard conflict and records atomic decrement", async () => {
    const decrementStockAtomicTx = vi.fn().mockResolvedValue(true);
    const repo = {
      findCycleByIdTx: vi.fn().mockResolvedValue({
        id: "c1",
        farmId: "f1",
        pondId: "p1",
      }),
      findFeedProductInFarmTx: vi.fn().mockResolvedValue({
        id: "fp1",
        farmId: "f1",
        nameBn: "মেগা",
        brandBn: "মেগা",
        categoryBn: "গ্রোয়ার",
        remainingKg: 5,
        pricePerKg: 70,
        version: 1,
      }),
      decrementStockAtomicTx,
      createFeedLogTx: vi.fn().mockResolvedValue({
        id: "fl-1",
        feedingSession: FeedingSession.MORNING,
        createdAt: new Date("2026-05-01T08:00:00Z"),
      }),
      createConsumptionMovementTx: vi.fn().mockResolvedValue({ id: "im-1" }),
      createFeedAuditEventTx: vi.fn().mockResolvedValue({}),
    } as unknown as FeedRepository;

    const service = new FeedService(repo);
    const res = await service.recordFeedLogInTx({} as never, {
      cycleId: "c1",
      actor,
      body: {
        pondId: "p1",
        feedProductId: "fp1",
        occurredAt: "2026-05-01T08:00:00Z",
        quantity: 12,
        unit: "kg",
        session: "morning",
        overrideReasonBn: "জরুরি ভিত্তিতে নতুন কেনা বস্তা থেকে দেওয়া হয়েছে",
      },
      requestId: "req-1",
    });

    expect(res.id).toBe("fl-1");
    expect(decrementStockAtomicTx).toHaveBeenCalledWith(expect.anything(), {
      feedProductId: "fp1",
      expectedVersion: 1,
      quantityKg: 12,
      requireSufficientStock: false,
    });
  });

  it("throws ConflictError when atomic stock update detects concurrent race", async () => {
    const repo = {
      findCycleByIdTx: vi.fn().mockResolvedValue({
        id: "c1",
        farmId: "f1",
        pondId: "p1",
      }),
      findFeedProductInFarmTx: vi.fn().mockResolvedValue({
        id: "fp1",
        farmId: "f1",
        remainingKg: 50,
        pricePerKg: 70,
        version: 3,
      }),
      decrementStockAtomicTx: vi.fn().mockResolvedValue(false),
    } as unknown as FeedRepository;

    const service = new FeedService(repo);
    await expect(
      service.recordFeedLogInTx({} as never, {
        cycleId: "c1",
        actor,
        body: {
          pondId: "p1",
          feedProductId: "fp1",
          occurredAt: "2026-05-01T08:00:00Z",
          quantity: 10,
          unit: "kg",
          session: "morning",
        },
        requestId: "req-2",
      })
    ).rejects.toThrow(ConflictError);
  });
});
