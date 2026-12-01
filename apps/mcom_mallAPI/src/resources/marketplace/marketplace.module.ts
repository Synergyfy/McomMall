import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MarketplaceController } from './marketplace.controller';
import { MarketplaceService } from './marketplace.service';
import { MarketplaceBanner } from './entities/marketplace-banner.entity';
import { MarketplaceCategory } from './entities/marketplace-category.entity';
import { MarketplaceSection } from './entities/marketplace-section.entity';
import { VoucherProduct } from '../voucher/entities/voucher-product.entity';
import { GiftCardTemplate } from '../gift-card/entities/gift-card-template.entity';
import { Service } from '../services/entities/service.entity';
import { GeographyModule } from '../geography/geography.module';
import { CapabilityModule } from '../capability/capability.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MarketplaceBanner,
      MarketplaceCategory,
      MarketplaceSection,
      VoucherProduct,
      GiftCardTemplate,
      Service,
    ]),
    GeographyModule,
    CapabilityModule,
  ],
  controllers: [MarketplaceController],
  providers: [MarketplaceService],
  exports: [MarketplaceService],
})
export class MarketplaceModule {}
