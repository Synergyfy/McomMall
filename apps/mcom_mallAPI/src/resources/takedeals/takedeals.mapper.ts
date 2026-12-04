import {
  TakedealsActionStatus,
  TakedealsApprovalStatus,
  TakedealsCommissionModel,
  TakedealsMerchantStatus,
  TakedealsOfferType,
  TakedealsPublicationStatus,
  TakedealsSourceType,
} from './takedeals.constants';

export interface RawRecord {
  [key: string]: unknown;
}

export function asString(value: unknown): string | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return undefined;
}

export function asNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : undefined;
}

export function asBoolean(value: unknown): boolean | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    if (value.toLowerCase() === 'true') return true;
    if (value.toLowerCase() === 'false') return false;
  }
  return undefined;
}

export function asStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value
    .map((item) => asString(item))
    .filter((item): item is string => Boolean(item));
}

export function asDate(value: unknown): Date | undefined {
  const raw = asString(value);
  if (!raw) return undefined;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function pickRecord(
  source: RawRecord,
  keys: string[],
): Record<string, unknown> | undefined {
  for (const key of keys) {
    const value = source[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  }
  return undefined;
}

export function firstString(
  source: RawRecord,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const value = asString(source[key]);
    if (value !== undefined) return value;
  }
  return undefined;
}

export function firstNumber(
  source: RawRecord,
  keys: string[],
): number | undefined {
  for (const key of keys) {
    const value = asNumber(source[key]);
    if (value !== undefined) return value;
  }
  return undefined;
}

export interface MerchantCommissionRate {
  fixedCommission?: number;
  percentageCommission?: number;
}

export interface MerchantAdCampaignRate {
  countryCode?: string;
  clickRate?: number;
}

export interface MerchantAdCampaign {
  name?: string;
  activeFrom?: string;
  activeTo?: string;
  allowDeeplink?: boolean;
  rates?: MerchantAdCampaignRate[];
}

/**
 * Structured view of the commission data TakeDeals returns on the merchant
 * endpoint. The public API uses flat snake_case fields.
 */
export interface MerchantCommissionInfo {
  averageCommission?: number;
  minimumCommission?: number | number[];
  maximumCommission?: number | number[];
  commissionRates?: MerchantCommissionRate[];
  averageBasketValue?: number;
  averageConfirmationTime?: number;
  averageCancellationRate?: number;
  paymentModels?: string[];
  adCampaigns?: MerchantAdCampaign[];
}

export function mapCommissionInfo(
  raw: RawRecord,
): MerchantCommissionInfo | undefined {
  const minimumCommission =
    asNumber(raw.min_commission) ?? asNumber(raw.minimumCommission);
  const maximumCommission =
    asNumber(raw.max_commission) ?? asNumber(raw.maximumCommission);
  const fixedCommission =
    asNumber(raw.fixed_commission) ?? asNumber(raw.fixedCommission);
  const rateCommission =
    asNumber(raw.rate_commission) ?? asNumber(raw.rateCommission);

  const commissionRates =
    fixedCommission !== undefined || rateCommission !== undefined
      ? [
          {
            fixedCommission,
            percentageCommission: rateCommission,
          },
        ]
      : undefined;

  const info: MerchantCommissionInfo = {
    averageCommission:
      asNumber(raw.avg_commission_rate) ?? asNumber(raw.averageCommission),
    minimumCommission,
    maximumCommission,
    commissionRates,
    averageConfirmationTime:
      asNumber(raw.avg_confirmation_days) ??
      asNumber(raw.averageConfirmationTime),
    averageCancellationRate:
      asNumber(raw.avg_cancellation_rate) ??
      asNumber(raw.averageCancellationRate),
  };

  return Object.values(info).some((value) => value !== undefined)
    ? info
    : undefined;
}

export interface MappedMerchant {
  externalMerchantId: string;
  name: string;
  imageUrl?: string;
  defaultDomain?: string;
  domains?: string[];
  description?: string;
  upstreamCategoryId?: string;
  currencyCode?: string;
  countryCodes?: string[];
  isActive: boolean;
  deeplinkAllowed: boolean;
  commissionMetadata?: MerchantCommissionInfo;
  trackingLink?: string;
  rawPayload: Record<string, unknown>;
  lastSyncedAt: Date;
}

export function mapMerchant(raw: RawRecord): MappedMerchant | null {
  const externalMerchantId = firstString(raw, [
    'uuid',
    'merchant_id',
    'merchantId',
    'id',
  ]);
  if (!externalMerchantId) return null;

  const domain = firstString(raw, ['domain']);
  const extraDomains = asStringArray(raw.extra_domains) ?? [];
  const domains = Array.from(
    new Set(
      [domain, ...extraDomains].filter((item): item is string => Boolean(item)),
    ),
  );

  return {
    externalMerchantId,
    name:
      firstString(raw, ['name', 'merchant_name', 'merchantName']) ||
      `Merchant ${externalMerchantId}`,
    imageUrl: firstString(raw, ['image', 'image_url', 'imageUrl']),
    defaultDomain: domain,
    domains: domains.length ? domains : undefined,
    description: firstString(raw, ['description']),
    upstreamCategoryId: firstString(raw, ['level_from', 'levelFrom']),
    currencyCode: firstString(raw, ['currency_id', 'currencyId', 'currency']),
    countryCodes: asStringArray(raw.countries),
    isActive:
      (firstString(raw, ['status']) ?? 'active').toLowerCase() === 'active',
    deeplinkAllowed: true,
    commissionMetadata: mapCommissionInfo(raw),
    trackingLink: firstString(raw, ['tracking_link', 'trackingLink']),
    rawPayload: raw,
    lastSyncedAt: new Date(),
  };
}

export interface MappedCoupon {
  externalCouponId: string;
  externalMerchantId?: string;
  name: string;
  code?: string;
  description?: string;
  imageUrl?: string;
  trackingLink?: string;
  startDate?: Date;
  endDate?: Date;
  isActive: boolean;
  languageCodes?: string[];
  countryCodes?: string[];
  upstreamCategoryIds?: string[];
  rawPayload: Record<string, unknown>;
  lastSyncedAt: Date;
}

function translationDescription(raw: RawRecord): string | undefined {
  const translations = raw.translations;
  if (!translations || typeof translations !== 'object') return undefined;
  const originalLanguage =
    firstString(raw, ['original_language', 'originalLanguage']) ?? 'en';
  const map = translations as Record<string, unknown>;
  const preferred = map[originalLanguage] ?? map.en;
  if (!preferred || typeof preferred !== 'object') return undefined;
  const record = preferred as Record<string, unknown>;
  return (
    firstString(record, ['description', 'user_value', 'userValue']) || undefined
  );
}

export function mapCoupon(raw: RawRecord): MappedCoupon | null {
  const externalCouponId = firstString(raw, [
    'uuid',
    'coupon_id',
    'couponId',
    'id',
  ]);
  if (!externalCouponId) return null;

  const translations = raw.translations;
  const languageCodes =
    translations && typeof translations === 'object'
      ? Object.keys(translations as Record<string, unknown>)
      : undefined;
  const originalLanguage = firstString(raw, [
    'original_language',
    'originalLanguage',
  ]);

  return {
    externalCouponId,
    externalMerchantId: firstString(raw, ['merchant_id', 'merchantId']),
    name:
      firstString(raw, ['name', 'title', 'coupon_name']) ||
      `Coupon ${externalCouponId}`,
    code: firstString(raw, ['code', 'promocode']),
    description:
      firstString(raw, ['description']) ?? translationDescription(raw),
    imageUrl: firstString(raw, [
      'merchant_image_url',
      'merchantImageUrl',
      'image',
    ]),
    trackingLink: firstString(raw, ['tracking_url', 'trackingUrl']),
    startDate: asDate(raw.start_time ?? raw.startDate),
    endDate: asDate(raw.end_time ?? raw.endDate),
    isActive: asBoolean(raw.is_active) ?? true,
    languageCodes: Array.from(
      new Set(
        [originalLanguage, ...(languageCodes ?? [])].filter(
          (item): item is string => Boolean(item),
        ),
      ),
    ),
    countryCodes: asStringArray(raw.countries),
    upstreamCategoryIds: asStringArray([
      raw.coupon_category_id,
      raw.value_category_id,
    ]),
    rawPayload: raw,
    lastSyncedAt: new Date(),
  };
}

export function mapActionStatus(value: unknown): TakedealsActionStatus {
  const status = (asString(value) || '').toUpperCase();
  if (status === 'APPROVED' || status === 'CONFIRMED') return 'CONFIRMED';
  if (
    status === 'DECLINED' ||
    status === 'CANCELED' ||
    status === 'CANCELLED'
  ) {
    return 'CANCELED';
  }
  if (status === 'SETTLED' || status === 'PAID') return 'SETTLED';
  return 'PENDING';
}

export function mapAction(raw: RawRecord) {
  const actionId = firstString(raw, ['uuid', 'action_id', 'actionId', 'id']);
  if (!actionId) return null;

  const subIds = asStringArray(raw.sub_ids);

  return {
    actionId,
    actionNumericId: firstString(raw, ['action_numeric_id', 'actionNumericId']),
    status: mapActionStatus(raw.status),
    type: firstString(raw, ['type']),
    merchantId: firstString(raw, ['merchant_id', 'merchantId']),
    adspaceId: firstString(raw, ['source_id', 'sourceId']),
    programId: firstString(raw, ['source_id', 'sourceId']),
    couponId: firstString(raw, ['coupon_id', 'couponId']),
    subId: subIds?.[0] ?? firstString(raw, ['sub_id', 'subId']),
    orderAmount: firstString(raw, ['order_amount', 'orderAmount']),
    publisherRevenue: firstString(raw, [
      'publisher_revenue',
      'publisherRevenue',
    ]),
    currencyCode: firstString(raw, [
      'revenue_currency',
      'revenueCurrency',
      'order_currency',
      'orderCurrency',
    ]),
    advertiserPaid:
      asBoolean(raw.advertiser_paid) ?? asBoolean(raw.advertiserPaid),
    orderDate: asDate(raw.action_date ?? raw.actionDate),
    clickId: firstString(raw, ['click_id', 'clickId']),
    sourceCreatedAt: asDate(raw.created_at ?? raw.createdAt),
    sourceUpdatedAt: asDate(raw.updated_at ?? raw.updatedAt),
    rawPayload: raw,
  };
}

export function mapClickReport(raw: RawRecord) {
  const date = firstString(raw, ['date']);
  if (!date) return null;

  const adspaceId = firstString(raw, ['adspaceId']);
  const merchantId = firstString(raw, ['merchantId']);
  const couponId = firstString(raw, ['couponId']);
  const subId = firstString(raw, ['subId']);

  return {
    reportKey: [date, adspaceId, merchantId, couponId, subId]
      .map((part) => part ?? '')
      .join('|'),
    date,
    adspaceId,
    merchantId,
    merchantName: firstString(raw, ['merchantName']),
    couponId,
    subId,
    count: firstNumber(raw, ['count']) ?? 0,
    sourceUpdatedAt: asDate(raw.updatedAt),
    rawPayload: raw,
  };
}

export function isSafeHttpUrl(value: unknown): value is string {
  const raw = asString(value);
  if (!raw) return false;
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * TakeDeals does not expose a per-link earning model on resolve_link. The
 * field is kept for parity with the TakeDeals offer model and is only written
 * when a model is explicitly pinned.
 */
export function applyCommissionModel(
  trackingUrl: string,
  model?: TakedealsCommissionModel | null,
): string {
  if (!model || model === 'auto' || !isSafeHttpUrl(trackingUrl)) {
    return trackingUrl;
  }
  try {
    const url = new URL(trackingUrl);
    url.searchParams.set('model', model);
    return url.toString();
  } catch {
    return trackingUrl;
  }
}

export function isApprovalStatus(
  value: unknown,
): value is TakedealsApprovalStatus {
  return value === 'pending' || value === 'approved' || value === 'rejected';
}

export function isPublicationStatus(
  value: unknown,
): value is TakedealsPublicationStatus {
  return (
    value === 'unpublished' ||
    value === 'published' ||
    value === 'paused' ||
    value === 'expired' ||
    value === 'withdrawn'
  );
}

export function isMerchantStatus(
  value: unknown,
): value is TakedealsMerchantStatus {
  return (
    value === 'not_reviewed' ||
    value === 'accepted' ||
    value === 'rejected' ||
    value === 'inactive'
  );
}

export function isSourceType(value: unknown): value is TakedealsSourceType {
  return value === 'coupon' || value === 'product_url' || value === 'merchant';
}

export function isOfferType(value: unknown): value is TakedealsOfferType {
  return (
    value === 'product' ||
    value === 'service' ||
    value === 'coupon' ||
    value === 'deal'
  );
}
