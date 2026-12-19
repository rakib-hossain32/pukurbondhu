import type { BillingAdminRefDto } from "./billing-common.dto.js";

export interface BillingPlanPriceDto {
  id: string;
  planId: string;
  currency: string;
  amount: string;
  billingInterval: string;
  effectiveFrom: string;
  createdByAdminId: string | null;
  createdByAdmin: BillingAdminRefDto | null;
  createdAt: string;
}

export interface BillingPlanDto {
  id: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  entitlements: unknown;
  createdAt: string;
  updatedAt: string;
  prices: BillingPlanPriceDto[];
}
