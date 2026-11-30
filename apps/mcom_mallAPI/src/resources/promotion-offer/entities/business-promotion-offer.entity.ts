import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { Business } from '../../listings/entities/listing.entity';
import { PromotionOffer } from './promotion-offer.entity';

/**
 * A business adding an admin-created promotion to its storefront.
 * The business can add/remove the promotion but can never edit it.
 */
@Entity('business_promotion_offers')
@Index('UQ_business_promotion_offer', ['businessId', 'offerId'], {
  unique: true,
})
export class BusinessPromotionOffer extends AbstractBaseEntity {
  @Column({ type: 'uuid' })
  businessId: string;

  @Column({ type: 'uuid' })
  offerId: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  importedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  removedAt?: Date | null;

  @Column({ type: 'uuid', nullable: true })
  importedByUserId?: string | null;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'businessId' })
  business: Business;

  @ManyToOne(() => PromotionOffer, (offer) => offer.businessImports, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'offerId' })
  offer: PromotionOffer;
}
