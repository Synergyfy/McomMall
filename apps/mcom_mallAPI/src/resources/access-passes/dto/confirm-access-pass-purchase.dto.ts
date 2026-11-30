import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, ValidateIf } from 'class-validator';

export class ConfirmAccessPassPurchaseDto {
  @ApiPropertyOptional({ description: 'Checkout created by initiate' })
  @ValidateIf((dto) => !dto.idempotencyKey)
  @IsUUID()
  checkoutId?: string;

  @ApiPropertyOptional({ description: 'Idempotency key used at initiate' })
  @ValidateIf((dto) => !dto.checkoutId)
  @IsString()
  idempotencyKey?: string;

  @ApiPropertyOptional({
    description: 'Stripe intent id, PayPal order id, or wallet hold id',
  })
  @IsString()
  @IsOptional()
  providerRef?: string;

  @ApiPropertyOptional({ description: 'Wallet hold id' })
  @IsString()
  @IsOptional()
  holdId?: string;
}
