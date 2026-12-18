import { describe, expect, it, vi } from "vitest";
import { ConflictError, ValidationError } from "../../../common/errors/app-error.js";
import type { AuthenticatedMobileUser } from "../../../types/express.js";
import { PaymentsService } from "../services/payments.service.js";
import type { PaymentsRepository } from "../repositories/payments.repository.js";

const actor: AuthenticatedMobileUser = {
  id: "acc-1",
  phone: "+8801711000013",
  displayNameBn: "হিসাবরক্ষক",
  displayNameEn: "Accountant",
  locale: "bn",
  sessionId: "s-1",
};

describe("PaymentsService atomic due enforcement", () => {
  it("rejects payments exceeding remaining due balance", async () => {
    const repo = {
      withTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn({}),
      findSaleByIdTx: vi.fn().mockResolvedValue({
        id: "sale-1",
        farmId: "farm-1",
        netTotal: 10000,
        receivedAmount: 7000,
        dueAmount: 3000,
        voided: false,
        version: 1,
      }),
    } as unknown as PaymentsRepository;

    const service = new PaymentsService(repo);
    await expect(
      service.recordPayment(
        "sale-1",
        actor,
        {
          amount: 4000,
          paymentDate: "2026-05-12",
          method: "CASH",
          referenceNo: "",
          notesBn: "",
        },
        "req-1"
      )
    ).rejects.toThrow(ValidationError);
  });

  it("throws ConflictError when concurrent payment race updates sale version first", async () => {
    const repo = {
      withTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn({}),
      findSaleByIdTx: vi.fn().mockResolvedValue({
        id: "sale-1",
        farmId: "farm-1",
        netTotal: 10000,
        receivedAmount: 5000,
        dueAmount: 5000,
        voided: false,
        version: 2,
      }),
      applySalePaymentAtomicTx: vi.fn().mockResolvedValue(null),
    } as unknown as PaymentsRepository;

    const service = new PaymentsService(repo);
    await expect(
      service.recordPayment(
        "sale-1",
        actor,
        {
          amount: 3000,
          paymentDate: "2026-05-12",
          method: "BKASH",
          referenceNo: "TX-1",
          notesBn: "",
        },
        "req-2"
      )
    ).rejects.toThrow(ConflictError);
  });
});
