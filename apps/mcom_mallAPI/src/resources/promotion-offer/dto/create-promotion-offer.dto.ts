import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Payload for a standalone MCOM promotion. It only needs the external link
 * where the customer completes the purchase — no affiliate network data.
 */
export class CreatePromotionOfferDto {
  @ApiProperty({ example: 'Designer Leather Handbag' })
  @IsString()
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional({
    enum: ['product', 'service', 'offer'],
    default: 'product',
  })
  @IsOptional()
  @IsIn(['product', 'service', 'offer'])
  offeringType?: 'product' | 'service' | 'offer';

  @ApiPropertyOptional({
    description: 'MCOM Central Hub sector ID (or local taxonomy ID)',
  })
  @IsOptional()
  @IsString()
  sectorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sector?: string;

  @ApiPropertyOptional({
    description: 'MCOM Central Hub category ID (or local taxonomy ID)',
  })
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({
    description: 'MCOM Central Hub subcategory ID (or local taxonomy ID)',
  })
  @IsOptional()
  @IsString()
  subCategoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subCategory?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  shortDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @ApiPropertyOptional({ example: 49.99 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price?: number;

  @ApiPropertyOptional({ example: 39.99 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  salePrice?: number;

  @ApiPropertyOptional({ default: 'GBP' })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency?: string;

  @ApiProperty({
    example: 'https://www.example.co.uk/product/123',
    description:
      'External page where the customer buys the product or pays for the service',
  })
  @IsUrl({
    protocols: ['http', 'https'],
    require_protocol: true,
    require_tld: false,
  })
  destinationUrl: string;

  @ApiPropertyOptional({
    example: 'Buy now',
    description: 'Customer-facing button label for the external link',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  ctaText?: string;

  @ApiPropertyOptional({ enum: ['all', 'selected'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'selected'])
  availability?: 'all' | 'selected';

  @ApiPropertyOptional({ enum: ['public', 'plan_only'], default: 'public' })
  @IsOptional()
  @IsIn(['public', 'plan_only'])
  visibility?: 'public' | 'plan_only';

  @ApiPropertyOptional({
    type: [String],
    description: 'PlanVariant IDs from /admin/plans',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedPlanVariantIds?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Business IDs' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  businessIds?: string[];

  @ApiPropertyOptional({
    enum: ['draft', 'active', 'inactive', 'archived'],
    default: 'draft',
  })
  @IsOptional()
  @IsIn(['draft', 'active', 'inactive', 'archived'])
  status?: 'draft' | 'active' | 'inactive' | 'archived';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  termsAndConditions?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  displayOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  metadata?: Record<string, unknown>;
}
