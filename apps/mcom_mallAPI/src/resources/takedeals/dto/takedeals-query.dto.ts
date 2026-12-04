import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import {
  TAKEDEALS_APPROVAL_STATUSES,
  TAKEDEALS_MERCHANT_STATUSES,
  TAKEDEALS_OFFER_TYPES,
  TAKEDEALS_PUBLICATION_STATUSES,
  TAKEDEALS_SOURCE_TYPES,
  TAKEDEALS_VISIBILITIES,
} from '../takedeals.constants';

export class TakedealsPaginationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 20;
}

export class TakedealsMerchantQueryDto extends TakedealsPaginationDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsIn(TAKEDEALS_MERCHANT_STATUSES)
  status?: (typeof TAKEDEALS_MERCHANT_STATUSES)[number];

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  active?: boolean;
}

export class TakedealsCouponQueryDto extends TakedealsPaginationDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsIn(TAKEDEALS_APPROVAL_STATUSES)
  approvalStatus?: (typeof TAKEDEALS_APPROVAL_STATUSES)[number];

  @IsOptional()
  @IsIn(TAKEDEALS_PUBLICATION_STATUSES)
  publicationStatus?: (typeof TAKEDEALS_PUBLICATION_STATUSES)[number];

  @IsOptional()
  @IsString()
  merchantId?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  active?: boolean;
}

export class TakedealsOfferQueryDto extends TakedealsPaginationDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsIn(TAKEDEALS_APPROVAL_STATUSES)
  approvalStatus?: (typeof TAKEDEALS_APPROVAL_STATUSES)[number];

  @IsOptional()
  @IsIn(TAKEDEALS_PUBLICATION_STATUSES)
  publicationStatus?: (typeof TAKEDEALS_PUBLICATION_STATUSES)[number];

  @IsOptional()
  @IsIn(TAKEDEALS_SOURCE_TYPES)
  sourceType?: (typeof TAKEDEALS_SOURCE_TYPES)[number];

  @IsOptional()
  @IsIn(TAKEDEALS_OFFER_TYPES)
  offerType?: (typeof TAKEDEALS_OFFER_TYPES)[number];

  @IsOptional()
  @IsIn(TAKEDEALS_VISIBILITIES)
  visibility?: (typeof TAKEDEALS_VISIBILITIES)[number];

  @IsOptional()
  @IsString()
  merchantId?: string;
}

export class PublicTakedealsOfferQueryDto extends TakedealsPaginationDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  sectorId?: string;

  @IsOptional()
  @IsString()
  merchantId?: string;

  @IsOptional()
  @IsIn(TAKEDEALS_OFFER_TYPES)
  offerType?: (typeof TAKEDEALS_OFFER_TYPES)[number];

  @IsOptional()
  @IsString()
  placement?: string;

  @IsOptional()
  @IsString()
  country?: string;
}

export class TakedealsReportQueryDto {
  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;

  @IsOptional()
  @IsString()
  merchantId?: string;

  @IsOptional()
  @IsString()
  subId?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 50;
}
