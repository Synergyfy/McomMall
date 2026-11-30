import { PartialType } from '@nestjs/swagger';
import { CreatePromotionOfferDto } from './create-promotion-offer.dto';

export class UpdatePromotionOfferDto extends PartialType(
  CreatePromotionOfferDto,
) {}
