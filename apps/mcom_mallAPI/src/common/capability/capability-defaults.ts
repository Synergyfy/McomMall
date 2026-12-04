import {
  CapabilityConfig,
  CapabilityFeatureFlags,
  CapabilityQuotas,
} from '../../resources/capability/interfaces/capability-config.interface';

/**
 * Canonical defaults for every capability key.
 *
 * New capabilities (vouchers, promotional imports) default to off so an
 * existing plan or access-pass snapshot never gains a capability it was not
 * explicitly sold. Coupon / gift-card / loyalty toggles are inferred from
 * their legacy quota when they are missing (see normalizeCapabilityQuotas).
 */
export const DEFAULT_CAPABILITY_QUOTAS: CapabilityQuotas = {
  allowProductListing: true,
  allowServiceListing: true,
  allowCouponCreation: false,
  allowVoucherCreation: false,
  allowGiftCardCreation: false,
  allowLoyaltyPrograms: false,
  allowPromotionalProductImports: false,
  allowPromotionalServiceImports: false,

  maxProducts: 5,
  maxServices: 5,
  maxCouponTemplates: 0,
  maxVoucherTemplates: 0,
  maxGiftCardTemplates: 0,
  maxLoyaltyPrograms: 0,
  maxPromotionalProductImports: 0,
  maxPromotionalServiceImports: 0,
  maxImagesPerListing: 3,
  featuredListingAllowance: 0,
};

export const DEFAULT_CAPABILITY_FEATURE_FLAGS: CapabilityFeatureFlags = {
  priorityInSearch: false,
  advancedAnalytics: false,
  dedicatedSupport: false,
  allowCustomBranding: false,
  allowGroupCreation: false,
};

export const DEFAULT_CAPABILITY_CONFIGURATION: CapabilityConfig = {
  quotas: DEFAULT_CAPABILITY_QUOTAS,
  featureFlags: DEFAULT_CAPABILITY_FEATURE_FLAGS,
  disabledNavIds: [],
};

/**
 * Used when a user has no active membership, grant or trial. Every resource is
 * disabled so recompute locks all of their rows without deleting anything.
 */
export const NO_ENTITLEMENT_CAPABILITY_CONFIGURATION: CapabilityConfig = {
  quotas: {
    ...DEFAULT_CAPABILITY_QUOTAS,
    allowProductListing: false,
    allowServiceListing: false,
    allowCouponCreation: false,
    allowVoucherCreation: false,
    allowGiftCardCreation: false,
    allowLoyaltyPrograms: false,
    allowPromotionalProductImports: false,
    allowPromotionalServiceImports: false,
  },
  featureFlags: { ...DEFAULT_CAPABILITY_FEATURE_FLAGS },
  disabledNavIds: [],
};

type QuotaInput = Partial<CapabilityQuotas> | Record<string, unknown> | null;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {};
}

