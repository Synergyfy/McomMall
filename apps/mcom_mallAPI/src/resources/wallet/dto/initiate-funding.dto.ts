import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  Min,
} from 'class-validator';
import { PaymentMethod } from '../../order/entities/order-payment.entity';
import { Type } from 'class-transformer';

export class InitiateFundingDto {
  @IsNumber()
  @IsPositive()
  @Min(10)
  @Type(() => Number)
  amount: number;

  @IsEnum(PaymentMethod)
  paymentProvider: PaymentMethod;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;

  @IsOptional()
  @IsString()
  @Matches(/^https?:\/\/[^\s]+$/i)
  returnUrl?: string;

  @IsOptional()
  @IsString()
  @Matches(/^https?:\/\/[^\s]+$/i)
  cancelUrl?: string;
}
