import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RequestInstrumentBalanceDto {
  @ApiProperty({
    description: 'Gift card or voucher code to check at checkout.',
  })
  @IsString()
  @IsNotEmpty()
  code: string;
}
