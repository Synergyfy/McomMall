import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsPositive,
  IsEmail,
  IsOptional,
  IsUUID,
  IsIn,
  Matches,
  IsDateString,
} from 'class-validator';
import { PaymentMethod } from '../../order/entities/order-payment.entity';

export class InitiatePurchaseDto {
  @ApiProperty({
    description: 'The ID of the GiftCardTemplate being purchased.',
    example: 'a1b2c3d4-e5f6-7890-1234-567890abcdef',
  })
  @IsUUID()
  templateId: string;

  @ApiProperty({
    description: 'The amount of the gift card.',
    example: 50.0,
  })
  @IsNumber()
  @IsPositive()
  amount: number;

  @ApiProperty({ description: "The recipient's email address (optional)." })
  @IsEmail()
  @IsOptional()
  recipientEmail?: string;

  @ApiProperty({
    description: "The recipient's name (optional).",
    required: false,
  })
  @IsString()
  @IsOptional()
  recipientName?: string;

  @ApiProperty({ description: "The sender's name (optional)." })
  @IsString()
  @IsOptional()
  senderName?: string;

  @ApiProperty({ description: "The sender's email (optional)." })
  @IsEmail()
  @IsOptional()
  senderEmail?: string;

  @ApiProperty({ description: 'A personal message (optional).' })
  @IsString()
  @IsOptional()
  personalMessage?: string;

  @ApiProperty({
    description: 'The scheduled delivery date (optional, defaults to now).',
    required: false,
  })
  @IsDateString()
  @IsOptional()
  deliveryDate?: string;

  @ApiProperty({
    description: 'The payment provider to use.',
    enum: PaymentMethod,
    example: PaymentMethod.STRIPE,
  })
  @IsNotEmpty()
  @IsIn(Object.values(PaymentMethod))
  paymentProvider: PaymentMethod;

  @ApiProperty({
    description: 'The ID of the GiftCardAsset to attach (optional).',
    required: false,
  })
  @IsUUID()
  @IsOptional()
  assetId?: string;

  @ApiProperty({
    description: 'Custom HTML body for the gift card email.',
    required: false,
  })
  @IsString()
  @IsOptional()
  htmlBody?: string;

  @ApiProperty({
    description: 'Where PayPal should return the payer after approval.',
    required: false,
  })
  @IsString()
  @Matches(/^https?:\/\/[^\s]+$/i)
  @IsOptional()
  returnUrl?: string;

  @ApiProperty({
    description: 'Where PayPal should return the payer after cancelling.',
    required: false,
  })
  @IsString()
  @Matches(/^https?:\/\/[^\s]+$/i)
  @IsOptional()
  cancelUrl?: string;
}
