import { Router } from "express";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../../common/validation/validate.js";
import { requireAdminAuth } from "../auth/guards/admin-auth.guard.js";
import { requireAdminPermission } from "../auth/guards/admin-permission.guard.js";
import { requireRecentAdminStepUp } from "../auth/guards/admin-step-up.guard.js";
import { billingInvoicesController } from "./controllers/invoices.controller.js";
import { billingPaymentsController } from "./controllers/payments.controller.js";
import { billingPlansController } from "./controllers/plans.controller.js";
import { billingReconciliationController } from "./controllers/reconciliation.controller.js";
import { billingRefundsController } from "./controllers/refunds.controller.js";
import {
  CreateInvoiceSchema,
  ListInvoicesQuerySchema,
  VoidInvoiceSchema,
} from "./validations/invoices.validation.js";
import {
  CreatePaymentAttemptSchema,
  ListPaymentsQuerySchema,
  RecordPaymentSchema,
  UpdatePaymentAttemptSchema,
} from "./validations/payments.validation.js";
import {
  AddPlanPriceSchema,
  CreatePlanSchema,
  ListPlansQuerySchema,
  PlanCodeParamsSchema,
  UpdatePlanSchema,
} from "./validations/plans.validation.js";
import {
  ImportProviderEventSchema,
  ListProviderEventsQuerySchema,
  ResolveProviderEventSchema,
} from "./validations/reconciliation.validation.js";
import {
  CreateRefundSchema,
  ExecuteRefundSchema,
  ListRefundsQuerySchema,
  ReviewRefundSchema,
} from "./validations/refunds.validation.js";

export function createAdminBillingRouter(): Router {
  const router = Router();
  router.use(requireAdminAuth);

  router.get(
    "/plans",
    requireAdminPermission("platform.billing.read"),
    validateQuery(ListPlansQuerySchema),
    billingPlansController.list
  );
  router.post(
    "/plans",
    requireAdminPermission("platform.plans.manage"),
    requireRecentAdminStepUp(),
    validateBody(CreatePlanSchema),
    billingPlansController.createPlan
  );
  router.patch(
    "/plans/:code",
    requireAdminPermission("platform.plans.manage"),
    requireRecentAdminStepUp(),
    validateParams(PlanCodeParamsSchema),
    validateBody(UpdatePlanSchema),
    billingPlansController.updatePlan
  );
  router.post(
    "/plans/:code/prices",
    requireAdminPermission("platform.plans.manage"),
    requireRecentAdminStepUp(),
    validateParams(PlanCodeParamsSchema),
    validateBody(AddPlanPriceSchema),
    billingPlansController.addPrice
  );

  router.get(
    "/invoices",
    requireAdminPermission("platform.billing.read"),
    validateQuery(ListInvoicesQuerySchema),
    billingInvoicesController.list
  );
  router.post(
    "/invoices",
    requireAdminPermission("platform.billing.invoice.manage"),
    requireRecentAdminStepUp(),
    validateBody(CreateInvoiceSchema),
    billingInvoicesController.createInvoice
  );
  router.post(
    "/invoices/:invoiceId/void",
    requireAdminPermission("platform.billing.invoice.manage"),
    requireRecentAdminStepUp(),
    validateBody(VoidInvoiceSchema),
    billingInvoicesController.voidInvoice
  );
  router.post(
    "/invoices/:invoiceId/payment-attempts",
    requireAdminPermission("platform.billing.payment.record"),
    requireRecentAdminStepUp(),
    validateBody(CreatePaymentAttemptSchema),
    billingPaymentsController.createAttempt
  );
  router.post(
    "/invoices/:invoiceId/payments",
    requireAdminPermission("platform.billing.payment.record"),
    requireRecentAdminStepUp(),
    validateBody(RecordPaymentSchema),
    billingPaymentsController.recordPayment
  );
  router.post(
    "/invoices/:invoiceId/refunds",
    requireAdminPermission("platform.billing.refund.request"),
    requireRecentAdminStepUp(),
    validateBody(CreateRefundSchema),
    billingRefundsController.createRefund
  );
  router.get(
    "/invoices/:invoiceId",
    requireAdminPermission("platform.billing.read"),
    billingInvoicesController.detail
  );

  router.patch(
    "/payment-attempts/:attemptId",
    requireAdminPermission("platform.billing.payment.record"),
    requireRecentAdminStepUp(),
    validateBody(UpdatePaymentAttemptSchema),
    billingPaymentsController.updateAttempt
  );
  router.get(
    "/payments",
    requireAdminPermission("platform.billing.read"),
    validateQuery(ListPaymentsQuerySchema),
    billingPaymentsController.list
  );

  router.get(
    "/refunds",
    requireAdminPermission("platform.billing.read"),
    validateQuery(ListRefundsQuerySchema),
    billingRefundsController.list
  );
  router.post(
    "/refunds/:refundId/approve",
    requireAdminPermission("platform.billing.refund.approve"),
    requireRecentAdminStepUp(),
    validateBody(ReviewRefundSchema),
    billingRefundsController.approve
  );
  router.post(
    "/refunds/:refundId/reject",
    requireAdminPermission("platform.billing.refund.approve"),
    requireRecentAdminStepUp(),
    validateBody(ReviewRefundSchema),
    billingRefundsController.reject
  );
  router.post(
    "/refunds/:refundId/execute",
    requireAdminPermission("platform.billing.refund.approve"),
    requireRecentAdminStepUp(),
    validateBody(ExecuteRefundSchema),
    billingRefundsController.execute
  );
  router.get(
    "/refunds/:refundId",
    requireAdminPermission("platform.billing.read"),
    billingRefundsController.detail
  );

  router.get(
    "/reconciliation/events",
    requireAdminPermission("platform.billing.read"),
    validateQuery(ListProviderEventsQuerySchema),
    billingReconciliationController.list
  );
  router.post(
    "/reconciliation/events",
    requireAdminPermission("platform.billing.reconcile"),
    requireRecentAdminStepUp(),
    validateBody(ImportProviderEventSchema),
    billingReconciliationController.importEvent
  );
  router.post(
    "/reconciliation/events/:eventId/match",
    requireAdminPermission("platform.billing.reconcile"),
    requireRecentAdminStepUp(),
    validateBody(ResolveProviderEventSchema),
    billingReconciliationController.resolve
  );
  router.get(
    "/reconciliation/events/:eventId",
    requireAdminPermission("platform.billing.read"),
    billingReconciliationController.detail
  );

  return router;
}
