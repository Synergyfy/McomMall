import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CapabilityFeatureFlags,
  CapabilityQuotas,
} from '../../capability/interfaces/capability-config.interface';

/**
 * Access-pass configuration uses the same keys as plan variants, but numeric
 * quotas allow -1 (unlimited), which the existing plan DTO does not.
 */
export class AccessPassQuotasDto implements CapabilityQuotas {
  @ApiProperty({ example: true })
  @IsBoolean()
  allowProductListing: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  allowServiceListing: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  @IsOptional()
  allowCouponCreation: boolean;

  @ApiProperty({ example: false })
  @IsBoolean()
  @IsOptional()
  allowVoucherCreation: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  @IsOptional()
  allowGiftCardCreation: boolean;

  @ApiProperty({ example: false })
  @IsBoolean()
  @IsOptional()
  allowLoyaltyPrograms: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  @IsOptional()
  allowPromotionalProductImports: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  @IsOptional()
  allowPromotionalServiceImports: boolean;

  @ApiProperty({ example: -1, description: '-1 = unlimited' })
  @IsNumber()
  @Min(-1)
  maxProducts: number;

  @ApiProperty({ example: -1, description: '-1 = unlimited' })
  @IsNumber()
  @Min(-1)
  maxServices: number;

  @ApiProperty({ example: 1, description: '-1 = unlimited' })
  @IsNumber()
  @Min(-1)
  maxCouponTemplates: number;

  @ApiProperty({ example: 1, description: '-1 = unlimited' })
  @IsNumber()
  @Min(-1)
  @IsOptional()
  maxVoucherTemplates: number;

  @ApiProperty({ example: 1, description: '-1 = unlimited' })
  @IsNumber()
  @Min(-1)
  maxGiftCardTemplates: number;

  @ApiProperty({ example: 0, description: '-1 = unlimited' })
  @IsNumber()
  @Min(-1)
  maxLoyaltyPrograms: number;

  @ApiProperty({ example: 5, description: '-1 = unlimited' })
  @IsNumber()
  @Min(-1)
  @IsOptional()
  maxPromotionalProductImports: number;

  @ApiProperty({ example: 5, description: '-1 = unlimited' })
  @IsNumber()
  @Min(-1)
  @IsOptional()
  maxPromotionalServiceImports: number;

  @ApiProperty({ example: 3, description: '-1 = unlimited' })
  @IsNumber()
  @Min(-1)
  maxImagesPerListing: number;

  @ApiProperty({ example: 0, description: '-1 = unlimited' })
  @IsNumber()
  @Min(-1)
  featuredListingAllowance: number;
}

export class AccessPassFeatureFlagsDto implements CapabilityFeatureFlags {
  @ApiProperty({ example: false })
  @IsBoolean()
  priorityInSearch: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  advancedAnalytics: boolean;

  @ApiProperty({ example: false })
  @IsBoolean()
  dedicatedSupport: boolean;

  @ApiProperty({ example: false })
  @IsBoolean()
  allowCustomBranding: boolean;

  @ApiProperty({ example: false })
  @IsBoolean()
  allowGroupCreation: boolean;
}

export class AccessPassConfigurationDto {
  @ApiProperty({ type: AccessPassQuotasDto })
  @ValidateNested()
  @Type(() => AccessPassQuotasDto)
  @IsObject()
  quotas: AccessPassQuotasDto;

  @ApiProperty({ type: AccessPassFeatureFlagsDto })
  @ValidateNested()
  @Type(() => AccessPassFeatureFlagsDto)
  @IsObject()
  featureFlags: AccessPassFeatureFlagsDto;

  @ApiPropertyOptional({
    example: ['nav.marketplace'],
    description: 'Dashboard navigation ids hidden for this pass',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  disabledNavIds?: string[];
}
