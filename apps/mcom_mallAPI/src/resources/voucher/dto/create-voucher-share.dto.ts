import { IsEmail } from 'class-validator';

export class CreateVoucherShareDto {
  @IsEmail()
  email: string;
}
