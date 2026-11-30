import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

export class AdminGrantAccessPassDto {
  @ApiPropertyOptional({ description: 'Local user id; either this or email' })
  @ValidateIf((dto) => !dto.email)
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({ description: 'Local user email; either this or userId' })
  @ValidateIf((dto) => !dto.userId)
  @IsEmail()
  email?: string;

  @ApiProperty({ description: 'Access-pass plan id' })
  @IsUUID()
  planId: string;

  @ApiPropertyOptional({
    description: 'Override the plan duration; defaults to the plan value',
  })
  @IsInt()
  @Min(1)
  @Max(3650)
  @IsOptional()
  durationDays?: number;

  @ApiPropertyOptional({
    description: 'Explicit grant expiry; overrides durationDays',
  })
  @IsDateString()
  @IsOptional()
  expiresAt?: string;

  @ApiPropertyOptional({ description: 'Internal note / audit reason' })
  @IsString()
  @IsOptional()
  note?: string;

  @ApiPropertyOptional({
    description: 'Upstream transaction namespace, e.g. CENTRAL-123',
  })
  @IsString()
  @IsOptional()
  transactionId?: string;
}
