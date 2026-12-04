/**
 * Canonical capability schema for MCOM Mall.
 *
 * These are the only quota keys and feature flags the entitlement resolver
 * understands. Plan variants, access-pass plans and the admin editors all
 * validate against this single source so the catalogue can never drift from
 * what the write paths enforce.
 */
export const CAPABILITY_QUOTA_SCHEMA = {
  allowProductListing: {
    type: 'boolean',
    description: 'Whether product listings are allowed',
  },
  allowServiceListing: {
    type: 'boolean',
    description: 'Whether service listings are allowed',
  },
  allowCouponCreation: {
    type: 'boolean',
    description: 'Whether coupon campaigns and coupon products can be created',
  },
  allowVoucherCreation: {
    type: 'boolean',
    description: 'Whether voucher products can be created',
  },
  allowGiftCardCreation: {
    type: 'boolean',
    description: 'Whether gift card templates can be created',
  },
  allowLoyaltyPrograms: {
    type: 'boolean',
    description: 'Whether loyalty programmes can be created',
  },
  allowPromotionalProductImports: {
    type: 'boolean',
    description: 'Whether promotional products can be imported',
  },
  allowPromotionalServiceImports: {
    type: 'boolean',
    description: 'Whether promotional services can be imported',
  },
  maxProducts: {
    type: 'number',
    description: 'Maximum products allowed (-1 for unlimited)',
  },
  maxServices: {
    type: 'number',
    description: 'Maximum services allowed (-1 for unlimited)',
  },
  maxCouponTemplates: {
    type: 'number',
    description: 'Maximum coupons allowed (-1 for unlimited)',
  },
  maxVoucherTemplates: {
    type: 'number',
    description: 'Maximum voucher products allowed (-1 for unlimited)',
  },
  maxGiftCardTemplates: {
    type: 'number',
    description: 'Maximum gift card templates allowed (-1 for unlimited)',
  },
  maxLoyaltyPrograms: {
    type: 'number',
    description: 'Maximum loyalty programs allowed (-1 for unlimited)',
  },
  maxPromotionalProductImports: {
    type: 'number',
    description: 'Maximum imported promotional products allowed (-1 for unlimited)',
  },
  maxPromotionalServiceImports: {
    type: 'number',
    description: 'Maximum imported promotional services allowed (-1 for unlimited)',
  },
  maxImagesPerListing: {
    type: 'number',
    description: 'Maximum images allowed per listing (-1 for unlimited)',
  },
  featuredListingAllowance: {
    type: 'number',
    description: 'Number of active featured listing slots (-1 for unlimited)',
  },
} as const;

export const CAPABILITY_FEATURE_FLAG_SCHEMA = {
  priorityInSearch: {
    type: 'boolean',
    description: 'Priority placement in search results',
  },
  advancedAnalytics: {
    type: 'boolean',
    description: 'Access to advanced analytics CRM',
  },
  dedicatedSupport: {
    type: 'boolean',
    description: 'Access to dedicated account support',
  },
  allowCustomBranding: {
    type: 'boolean',
    description: 'Custom branding and storefront styling',
  },
  allowGroupCreation: {
    type: 'boolean',
    description: 'Group creation and circle automations',
  },
} as const;

export const CAPABILITY_QUOTA_KEYS = Object.keys(CAPABILITY_QUOTA_SCHEMA);
export const CAPABILITY_FEATURE_FLAG_KEYS = Object.keys(
  CAPABILITY_FEATURE_FLAG_SCHEMA,
);

/** Shape returned by `GET /access-passes/schema` and `/system/plans/schema`. */
export const CAPABILITY_SCHEMA = {
  quotas: CAPABILITY_QUOTA_SCHEMA,
  featureFlags: CAPABILITY_FEATURE_FLAG_SCHEMA,
  disabledNavIds: {
    type: 'array',
    description: 'Dashboard navigation ids hidden for this entitlement',
  },
} as const;
