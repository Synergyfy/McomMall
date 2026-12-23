import { IsNotEmpty, IsString, Length } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyInstrumentBalanceDto {
  @ApiProperty({
    description: 'Gift card or voucher code being checked at checkout.',
  })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({
    description: '6-digit verification code sent to the instrument owner.',
  })
  @IsString()
  @Length(6, 6)
  otp: string;
}
