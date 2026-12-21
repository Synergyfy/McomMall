import { IsString, Length } from 'class-validator';

export class VerifyInstrumentCodeDto {
  @IsString()
  @Length(6, 6)
  otp: string;
}
