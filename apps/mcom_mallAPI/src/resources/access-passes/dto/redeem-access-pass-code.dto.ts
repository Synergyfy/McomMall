import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class RedeemAccessPassCodeDto {
  @ApiProperty({ example: 'MCOM-7K9P-2XQ4' })
  @IsString()
  @Length(6, 64)
  code: string;
}
