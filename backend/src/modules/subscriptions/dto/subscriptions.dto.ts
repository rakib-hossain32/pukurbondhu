export interface FarmSubscriptionDto {
  id: string;
  plan: string;
  status: string;
  startAt: Date;
  endAt: Date | null;
  storeProvider: string | null;
  autoRenew: boolean;
  monthlyPriceBdt: number;
}