function normalizeNumber(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(-1, Math.trunc(parsed));
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * A legacy config with maxCouponTemplates > 0 (or -1) implicitly allowed
 * coupons. Treat a missing toggle as "on" only when the quota is positive;
 * a missing toggle with a zero quota stays off.
 */
function inferToggleFromLimit(
  raw: Record<string, unknown>,
  key: string,
  limit: number,
): boolean {
  if (typeof raw[key] === 'boolean') return raw[key] as boolean;
  return limit === -1 || limit > 0;
}

export function normalizeCapabilityQuotas(input?: QuotaInput): CapabilityQuotas {
  const raw = asRecord(input);

  const maxProducts = normalizeNumber(raw.maxProducts, DEFAULT_CAPABILITY_QUOTAS.maxProducts);
  const maxServices = normalizeNumber(raw.maxServices, DEFAULT_CAPABILITY_QUOTAS.maxServices);
  const maxCouponTemplates = normalizeNumber(
    raw.maxCouponTemplates,
    DEFAULT_CAPABILITY_QUOTAS.maxCouponTemplates,
  );
  const maxVoucherTemplates = normalizeNumber(
    raw.maxVoucherTemplates,
    DEFAULT_CAPABILITY_QUOTAS.maxVoucherTemplates,
  );
  const maxGiftCardTemplates = normalizeNumber(
    raw.maxGiftCardTemplates,
    DEFAULT_CAPABILITY_QUOTAS.maxGiftCardTemplates,
  );
  const maxLoyaltyPrograms = normalizeNumber(
    raw.maxLoyaltyPrograms,
    DEFAULT_CAPABILITY_QUOTAS.maxLoyaltyPrograms,
  );
  const maxPromotionalProductImports = normalizeNumber(
    raw.maxPromotionalProductImports,
    DEFAULT_CAPABILITY_QUOTAS.maxPromotionalProductImports,
  );
  const maxPromotionalServiceImports = normalizeNumber(
    raw.maxPromotionalServiceImports,
    DEFAULT_CAPABILITY_QUOTAS.maxPromotionalServiceImports,
  );

  return {
    allowProductListing: normalizeBoolean(
      raw.allowProductListing,
      DEFAULT_CAPABILITY_QUOTAS.allowProductListing,
    ),
    allowServiceListing: normalizeBoolean(
      raw.allowServiceListing,
      DEFAULT_CAPABILITY_QUOTAS.allowServiceListing,
    ),
    allowCouponCreation: inferToggleFromLimit(
      raw,
      'allowCouponCreation',
      maxCouponTemplates,
    ),
    allowVoucherCreation: inferToggleFromLimit(
      raw,
      'allowVoucherCreation',
      maxVoucherTemplates,
    ),
    allowGiftCardCreation: inferToggleFromLimit(
      raw,
      'allowGiftCardCreation',
      maxGiftCardTemplates,
    ),
    allowLoyaltyPrograms: inferToggleFromLimit(
      raw,
      'allowLoyaltyPrograms',
      maxLoyaltyPrograms,
    ),
    allowPromotionalProductImports: inferToggleFromLimit(
      raw,
      'allowPromotionalProductImports',
      maxPromotionalProductImports,
    ),
    allowPromotionalServiceImports: inferToggleFromLimit(
      raw,
      'allowPromotionalServiceImports',
      maxPromotionalServiceImports,
    ),

    maxProducts,
    maxServices,
    maxCouponTemplates,
    maxVoucherTemplates,
    maxGiftCardTemplates,
    maxLoyaltyPrograms,
    maxPromotionalProductImports,
    maxPromotionalServiceImports,
    maxImagesPerListing: normalizeNumber(
      raw.maxImagesPerListing,
      DEFAULT_CAPABILITY_QUOTAS.maxImagesPerListing,
    ),
    featuredListingAllowance: normalizeNumber(
      raw.featuredListingAllowance,
      DEFAULT_CAPABILITY_QUOTAS.featuredListingAllowance,
    ),
  };
}

export function normalizeCapabilityFeatureFlags(
  input?: Partial<CapabilityFeatureFlags> | Record<string, unknown> | null,
): CapabilityFeatureFlags {
  const raw = asRecord(input);
  return {
    priorityInSearch: normalizeBoolean(
      raw.priorityInSearch,
      DEFAULT_CAPABILITY_FEATURE_FLAGS.priorityInSearch,
    ),
    advancedAnalytics: normalizeBoolean(
      raw.advancedAnalytics,
      DEFAULT_CAPABILITY_FEATURE_FLAGS.advancedAnalytics,
    ),
    dedicatedSupport: normalizeBoolean(
      raw.dedicatedSupport,
      DEFAULT_CAPABILITY_FEATURE_FLAGS.dedicatedSupport,
    ),
    allowCustomBranding: normalizeBoolean(
      raw.allowCustomBranding,
      DEFAULT_CAPABILITY_FEATURE_FLAGS.allowCustomBranding,
    ),
    allowGroupCreation: normalizeBoolean(
      raw.allowGroupCreation,
      DEFAULT_CAPABILITY_FEATURE_FLAGS.allowGroupCreation,
    ),
  };
}

/**
 * Single normalizer for plan variants, access-pass plans and access-pass
 * grant snapshots. It is intentionally tolerant: unknown keys are dropped and
 * every known key gets a deterministic value.
 */
export function normalizeCapabilityConfiguration(
  input?: Partial<CapabilityConfig> | Record<string, unknown> | null,
): CapabilityConfig {
  const raw = asRecord(input);
  const disabledNavIds = Array.isArray(raw.disabledNavIds)
    ? raw.disabledNavIds.filter((id): id is string => typeof id === 'string')
    : [];
  const trialDurationDays =
    typeof raw.trialDurationDays === 'number' &&
    Number.isFinite(raw.trialDurationDays)
      ? raw.trialDurationDays
      : undefined;

  return {
    quotas: normalizeCapabilityQuotas(raw.quotas as QuotaInput),
    featureFlags: normalizeCapabilityFeatureFlags(
      raw.featureFlags as Record<string, unknown>,
    ),
    disabledNavIds,
    ...(trialDurationDays !== undefined ? { trialDurationDays } : {}),
  };
}
