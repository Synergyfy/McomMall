import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AccessPassConfigurationDto } from './access-pass-configuration.dto';
import { AccessPassPlanVisibility } from '../entities/access-pass-plan.entity';

export class CreateAccessPassPlanDto {
  @ApiProperty({ example: 'Summer Boost' })
  @IsString()
  @Length(2, 120)
  name: string;

  @ApiProperty({ example: 'summer-boost' })
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug must be lowercase letters, numbers and hyphens',
  })
  slug: string;

  @ApiPropertyOptional({ example: '30 days of extra listing capacity' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ example: 29.99, description: 'One-off price; 0 = free' })
  @IsNumber()
  @Min(0)
  price: number;

  @ApiPropertyOptional({ example: 'GBP' })
  @IsString()
  @Length(3, 3)
  @IsOptional()
  currency?: string;

  @ApiProperty({ example: 30 })
  @IsInt()
  @Min(1)
  @Max(3650)
  durationDays: number;

  @ApiPropertyOptional({ example: ['5 products', 'Advanced analytics'] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  features?: string[];

  @ApiProperty({ type: AccessPassConfigurationDto })
  @ValidateNested()
  @Type(() => AccessPassConfigurationDto)
  @IsObject()
  configuration: AccessPassConfigurationDto;

  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  purchaseEnabled?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  codeRedemptionEnabled?: boolean;

  @ApiPropertyOptional({ enum: AccessPassPlanVisibility })
  @IsEnum(AccessPassPlanVisibility)
  @IsOptional()
  visibility?: AccessPassPlanVisibility;

  @ApiPropertyOptional({
    example: 'mall-summer-boost',
    description: 'Central/Rewards plan identifier used for mapping',
  })
  @IsString()
  @IsOptional()
  externalPlanId?: string | null;
}
