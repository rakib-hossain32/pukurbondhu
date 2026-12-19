export interface AdminSubscriptionDto {
  id: string;
  farmId: string;
  plan: string;
  status: string;
  startAt: Date;
  endAt: Date | null;
  storeProvider: string | null;
  autoRenew: boolean;
  monthlyPriceBdt?: number;
  currency?: string;
  updatedByAdminId: string | null;
  updatedAt: Date;
  farm?: {
    id: string;
    nameBn: string;
    nameEn: string;
    districtBn: string;
  };
}

export interface SubscriptionEventDto {
  id: string;
  subscriptionId: string;
  farmId: string;
  eventType: string;
  fromPlan: string | null;
  toPlan: string | null;
  fromStatus: string | null;
  toStatus: string | null;
  fromAmount?: string | null;
  toAmount?: string | null;
  currency?: string | null;
  reason: string;
  metadata: unknown;
  actorAdmin: { id: string; displayName: string } | null;
  createdAt: Date;
}

export interface SubscriptionBillingSummaryDto {
  invoiceCount: number;
  openInvoiceCount: number;
  outstandingAmount: string;
  collectedGross: string;
  refundedExecuted: string;
  netCollected: string;
  currency: string;
}

export interface SubscriptionPlanSummaryDto {
  id: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  entitlements: unknown;
}

export interface AdminSubscriptionDetailDto {
  subscription: AdminSubscriptionDto;
  farm: {
    id: string;
    nameBn: string;
    nameEn: string;
    districtBn: string;
    currency: string;
    status: string;
    ownerUserId: string;
  };
  planCatalog: SubscriptionPlanSummaryDto | null;
  history: SubscriptionEventDto[];
  billingSummary?: SubscriptionBillingSummaryDto;
}
