import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import {
  TAKEDEALS_COMMISSION_MODELS,
  TAKEDEALS_CURRENCIES,
  TAKEDEALS_OFFER_TYPES,
  TAKEDEALS_PROMOTION_METHODS,
  TAKEDEALS_SOURCE_TYPES,
  TAKEDEALS_VISIBILITIES,
} from '../takedeals.constants';

export class CreateTakedealsOfferDto {
  @IsIn(TAKEDEALS_SOURCE_TYPES)
  sourceType: (typeof TAKEDEALS_SOURCE_TYPES)[number];

  @IsOptional()
  @IsIn(TAKEDEALS_PROMOTION_METHODS)
  promotionMethod?: (typeof TAKEDEALS_PROMOTION_METHODS)[number];

  @IsOptional()
  @IsString()
  externalCouponId?: string;

  @IsOptional()
  @IsString()
  externalMerchantId?: string;

  @IsOptional()
  @IsString()
  externalProgramId?: string;

  @IsOptional()
  @IsString()
  merchantName?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  @MaxLength(2048)
  destinationUrl?: string;

  /** Set by the explicit resolve step; never trusted without safe-URL checks. */
  @IsOptional()
  @IsUrl({ require_tld: false })
  @MaxLength(2048)
  resolvedTrackingUrl?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  subId?: string;

  @IsOptional()
  @IsIn(TAKEDEALS_VISIBILITIES)
  visibility?: (typeof TAKEDEALS_VISIBILITIES)[number];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  allowedPlanVariantIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  shortDescription?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @IsOptional()
  @IsString()
  imageSource?: string;

  @IsOptional()
  @IsString()
  mcomSectorId?: string;

  @IsOptional()
  @IsString()
  mcomCategoryId?: string;

  @IsOptional()
  @IsString()
  mcomSubCategoryId?: string;

  @IsOptional()
  @IsString()
  countryCode?: string;

  /** MCOM currently publishes TakeDeals offers in GBP only. */
  @IsOptional()
  @IsIn(TAKEDEALS_CURRENCIES)
  currency?: (typeof TAKEDEALS_CURRENCIES)[number];

  /** Pin the monetization model; `auto` lets TakeDeals choose. */
  @IsOptional()
  @IsIn(TAKEDEALS_COMMISSION_MODELS)
  commissionModel?: (typeof TAKEDEALS_COMMISSION_MODELS)[number];

  @IsOptional()
  @IsIn(TAKEDEALS_OFFER_TYPES)
  offerType?: (typeof TAKEDEALS_OFFER_TYPES)[number];

  @IsOptional()
  @IsString()
  campaignLabel?: string;

  @IsOptional()
  @IsString()
  placement?: string;

  @IsOptional()
  @IsString()
  termsAndConditions?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  displayOrder?: number;
}

export class UpdateTakedealsOfferDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  shortDescription?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @IsOptional()
  @IsString()
  imageSource?: string;

  @IsOptional()
  @IsString()
  mcomSectorId?: string;

  @IsOptional()
  @IsString()
  mcomCategoryId?: string;

  @IsOptional()
  @IsString()
  mcomSubCategoryId?: string;

  @IsOptional()
  @IsString()
  countryCode?: string;

  /** MCOM currently publishes TakeDeals offers in GBP only. */
  @IsOptional()
  @IsIn(TAKEDEALS_CURRENCIES)
  currency?: (typeof TAKEDEALS_CURRENCIES)[number];

  /** Pin the monetization model; `auto` lets TakeDeals choose. */
  @IsOptional()
  @IsIn(TAKEDEALS_COMMISSION_MODELS)
  commissionModel?: (typeof TAKEDEALS_COMMISSION_MODELS)[number];

  @IsOptional()
  @IsIn(TAKEDEALS_VISIBILITIES)
  visibility?: (typeof TAKEDEALS_VISIBILITIES)[number];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  allowedPlanVariantIds?: string[];

  @IsOptional()
  @IsIn(TAKEDEALS_PROMOTION_METHODS)
  promotionMethod?: (typeof TAKEDEALS_PROMOTION_METHODS)[number];

  @IsOptional()
  @IsIn(TAKEDEALS_OFFER_TYPES)
  offerType?: (typeof TAKEDEALS_OFFER_TYPES)[number];

  @IsOptional()
  @IsString()
  campaignLabel?: string;

  @IsOptional()
  @IsString()
  placement?: string;

  @IsOptional()
  @IsString()
  termsAndConditions?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  displayOrder?: number;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  adminDisabled?: boolean;

  @IsOptional()
  @IsString()
  reviewNote?: string;
}

export class ReviewTakedealsMerchantDto {
  @IsIn(['accepted', 'rejected', 'inactive', 'not_reviewed'])
  status: 'accepted' | 'rejected' | 'inactive' | 'not_reviewed';

  @IsOptional()
  @IsString()
  mcomSectorId?: string;

  @IsOptional()
  @IsString()
  mcomCategoryId?: string;

  @IsOptional()
  @IsString()
  mcomSubCategoryId?: string;

  @IsOptional()
  @IsString()
  reviewNote?: string;
}

export class ReviewTakedealsCouponDto {
  @IsOptional()
  @IsIn(['approved', 'rejected', 'pending'])
  approvalStatus?: 'approved' | 'rejected' | 'pending';

  @IsOptional()
  @IsIn(['published', 'unpublished', 'paused', 'withdrawn', 'expired'])
  publicationStatus?:
    | 'published'
    | 'unpublished'
    | 'paused'
    | 'withdrawn'
    | 'expired';

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  adminDisabled?: boolean;

  @IsOptional()
  @IsString()
  reviewNote?: string;
}

export class RejectTakedealsOfferDto {
  @IsOptional()
  @IsString()
  reviewNote?: string;
}

export class SyncTakedealsDto {
  @IsIn(['merchants', 'coupons', 'reports', 'all'])
  type: 'merchants' | 'coupons' | 'reports' | 'all';
}

/**
 * Step 2 of the product journey: resolve a destination URL before an MCOM
 * offer record is saved, so an ineligible URL never leaves a publishable
 * draft behind.
 */
export class ResolveTakedealsLinkDto {
  @IsUrl({ require_tld: false })
  @MaxLength(2048)
  destinationUrl: string;

  @IsString()
  @MaxLength(160)
  externalMerchantId: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  placement?: string;

  @IsOptional()
  @IsString()
  externalProgramId?: string;

  /** Pin the generated tracking link to CPA, CPC, or let TakeDeals choose. */
  @IsOptional()
  @IsIn(TAKEDEALS_COMMISSION_MODELS)
  commissionModel?: (typeof TAKEDEALS_COMMISSION_MODELS)[number];
}

/**
 * Authenticated business click-through. The server resolves the user's plan
 * variant and returns the tracked destination; the browser opens it after the
 * API call succeeds.
 */
export class RecordTakedealsBusinessClickDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  source?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  placement?: string;
}
