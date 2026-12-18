export interface AdminSubscriptionDto {
  id: string;
  farmId: string;
  plan: string;
  status: string;
  startAt: Date;
  endAt: Date | null;
  storeProvider: string | null;
  autoRenew: boolean;
  monthlyPriceBdt: number;
  updatedByAdminId: string | null;
  updatedAt: Date;
  farm?: {
    id: string;
    nameBn: string;
    nameEn: string;
    districtBn: string;
  };
}
