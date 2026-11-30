import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { Business } from '../../listings/entities/listing.entity';
import { PromotionOffer } from './promotion-offer.entity';

/** Explicit allow-list used when a promotion's availability is `selected`. */
@Entity('promotion_offer_businesses')
@Index('UQ_promotion_offer_business', ['offerId', 'businessId'], {
  unique: true,
})
export class PromotionOfferBusiness extends AbstractBaseEntity {
  @Column({ type: 'uuid' })
  offerId: string;

  @Column({ type: 'uuid' })
  businessId: string;

  @ManyToOne(() => PromotionOffer, (offer) => offer.availableBusinesses, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'offerId' })
  offer: PromotionOffer;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'businessId' })
  business: Business;
}
