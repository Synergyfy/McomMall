export type PromotionOfferingType = 'product' | 'service' | 'offer';
export type PromotionOfferStatus =
  | 'draft'
  | 'active'
  | 'inactive'
  | 'archived';

export interface AdminPromotionOffer {
  id: string;
  name: string;
  offeringType: PromotionOfferingType;
  /** Stable MCOM Central Hub taxonomy IDs. */
  sectorId?: string | null;
  categoryId?: string | null;
  subCategoryId?: string | null;
  /** Legacy name columns, kept in sync by the API. */
  sector?: string | null;
  category?: string | null;
  subCategory?: string | null;
  brand?: string | null;
  tags?: string[] | null;
  shortDescription?: string | null;
  description?: string | null;
  images?: string[] | null;
  price?: number | null;
  salePrice?: number | null;
  currency?: string;
  /** External page where the customer buys or pays for this offering. */
  destinationUrl: string;
  /** Customer-facing button label for the external link. */
  ctaText?: string | null;
  visibility?: 'public' | 'plan_only';
  allowedPlanVariantIds?: string[];
  status: PromotionOfferStatus;
  startDate?: string | null;
  endDate?: string | null;
  termsAndConditions?: string | null;
  isFeatured?: boolean;
  displayOrder?: number;
  importedCount?: number;
  created_at?: string;
  updated_at?: string;
}

export interface AdminPromotionOfferPage {
  data: AdminPromotionOffer[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminPromotionOfferStats {
  total: number;
  active: number;
  draft: number;
  inactive: number;
  imported: number;
  clicks: number;
  transactions: number;
}

export interface PromotionOfferFilters {
  search?: string;
  offeringType?: PromotionOfferingType;
  status?: PromotionOfferStatus;
  sectorId?: string;
  categoryId?: string;
  subCategoryId?: string;
  page?: number;
  limit?: number;
}

export interface CreatePromotionOfferPayload {
  name: string;
  offeringType: PromotionOfferingType;
  sectorId?: string;
  categoryId?: string;
  subCategoryId?: string;
  /** Legacy name fields are still sent for backward compatibility. */
  sector?: string;
  category?: string;
  subCategory?: string;
  brand?: string;
  tags?: string[];
  shortDescription?: string;
  description?: string;
  images?: string[];
  price?: number;
  salePrice?: number;
  currency?: string;
  destinationUrl: string;
  ctaText?: string;
  visibility?: 'public' | 'plan_only';
  allowedPlanVariantIds?: string[];
  status: PromotionOfferStatus;
  startDate?: string;
  endDate?: string;
  termsAndConditions?: string;
  isFeatured?: boolean;
  displayOrder?: number;
}
