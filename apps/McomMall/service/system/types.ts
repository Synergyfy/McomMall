export type CapabilityResourceKey =
  | 'products'
  | 'services'
  | 'coupons'
  | 'vouchers'
  | 'giftCards'
  | 'loyaltyPrograms'
  | 'promotionalProductImports'
  | 'promotionalServiceImports';

export interface QuotaUsage {
  allowed: boolean;
  used: number;
  locked: number;
  total: number;
  limit: number;
  remaining: number;
  unlimited: boolean;
  canCreate: boolean;
}

export interface CapabilityUsageResources
  extends Record<CapabilityResourceKey, QuotaUsage> {
  featuredListings: QuotaUsage;
  imagesPerListing: {
    limit: number;
    unlimited: boolean;
  };
}

export interface CapabilityUsageResponse {
  hasAccess: boolean;
  source: 'membership' | 'access_pass' | 'none';
  planName: string | null;
  expiresAt: string | null;
  daysRemaining: number | null;
  disabledNavIds: string[];
  resources?: CapabilityUsageResources;
  features?: Record<string, boolean>;
  quotas?: Record<string, unknown>;
  message?: string;
}
