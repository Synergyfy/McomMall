import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class RevokeAccessPassGrantDto {
  @ApiProperty({
    example: 'Refunded by support',
    description: 'Reason shown to the account holder and stored for audit',
  })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}
