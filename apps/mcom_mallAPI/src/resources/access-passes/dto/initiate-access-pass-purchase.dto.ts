import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import {
  AccessPassFulfilmentMode,
  AccessPassProvider,
} from '../enums/access-pass.enums';

export class InitiateAccessPassPurchaseDto {
  @ApiProperty({ description: 'Access-pass plan to buy' })
  @IsUUID()
  planId: string;

  @ApiProperty({ enum: AccessPassProvider, example: 'stripe' })
  @IsEnum(AccessPassProvider)
  provider: AccessPassProvider;

  @ApiPropertyOptional({
    enum: AccessPassFulfilmentMode,
    default: AccessPassFulfilmentMode.IMMEDIATE,
    description:
      'immediate = grant now; after_plan = grant with expiry after the ' +
      'active plan ends; code = issue a code to redeem later',
  })
  @IsEnum(AccessPassFulfilmentMode)
  @IsOptional()
  fulfilmentMode?: AccessPassFulfilmentMode;

  @ApiPropertyOptional({
    description:
      'Stable client key for retries. Reuse it when retrying the same buy.',
  })
  @IsString()
  @IsOptional()
  idempotencyKey?: string;

  @ApiPropertyOptional({ description: 'PayPal return URL' })
  @IsString()
  @IsOptional()
  returnUrl?: string;

  @ApiPropertyOptional({ description: 'PayPal cancel URL' })
  @IsString()
  @IsOptional()
  cancelUrl?: string;
}
