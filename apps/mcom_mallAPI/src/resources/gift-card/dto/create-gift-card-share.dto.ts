import { IsEmail } from 'class-validator';

export class CreateGiftCardShareDto {
  @IsEmail()
  email: string;
}
