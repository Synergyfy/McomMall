export interface CapabilityQuotas {
  allowProductListing: boolean;
  allowServiceListing: boolean;
  allowCouponCreation: boolean;
  allowVoucherCreation: boolean;
  allowGiftCardCreation: boolean;
  allowLoyaltyPrograms: boolean;
  allowPromotionalProductImports: boolean;
  allowPromotionalServiceImports: boolean;

  maxProducts: number; // -1 for unlimited
  maxServices: number; // -1 for unlimited
  maxCouponTemplates: number; // -1 for unlimited
  maxVoucherTemplates: number; // -1 for unlimited
  maxGiftCardTemplates: number; // -1 for unlimited
  maxLoyaltyPrograms: number; // -1 for unlimited
  maxPromotionalProductImports: number; // -1 for unlimited
  maxPromotionalServiceImports: number; // -1 for unlimited
  maxImagesPerListing: number; // -1 for unlimited
  featuredListingAllowance: number; // -1 for unlimited
}

export interface CapabilityFeatureFlags {
  priorityInSearch: boolean;
  advancedAnalytics: boolean;
  dedicatedSupport: boolean;
  allowCustomBranding: boolean;
  allowGroupCreation: boolean;
}

export interface CapabilityConfig {
  quotas: CapabilityQuotas;
  featureFlags: CapabilityFeatureFlags;
  /**
   * Dashboard navigation entries hidden for this entitlement. Shared by plan
   * variants and access passes so the frontend only has one rule to apply.
   */
  disabledNavIds?: string[];
  trialDurationDays?: number;
}

// Backwards-compatible aliases
export type TierQuotas = CapabilityQuotas;
export type TierFeatureFlags = CapabilityFeatureFlags;
export type TierConfig = CapabilityConfig;
