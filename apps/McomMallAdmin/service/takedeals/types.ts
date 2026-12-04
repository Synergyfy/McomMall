export type TakedealsApprovalStatus = 'pending' | 'approved' | 'rejected';
export type TakedealsPublicationStatus =
  | 'unpublished'
  | 'published'
  | 'paused'
  | 'expired'
  | 'withdrawn';
export type TakedealsMerchantStatus =
  | 'not_reviewed'
  | 'accepted'
  | 'rejected'
  | 'inactive';
export type TakedealsSourceType = 'coupon' | 'product_url' | 'merchant';
export type TakedealsPromotionMethod =
  | 'whole_merchant'
  | 'specific_destination';
export type TakedealsOfferType = 'product' | 'service' | 'coupon' | 'deal';
export type TakedealsVisibility = 'public' | 'plan_only';
export type TakedealsSyncType = 'merchants' | 'coupons' | 'reports' | 'all';
/** `auto` lets TakeDeals choose; CPA/CPC pin the earning model. */
export type TakedealsCommissionModel = 'auto' | 'CPA' | 'CPC';

export interface TakedealsSyncRun {
  id: string;
  type: string;
  status: 'running' | 'success' | 'failed';
  startedAt: string;
  finishedAt?: string | null;
  itemsReceived: number;
  itemsCreated: number;
  itemsUpdated: number;
  itemsFailed: number;
  errorMessage?: string | null;
}

export interface TakedealsOverview {
  connection: {
    platformConfigured: boolean;
    accountConfigured: boolean;
    dedicatedAccountKey: boolean;
    sourceConfigured: boolean;
    baseUrl: string;
    syncEnabled: boolean;
    syncing: boolean;
    activeSyncType: TakedealsSyncType | null;
  };
  lastSuccessfulSync?: string | null;
  recentSyncRuns: TakedealsSyncRun[];
  counts: {
    merchants: number;
    activeMerchants: number;
    acceptedMerchants: number;
    coupons: number;
    activeCoupons: number;
    offers: number;
    pendingOffers: number;
    approvedOffers: number;
    publishedOffers: number;
  };
  mcomClicks: number;
  takedealsClicks: number;
  actions: TakedealsActionSummary;
}

export interface TakedealsMerchantCommissionRate {
  fixedCommission?: number;
  percentageCommission?: number;
}

export interface TakedealsMerchantAdCampaignRate {
  countryCode?: string;
  clickRate?: number;
}

export interface TakedealsMerchantAdCampaign {
  name?: string;
  activeFrom?: string;
  activeTo?: string;
  allowDeeplink?: boolean;
  rates?: TakedealsMerchantAdCampaignRate[];
}

/** Structured commission/CPC data returned by the TakeDeals merchant endpoint. */
export interface TakedealsMerchantCommissionInfo {
  averageCommission?: number;
  minimumCommission?: number | number[];
  maximumCommission?: number | number[];
  commissionRates?: TakedealsMerchantCommissionRate[];
  averageBasketValue?: number;
  averageConfirmationTime?: number;
  averageCancellationRate?: number;
  paymentModels?: string[];
  adCampaigns?: TakedealsMerchantAdCampaign[];
}

export interface TakedealsMerchantDetail extends TakedealsMerchant {
  coupons: TakedealsCoupon[];
  offers: TakedealsOffer[];
  reviewedBy?: string | null;
  reviewedAt?: string | null;
}

