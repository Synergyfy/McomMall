export type TakedealsOfferType = 'product' | 'service' | 'coupon' | 'deal';
export type TakedealsPromotionMethod =
  | 'whole_merchant'
  | 'specific_destination';

export interface PublicTakedealsOffer {
  id: string;
  title: string;
  shortDescription?: string | null;
  description?: string | null;
  merchantName?: string | null;
  images?: string[] | null;
  offerType: TakedealsOfferType;
  promotionMethod?: TakedealsPromotionMethod | null;
  campaignLabel?: string | null;
  placement: string;
  countryCode: string;
  currency: string;
  visibility?: 'public' | 'plan_only';
  termsAndConditions?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  isFeatured: boolean;
  couponCode?: string | null;
  sourceLabel: string;
  affiliateDisclosure: string;
  external: boolean;
  created_at?: string;
}

export interface PublicTakedealsOfferPage {
  data: PublicTakedealsOffer[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Authenticated business feed, scoped to the user's effective plan variant. */
export interface BusinessTakedealsOfferPage extends PublicTakedealsOfferPage {
  planVariantId: string | null;
  planLabel: string | null;
}

export interface PublicTakedealsFilters {
  q?: string;
  categoryId?: string;
  sectorId?: string;
  merchantId?: string;
  offerType?: TakedealsOfferType;
  placement?: string;
  country?: string;
  page?: number;
  limit?: number;
}
