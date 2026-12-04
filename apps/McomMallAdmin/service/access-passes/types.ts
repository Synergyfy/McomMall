export interface AccessPassQuotas {
  allowProductListing: boolean;
  allowServiceListing: boolean;
  allowCouponCreation: boolean;
  allowVoucherCreation: boolean;
  allowGiftCardCreation: boolean;
  allowLoyaltyPrograms: boolean;
  allowPromotionalProductImports: boolean;
  allowPromotionalServiceImports: boolean;
  maxProducts: number;
  maxServices: number;
  maxGiftCardTemplates: number;
  maxCouponTemplates: number;
  maxVoucherTemplates: number;
  maxLoyaltyPrograms: number;
  maxPromotionalProductImports: number;
  maxPromotionalServiceImports: number;
  maxImagesPerListing: number;
}

export interface AccessPassFeatureFlags {
  priorityInSearch: boolean;
  advancedAnalytics: boolean;
  dedicatedSupport: boolean;
  allowCustomBranding: boolean;
  allowGroupCreation: boolean;
}

export interface AccessPassConfiguration {
  quotas: AccessPassQuotas;
  featureFlags: AccessPassFeatureFlags;
  disabledNavIds?: string[];
}

export interface AccessPassPlan {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  currency: string;
  durationDays: number;
  features: string[] | null;
  configuration: AccessPassConfiguration;
  isActive: boolean;
  purchaseEnabled: boolean;
  codeRedemptionEnabled: boolean;
  visibility: 'public' | 'hidden';
  isSnapshot: boolean;
  externalPlanId: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateAccessPassPlanInput {
  name: string;
  slug: string;
  description?: string;
  price: number;
  currency?: string;
  durationDays: number;
  features?: string[];
  configuration: AccessPassConfiguration;
  isActive?: boolean;
  purchaseEnabled?: boolean;
  codeRedemptionEnabled?: boolean;
  visibility?: 'public' | 'hidden';
  externalPlanId?: string | null;
}

export interface UpdateAccessPassPlanInput
  extends Partial<CreateAccessPassPlanInput> {}

export const DEFAULT_ACCESS_PASS_CONFIGURATION: AccessPassConfiguration = {
  quotas: {
    allowProductListing: true,
    allowServiceListing: true,
    allowCouponCreation: true,
    allowVoucherCreation: false,
    allowGiftCardCreation: true,
    allowLoyaltyPrograms: false,
    allowPromotionalProductImports: false,
    allowPromotionalServiceImports: false,
    maxProducts: 5,
    maxServices: 5,
    maxGiftCardTemplates: 1,
    maxCouponTemplates: 1,
    maxVoucherTemplates: 0,
    maxLoyaltyPrograms: 0,
    maxPromotionalProductImports: 0,
    maxPromotionalServiceImports: 0,
    maxImagesPerListing: 3,
  },
  featureFlags: {
    priorityInSearch: false,
    advancedAnalytics: false,
    dedicatedSupport: false,
    allowCustomBranding: false,
    allowGroupCreation: false,
  },
  disabledNavIds: [],
};

export type AccessPassGrantStatus = 'active' | 'expired' | 'revoked';
export type AccessPassSource = 'purchase' | 'code' | 'admin' | 'central';

export interface AccessPassGrantUser {
  id: string;
  firstName: string;
  lastName: string;
  fullName?: string | null;
  email: string;
  phoneNumber?: string | null;
  profilePictureUrl?: string | null;
}

export interface AccessPassGrant {
  id: string;
  userId: string;
  user: AccessPassGrantUser | null;
  planId: string | null;
  planName: string;
  source: AccessPassSource;
  status: AccessPassGrantStatus;
  startsAt: string;
  expiresAt: string;
  durationDays: number;
  features: string[] | null;
  price: number;
  currency: string;
  transactionId: string | null;
  paymentProvider: string | null;
  revokedAt: string | null;
  created_at: string;
}

export interface AccessPassGrantListResponse {
  data: AccessPassGrant[];
  total: number;
  page: number;
  limit: number;
}

export interface GetAccessPassGrantsParams {
  status?: AccessPassGrantStatus;
  source?: AccessPassSource;
  planId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface AccessPassStats {
  plans: {
    total: number;
    active: number;
  };
  grants: {
    total: number;
    active: number;
    expired: number;
    revoked: number;
    expiringInSevenDays: number;
    revenue: number;
    currency: string;
  };
}

export function formatAccessPassPrice(plan: AccessPassPlan): string {
  const amount = Number(plan.price);
  if (!amount) return 'Free';
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: plan.currency || 'GBP',
  }).format(amount);
}
