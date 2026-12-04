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
  featuredListingAllowance: number;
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
    featuredListingAllowance: 0,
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

export function formatAccessPassPrice(plan: AccessPassPlan): string {
  const amount = Number(plan.price);
  if (!amount) return 'Free';
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: plan.currency || 'GBP',
  }).format(amount);
}