export interface TakedealsMerchant {
  id: string;
  externalMerchantId: string;
  name: string;
  imageUrl?: string | null;
  defaultDomain?: string | null;
  domains?: string[] | null;
  description?: string | null;
  upstreamCategoryId?: string | null;
  currencyCode?: string | null;
  countryCodes?: string[] | null;
  isActive: boolean;
  deeplinkAllowed: boolean;
  commissionMetadata?: TakedealsMerchantCommissionInfo | null;
  trackingLink?: string | null;
  lastSyncedAt?: string | null;
  mcomStatus: TakedealsMerchantStatus;
  mcomSectorId?: string | null;
  mcomCategoryId?: string | null;
  mcomSubCategoryId?: string | null;
  reviewNote?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface TakedealsCoupon {
  id: string;
  externalCouponId: string;
  merchantId?: string | null;
  externalMerchantId?: string | null;
  name: string;
  code?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  trackingLink?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  isActive: boolean;
  languageCodes?: string[] | null;
  countryCodes?: string[] | null;
  upstreamCategoryIds?: string[] | null;
  rawPayload?: Record<string, unknown> | null;
  approvalStatus: TakedealsApprovalStatus;
  publicationStatus: TakedealsPublicationStatus;
  adminDisabled: boolean;
  reviewNote?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  lastSyncedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface TakedealsCouponDetail extends TakedealsCoupon {
  merchant?: TakedealsMerchant | null;
}

export interface TakedealsOffer {
  id: string;
  sourceType: TakedealsSourceType;
  promotionMethod?: TakedealsPromotionMethod | null;
  externalMerchantId?: string | null;
  externalCouponId?: string | null;
  externalProgramId?: string | null;
  merchantName?: string | null;
  destinationUrl: string;
  resolvedTrackingUrl?: string | null;
  linkResolvedAt?: string | null;
  subId?: string | null;
  title: string;
  shortDescription?: string | null;
  description?: string | null;
  images?: string[] | null;
  imageSource?: string | null;
  mcomSectorId?: string | null;
  mcomCategoryId?: string | null;
  mcomSubCategoryId?: string | null;
  countryCode: string;
  currency: string;
  commissionModel?: TakedealsCommissionModel | null;
  visibility: TakedealsVisibility;
  allowedPlanVariantIds: string[];
  offerType: TakedealsOfferType;
  campaignLabel?: string | null;
  placement: string;
  termsAndConditions?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  approvalStatus: TakedealsApprovalStatus;
  publicationStatus: TakedealsPublicationStatus;
  upstreamActive: boolean;
  adminDisabled: boolean;
  isFeatured: boolean;
  displayOrder: number;
  reviewNote?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface PagedTakedeals<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface TakedealsActionSummary {
  total: number;
  byStatus: {
    pending: number;
    confirmed: number;
    canceled: number;
    settled: number;
  };
  validatedRevenue: number;
  pendingRevenue: number;
  advertiserPaid: number;
  byCurrency?: Array<{
    currency: string;
    validatedRevenue: number;
    pendingRevenue: number;
    actions: number;
  }>;
}

export interface TakedealsReportSummary {
  period: { from: string; to: string };
  mcomClicks: number;
  takedealsClicks: number;
  actions: TakedealsActionSummary;
}

export interface TakedealsAction {
  id: string;
  actionId: string;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELED' | 'SETTLED';
  type?: string | null;
  merchantId?: string | null;
  couponId?: string | null;
  subId?: string | null;
  orderAmount?: string | null;
  publisherRevenue?: string | null;
  currencyCode?: string | null;
  advertiserPaid?: boolean | null;
  orderDate?: string | null;
  sourceUpdatedAt?: string | null;
}

export interface TakedealsMcomClick {
  id: string;
  offerId?: string | null;
  merchantId?: string | null;
  couponId?: string | null;
  clickRef: string;
  subId?: string | null;
  source?: string | null;
  placement?: string | null;
  // The API interceptor converts snake_case columns to camelCase.
  createdAt: string;
}

export interface TakedealsClickReport {
  id: string;
  date: string;
  merchantId?: string | null;
  merchantName?: string | null;
  couponId?: string | null;
  subId?: string | null;
  count: number;
}

export interface ResolveTakedealsLinkPayload {
  destinationUrl: string;
  externalMerchantId?: string;
  externalProgramId?: string;
  placement?: string;
  commissionModel?: TakedealsCommissionModel;
}

export interface ResolveTakedealsLinkResult {
  destinationUrl: string;
  resolvedTrackingUrl: string;
  imageUrl?: string;
  subId: string;
  commissionModel?: TakedealsCommissionModel;
}

export interface TakedealsOfferPreview {
  id: string;
  title: string;
  shortDescription?: string | null;
  description?: string | null;
  merchantName?: string | null;
  images?: string[] | null;
  imageSource?: string | null;
  offerType: TakedealsOfferType;
  promotionMethod?: TakedealsPromotionMethod | null;
  campaignLabel?: string | null;
  placement: string;
  mcomCategoryId?: string | null;
  countryCode: string;
  currency: string;
  commissionModel?: TakedealsCommissionModel | null;
  visibility: TakedealsVisibility;
  allowedPlanVariantIds: string[];
  termsAndConditions?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  isFeatured: boolean;
  destinationUrl: string;
  approvalStatus: TakedealsApprovalStatus;
  publicationStatus: TakedealsPublicationStatus;
  linkResolved: boolean;
  lastLinkValidatedAt?: string | null;
  sourceLabel: string;
  affiliateDisclosure: string;
}

export interface TakedealsProductPerformance {
  offerId: string;
  title: string;
  merchantName?: string | null;
  externalMerchantId?: string | null;
  subId?: string | null;
  approvalStatus: TakedealsApprovalStatus;
  publicationStatus: TakedealsPublicationStatus;
  imageUrl?: string | null;
  mcomClicks: number;
  takedealsClicks: number;
  actions: {
    pending: number;
    confirmed: number;
    canceled: number;
    settled: number;
  };
  validatedRevenue: number;
  pendingRevenue: number;
  currencies: string[];
  revenueByCurrency: Array<{
    currency: string;
    validatedRevenue: number;
    pendingRevenue: number;
  }>;
}

export interface TakedealsProductPerformanceReport {
  period: { from: string; to: string };
  totalOffers: number;
  unmappedActions: number;
  data: TakedealsProductPerformance[];
}

export interface TakedealsMerchantFilters {
  search?: string;
  status?: TakedealsMerchantStatus;
  country?: string;
  active?: boolean;
  page?: number;
  limit?: number;
}

export interface TakedealsCouponFilters {
  search?: string;
  approvalStatus?: TakedealsApprovalStatus;
  publicationStatus?: TakedealsPublicationStatus;
  merchantId?: string;
  active?: boolean;
  page?: number;
  limit?: number;
}

export interface TakedealsOfferFilters {
  search?: string;
  approvalStatus?: TakedealsApprovalStatus;
  publicationStatus?: TakedealsPublicationStatus;
  sourceType?: TakedealsSourceType;
  offerType?: TakedealsOfferType;
  visibility?: TakedealsVisibility;
  merchantId?: string;
  page?: number;
  limit?: number;
}

export interface CreateTakedealsOfferPayload {
  sourceType: TakedealsSourceType;
  promotionMethod?: TakedealsPromotionMethod;
  externalCouponId?: string;
  externalMerchantId?: string;
  externalProgramId?: string;
  merchantName?: string;
  destinationUrl?: string;
  resolvedTrackingUrl?: string;
  subId?: string;
  visibility?: TakedealsVisibility;
  allowedPlanVariantIds?: string[];
  title?: string;
  shortDescription?: string;
  description?: string;
  images?: string[];
  imageSource?: string;
  mcomSectorId?: string;
  mcomCategoryId?: string;
  mcomSubCategoryId?: string;
  countryCode?: string;
  currency?: string;
  commissionModel?: TakedealsCommissionModel;
  offerType?: TakedealsOfferType;
  campaignLabel?: string;
  placement?: string;
  termsAndConditions?: string;
  startDate?: string;
  endDate?: string;
  isFeatured?: boolean;
  displayOrder?: number;
}

export type UpdateTakedealsOfferPayload = Partial<
  Omit<
    CreateTakedealsOfferPayload,
    | 'sourceType'
    | 'destinationUrl'
    | 'externalCouponId'
    | 'resolvedTrackingUrl'
    | 'subId'
  >
> & {
  adminDisabled?: boolean;
  reviewNote?: string;
};
