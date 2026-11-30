export interface CapabilityQuotas {
  allowProductListing: boolean;
  allowServiceListing: boolean;
  maxProducts: number; // -1 for unlimited
  maxServices: number; // -1 for unlimited
  maxGiftCardTemplates: number; // -1 for unlimited
  maxCouponTemplates: number; // -1 for unlimited
  maxLoyaltyPrograms: number; // -1 for unlimited
  maxImagesPerListing: number;
  featuredListingAllowance: number;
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
