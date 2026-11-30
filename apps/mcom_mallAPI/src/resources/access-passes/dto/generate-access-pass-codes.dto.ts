import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class GenerateAccessPassCodesDto {
  @ApiProperty({ description: 'Plan the codes unlock' })
  @IsUUID()
  planId: string;

  @ApiPropertyOptional({ example: 10, default: 1 })
  @IsInt()
  @Min(1)
  @Max(500)
  @IsOptional()
  count?: number;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsInt()
  @Min(1)
  @Max(1000)
  @IsOptional()
  maxUses?: number;

  @ApiPropertyOptional({ description: 'Expiry of the code itself' })
  @IsDateString()
  @IsOptional()
  expiresAt?: string;

  @ApiPropertyOptional({ description: 'Bind every generated code to an email' })
  @IsEmail()
  @IsOptional()
  assignedEmail?: string;

  @ApiPropertyOptional({
    description:
      'Only the assigned email/user may redeem. Defaults to true when an ' +
      'assigned email is supplied.',
  })
  @IsBoolean()
  @IsOptional()
  restrictToAssignedUser?: boolean;

  @ApiPropertyOptional()
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  note?: string;

  @ApiPropertyOptional({
    description: 'Queue the code for email delivery to the assigned address',
  })
  @IsBoolean()
  @IsOptional()
  sendEmail?: boolean;
}
