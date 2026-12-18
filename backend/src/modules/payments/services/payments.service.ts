import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../../common/errors/app-error.js";
import type { AuthenticatedMobileUser } from "../../../types/express.js";
import type { PaymentDto, SaleDto } from "../dto/payments.dto.js";
import { toPaymentDto, toSaleDto } from "../mappers/payments.mapper.js";
import {
  paymentsRepository,
  type PaymentsRepository,
} from "../repositories/payments.repository.js";
import type { RecordPaymentInput } from "../validations/payments.validation.js";

export class PaymentsService {
  constructor(
    private readonly repo: PaymentsRepository = paymentsRepository
  ) {}

  async recordPayment(
    saleId: string,
    actor: AuthenticatedMobileUser,
    body: RecordPaymentInput,
    requestId: string
  ): Promise<{ payment: PaymentDto; sale: SaleDto }> {
    const result = await this.repo.withTransaction(async (tx) => {
      const sale = await this.repo.findSaleByIdTx(tx, saleId);
      if (!sale) {
        throw new NotFoundError("বিক্রি রেকর্ডটি খুঁজে পাওয়া যায়নি।");
      }
      if (sale.voided) {
        throw new ConflictError("বাতিল বিক্রির বিপরীতে পেমেন্ট নেওয়া যাবে না।");
      }

      const currentDue = Number(sale.dueAmount);
      if (body.amount > currentDue) {
        throw new ValidationError(`বকেয়া ৳${currentDue} এর বেশি জমা দেওয়া যাবে না।`, {
          amount: "Amount exceeds remaining due balance",
        });
      }

      const nextReceived = Number(
        (Number(sale.receivedAmount) + body.amount).toFixed(2)
      );
      const nextDue = Number((Number(sale.netTotal) - nextReceived).toFixed(2));
      if (nextDue < 0) {
        throw new ValidationError("জমা টাকার যোগফল মোট বিলের বেশি হতে পারে না।", {
          amount: "Cumulative received amount exceeds net total",
        });
      }

      const updatedSale = await this.repo.applySalePaymentAtomicTx(tx, {
        saleId: sale.id,
        expectedVersion: sale.version,
        paymentAmount: body.amount,
        nextReceived,
        nextDue,
      });
      if (!updatedSale) {
        throw new ConflictError(
          "বিক্রি রেকর্ডে সমসাময়িক পরিবর্তন হয়েছে; অনুগ্রহ করে আবার চেষ্টা করুন।"
        );
      }

      const payment = await this.repo.createPaymentTx(tx, {
        farmId: sale.farmId,
        saleId: sale.id,
        recordedByUserId: actor.id,
        recordedByBn: actor.displayNameBn,
        body,
      });

      await this.repo.createPaymentAuditEventTx(tx, {
        farmId: sale.farmId,
        paymentId: payment.id,
        actorUserId: actor.id,
        actorNameBn: actor.displayNameBn,
        previousDue: currentDue,
        amount: body.amount,
        nextDue,
        requestId,
      });

      return { payment, sale: updatedSale };
    });

    return {
      payment: toPaymentDto(result.payment),
      sale: toSaleDto(result.sale),
    };
  }
}

export const paymentsService = new PaymentsService();
