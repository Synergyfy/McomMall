import { ApiProperty } from '@nestjs/swagger';
import { MarketplaceBanner } from '../entities/marketplace-banner.entity';
import { MarketplaceSection } from '../entities/marketplace-section.entity';
import { MarketplaceCategory } from '../entities/marketplace-category.entity';
import { VoucherProduct } from '../../voucher/entities/voucher-product.entity';
import { GiftCardTemplate } from '../../gift-card/entities/gift-card-template.entity';
import { Coupon } from '../../coupon/entities/coupon.entity';
import { Service } from '../../services/entities/service.entity';
import { Product } from '../../product/entities/product.entity';
import { Business } from '../../listings/entities/listing.entity';

// --- PUBLIC VIEW RESPONSE ---

export class MarketplacePublicViewDto {
  @ApiProperty({ type: [MarketplaceBanner] })
  heroSlides: MarketplaceBanner[];

  @ApiProperty({ type: [MarketplaceBanner] })
  sidebarBanners: MarketplaceBanner[];

  @ApiProperty({ type: [MarketplaceCategory] })
  categories: MarketplaceCategory[];

  @ApiProperty({
    description: 'Map of section types to their configurations',
    example: {
      flash_sale: {
        title: 'Flash Sales',
        isVisible: true,
        config: { endTime: '2024-12-31' },
        products: [
          { id: 'uuid-1', title: 'Product A', price: 100, media: ['url-1'] },
        ],
      },
      promo_carousel: {
        title: 'Featured Products',
        isVisible: true,
        products: [
          { id: 'uuid-2', title: 'Product B', price: 50, media: ['url-2'] },
        ],
      },
    },
  })
  sections: Record<string, MarketplaceSection>;

  @ApiProperty({ type: [VoucherProduct] })
  vouchers: VoucherProduct[];

  @ApiProperty({ type: [GiftCardTemplate] })
  giftCards: GiftCardTemplate[];

  @ApiProperty({ type: [Coupon] })
  coupons: Coupon[];

  @ApiProperty({ type: [Service] })
  services: Service[];

  @ApiProperty({ type: [Product] })
  products: Product[];

  @ApiProperty({ type: [Business] })
  businesses: Business[];
}
