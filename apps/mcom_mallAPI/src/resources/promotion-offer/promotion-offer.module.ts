import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PromotionOffer } from './entities/promotion-offer.entity';
import { PromotionOfferBusiness } from './entities/promotion-offer-business.entity';
import { BusinessPromotionOffer } from './entities/business-promotion-offer.entity';
import { Business } from '../listings/entities/listing.entity';
import { PlanVariant } from '../plans/entities/plan-variant.entity';
import { Sector } from '../taxonomy/entities/sector.entity';
import { TaxonomyCategory } from '../taxonomy/entities/taxonomy-category.entity';
import { TaxonomySubcategory } from '../taxonomy/entities/taxonomy-subcategory.entity';
import { MembershipModule } from '../membership/membership.module';
import { CapabilityModule } from '../capability/capability.module';
import { PromotionOffersService } from './promotion-offers.service';
import { PromotionOffersAdminService } from './promotion-offers.admin.service';
import { PromotionOffersController } from './promotion-offers.controller';
import { PromotionOffersAdminController } from './promotion-offers.admin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PromotionOffer,
      PromotionOfferBusiness,
      BusinessPromotionOffer,
      Business,
      PlanVariant,
      Sector,
      TaxonomyCategory,
      TaxonomySubcategory,
    ]),
    MembershipModule,
    CapabilityModule,
  ],
  controllers: [PromotionOffersController, PromotionOffersAdminController],
  providers: [PromotionOffersService, PromotionOffersAdminService],
  exports: [PromotionOffersService, PromotionOffersAdminService],
})
export class PromotionOfferModule {}
