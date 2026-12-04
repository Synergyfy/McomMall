export type AdminSubscriptionStatus =
  | 'active'
  | 'expired'
  | 'cancelled'
  | 'past_due';

export type AdminSubscriptionPlanType = 'monthly' | 'quarterly' | 'annual';

export interface AdminSubscriptionUser {
  id: string;
  name: string;
  email: string;
  phoneNumber?: string | null;
  profilePictureUrl?: string | null;
}

export interface AdminSubscription {
  id: string;
  userId: string | null;
  user: AdminSubscriptionUser | null;
  planName: string | null;
  planSlug: string | null;
  tierName: string | null;
  variantLabel: string | null;
  planType: AdminSubscriptionPlanType;
  isTrial: boolean;
  isActive: boolean;
  autoRenew: boolean;
  renewalStatus: string;
  status: AdminSubscriptionStatus;
  startDate: string | null;
  expiresAt: string | null;
  nextChargeAt: string | null;
  amount: number | null;
  currency: string;
  paymentMethod: string | null;
  paymentStatus: string | null;
  transactionId: string | null;
  created_at: string;
}

export interface AdminSubscriptionStats {
  total: number;
  active: number;
  expiringInSevenDays: number;
  cancelled: number;
  trials: number;
  revenue: number;
  currency: string;
}

export interface AdminSubscriptionListResponse {
  data: AdminSubscription[];
  total: number;
  page: number;
  limit: number;
  stats: AdminSubscriptionStats;
}

export interface GetAdminSubscriptionsParams {
  search?: string;
  status?: AdminSubscriptionStatus;
  page?: number;
  limit?: number;
}
