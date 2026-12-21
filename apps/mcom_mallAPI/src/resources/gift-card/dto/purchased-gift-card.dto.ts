import { ApiProperty } from '@nestjs/swagger';
import { GiftCard } from '../entities/gift-card.entity';

export class PurchasedGiftCardDto extends GiftCard {
  @ApiProperty({
    description:
      'Indicates whether the gift card can be reloaded with more funds.',
    example: true,
  })
  isReloadable: boolean;

  @ApiProperty({
    description: 'Whether the buyer sent this card to someone else.',
  })
  isGift?: boolean;

  @ApiProperty({ description: 'Masked code returned by history endpoints.' })
  maskedCode?: string;

  @ApiProperty({ description: 'True while the code is masked.' })
  codeMasked?: boolean;

  @ApiProperty({
    description: 'Whether the card still has spendable balance.',
  })
  hasBalance?: boolean;

  @ApiProperty({ description: 'Recipient display name for gifts.' })
  sentToName?: string | null;

  @ApiProperty({ description: 'Recipient email for gifts.' })
  sentToEmail?: string | null;
}
