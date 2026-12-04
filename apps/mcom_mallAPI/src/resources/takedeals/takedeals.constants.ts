export const TAKEDEALS_PROVIDER = 'takedeals';

export const TAKEDEALS_APPROVAL_STATUSES = [
  'pending',
  'approved',
  'rejected',
] as const;
export type TakedealsApprovalStatus =
  (typeof TAKEDEALS_APPROVAL_STATUSES)[number];

export const TAKEDEALS_PUBLICATION_STATUSES = [
  'unpublished',
  'published',
  'paused',
  'expired',
  'withdrawn',
] as const;
export type TakedealsPublicationStatus =
  (typeof TAKEDEALS_PUBLICATION_STATUSES)[number];

export const TAKEDEALS_MERCHANT_STATUSES = [
  'not_reviewed',
  'accepted',
  'rejected',
  'inactive',
] as const;
export type TakedealsMerchantStatus =
  (typeof TAKEDEALS_MERCHANT_STATUSES)[number];

export const TAKEDEALS_SOURCE_TYPES = [
  'coupon',
  'product_url',
  'merchant',
] as const;
export type TakedealsSourceType = (typeof TAKEDEALS_SOURCE_TYPES)[number];

/**
 * How an admin-chosen offer promotes the merchant. `whole_merchant` sends the
 * customer to the merchant's main destination; `specific_destination` sends
 * them to a selected product, service, subscription, event, deal or other page.
 */
export const TAKEDEALS_PROMOTION_METHODS = [
  'whole_merchant',
  'specific_destination',
] as const;
export type TakedealsPromotionMethod =
  (typeof TAKEDEALS_PROMOTION_METHODS)[number];

/**
 * `public` offers appear on the storefront /deals page. `plan_only` offers are
 * only returned to signed-in businesses whose effective plan variant is in
 * the offer's allowed list.
 */
export const TAKEDEALS_VISIBILITIES = ['public', 'plan_only'] as const;
export type TakedealsVisibility = (typeof TAKEDEALS_VISIBILITIES)[number];

export const TAKEDEALS_CURRENCIES = ['GBP'] as const;
export type TakedealsCurrency = (typeof TAKEDEALS_CURRENCIES)[number];

export const TAKEDEALS_OFFER_TYPES = [
  'product',
  'service',
  'coupon',
  'deal',
] as const;
export type TakedealsOfferType = (typeof TAKEDEALS_OFFER_TYPES)[number];

export const TAKEDEALS_SYNC_TYPES = [
  'merchants',
  'coupons',
  'reports',
  'all',
] as const;
export type TakedealsSyncType = (typeof TAKEDEALS_SYNC_TYPES)[number];

export const TAKEDEALS_ACTION_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'CANCELED',
  'SETTLED',
] as const;
export type TakedealsActionStatus = (typeof TAKEDEALS_ACTION_STATUSES)[number];

/**
 * TakeDeals lets a tracking link pin its monetization model. `auto` leaves the
 * choice to TakeDeals; `CPA`/`CPC` force pay-per-action or pay-per-click so the
 * admin knows which earning model the published offer will use.
 */
export const TAKEDEALS_COMMISSION_MODELS = ['auto', 'CPA', 'CPC'] as const;
export type TakedealsCommissionModel =
  (typeof TAKEDEALS_COMMISSION_MODELS)[number];

export const TAKEDEALS_SUBID_PREFIX = 'mm_';
export const TAKEDEALS_SUBID_MAX_LENGTH = 30;

/**
 * Shared publication gate. Audience is deliberately omitted here so public
 * and plan-only queries can add their own visibility rule.
 */
const TAKEDEALS_BASE_PUBLISHABLE_SQL = `
  offer."approvalStatus" = 'approved'
  AND offer."publicationStatus" = 'published'
  AND offer."adminDisabled" = false
  AND offer."upstreamActive" = true
  AND (offer."startDate" IS NULL OR offer."startDate" <= NOW())
  AND (offer."endDate" IS NULL OR offer."endDate" >= NOW())
  AND offer."resolvedTrackingUrl" IS NOT NULL
`;

/**
 * Only approved + published + upstream-active + in-date public offers with a
 * resolved tracking link may be shown on the storefront. Plan-only offers are
 * excluded here and can only be reached through the authenticated business
 * endpoints.
 */
export const TAKEDEALS_PUBLISHABLE_SQL = `(
  ${TAKEDEALS_BASE_PUBLISHABLE_SQL}
  AND offer."visibility" = 'public'
)`;

/** Same publication gate, restricted to business-only plan offers. */
export const TAKEDEALS_PLAN_ONLY_PUBLISHABLE_SQL = `(
  ${TAKEDEALS_BASE_PUBLISHABLE_SQL}
  AND offer."visibility" = 'plan_only'
)`;

export const TAKEDEALS_SOURCE_LABELS: Record<string, string> = {
  local_business: 'Local Business',
  national_brand: 'National Brand',
  affiliate_offer: 'Affiliate Offer',
  coupon_deal: 'Coupon / Deal',
  partner_offer: 'Partner Offer',
};

export const TAKEDEALS_AFFILIATE_DISCLOSURE =
  'MCOM Mall may earn a commission if you make a qualifying purchase through ' +
  'this link. Your purchase is completed with the external merchant and is ' +
  'subject to that merchant\u2019s terms.';
