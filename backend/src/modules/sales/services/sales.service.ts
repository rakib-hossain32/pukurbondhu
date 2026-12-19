import { PaymentMethod } from "../../../../generated/prisma/client.js";
import {
  formatMinorUnits,
  minorUnitsToNumber,
  multiplyDecimalToMinorUnits,
  parseDecimalToMinorUnits,
} from "../../../common/domain/money.js";
import { NotFoundError, ValidationError } from "../../../common/errors/app-error.js";
import type { AuthenticatedMobileUser } from "../../../types/express.js";
import type { PaymentSummaryDto, SaleDto } from "../dto/sales.dto.js";
import { toPaymentDto, toSaleDto } from "../mappers/sales.mapper.js";
import {
  salesRepository,
  type SalesRepository,
} from "../repositories/sales.repository.js";
import type { CreateSaleInput } from "../validations/sales.validation.js";

export class SalesService {
  constructor(private readonly repo: SalesRepository = salesRepository) {}

  async createSale(
    harvestId: string,
    actor: AuthenticatedMobileUser,
    body: CreateSaleInput,
    requestId: string
  ): Promise<{ sale: SaleDto; initialPayment: PaymentSummaryDto | null }> {
    const result = await this.repo.withTransaction(async (tx) => {
      const harvest = await this.repo.findHarvestByIdTx(tx, harvestId);
      if (!harvest) {
        throw new NotFoundError("আহরণ রেকর্ডটি খুঁজে পাওয়া যায়নি।");
      }

      const grossAmountMinor = multiplyDecimalToMinorUnits(
        body.weightKg,
        3,
        body.pricePerKg,
        2,
        2
      );
      const deductionsMinor = parseDecimalToMinorUnits(body.deductions, 2);
      if (deductionsMinor > grossAmountMinor) {
        throw new ValidationError("বাদ দেওয়া টাকা মোট মূল্যের বেশি হতে পারে না।", {
          deductions: "Deductions cannot exceed gross amount",
        });
      }

      const netTotalMinor = grossAmountMinor - deductionsMinor;
      const receivedMinor = parseDecimalToMinorUnits(
        body.initialReceivedAmount,
        2
      );
      if (receivedMinor > netTotalMinor) {
        throw new ValidationError("জমা টাকা মোট বিলের বেশি হতে পারে না।", {
          initialReceivedAmount: "Received amount cannot exceed net total",
        });
      }

      const dueAmountMinor = netTotalMinor - receivedMinor;
      const grossAmount = formatMinorUnits(grossAmountMinor);
      const netTotal = formatMinorUnits(netTotalMinor);
      const dueAmount = formatMinorUnits(dueAmountMinor);
      const deductions = formatMinorUnits(deductionsMinor);
      const receivedAmount = formatMinorUnits(receivedMinor);

      const sale = await this.repo.createSaleTx(tx, {
        farmId: harvest.farmId,
        pondId: harvest.pondId,
        cycleId: harvest.cycleId,
        harvestId: harvest.id,
        grossAmount,
        deductions,
        netTotal,
        receivedAmount,
        dueAmount,
        body,
      });

      let initialPayment = null;
      if (receivedMinor > 0n) {
        initialPayment = await this.repo.createInitialPaymentTx(tx, {
          farmId: harvest.farmId,
          saleId: sale.id,
          amount: receivedAmount,
          paymentDate: new Date(body.saleDate),
          method: body.paymentMethod as PaymentMethod,
          referenceNo: body.referenceNo,
          recordedByUserId: actor.id,
          recordedByBn: actor.displayNameBn,
        });
      }

      await this.repo.createSaleAuditEventTx(tx, {
        farmId: harvest.farmId,
        saleId: sale.id,
        actorUserId: actor.id,
        actorNameBn: actor.displayNameBn,
        nextJson: {
          netTotal: minorUnitsToNumber(netTotalMinor),
          receivedAmount: minorUnitsToNumber(receivedMinor),
          dueAmount: minorUnitsToNumber(dueAmountMinor),
        },
        requestId,
      });

      return { sale, initialPayment };
    });

    return {
      sale: toSaleDto(result.sale),
      initialPayment: result.initialPayment ? toPaymentDto(result.initialPayment) : null,
    };
  }
}

export const salesService = new SalesService();
