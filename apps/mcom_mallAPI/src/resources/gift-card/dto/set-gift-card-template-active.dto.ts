import { IsBoolean } from 'class-validator';

export class SetGiftCardTemplateActiveDto {
  @IsBoolean()
  isActive: boolean;
}
