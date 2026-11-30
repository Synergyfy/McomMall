import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateAccessPassCodeDto {
  @ApiPropertyOptional()
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  note?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  expiresAt?: string;

  @ApiPropertyOptional({
    description: 'Only the assigned email/user may redeem this code',
  })
  @IsBoolean()
  @IsOptional()
  restrictToAssignedUser?: boolean;

  @ApiPropertyOptional({ description: 'Redemption budget; cannot drop below uses' })
  @IsInt()
  @Min(1)
  @IsOptional()
  maxUses?: number;
}
