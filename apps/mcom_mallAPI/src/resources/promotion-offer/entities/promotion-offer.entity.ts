import { Column, Entity, Index, OneToMany } from 'typeorm';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { moneyTransformer } from '../../../common/money/money';
import { PromotionOfferBusiness } from './promotion-offer-business.entity';
import { BusinessPromotionOffer } from './business-promotion-offer.entity';

export type PromotionOfferingType = 'product' | 'service' | 'offer';
export type PromotionOfferStatus = 'draft' | 'active' | 'inactive' | 'archived';
export type PromotionOfferAvailability = 'all' | 'selected';
export type PromotionOfferVisibility = 'public' | 'plan_only';

/**
 * Admin-created promotional products and services.
 *
 * These are intentionally independent from the Awin/affiliate offer module.
 * A promotion simply points customers at the external page where the product
 * is bought or the service is paid for. No affiliate network, tracking
 * parameters or commission calculations are involved.
 */
@Entity('promotion_offers')
export class PromotionOffer extends AbstractBaseEntity {
  @Column({ length: 200 })
  name: string;

  @Index('IDX_promotion_offers_type')
  @Column({ type: 'varchar', length: 20, default: 'product' })
  offeringType: PromotionOfferingType;

  @Column({ nullable: true })
  sector?: string;

  /** Stable MCOM Central Hub taxonomy ID (local taxonomy ID when unmapped). */
  @Index('IDX_promotion_offers_sector_id')
  @Column({ nullable: true })
  sectorId?: string | null;

  @Column({ nullable: true })
  category?: string;

  @Index('IDX_promotion_offers_category_id')
  @Column({ nullable: true })
  categoryId?: string | null;

  @Column({ nullable: true })
  subCategory?: string;

  @Index('IDX_promotion_offers_subcategory_id')
  @Column({ nullable: true })
  subCategoryId?: string | null;

  @Column({ nullable: true })
  brand?: string;

  @Column('simple-array', { nullable: true })
  tags?: string[];

  @Column({ type: 'text', nullable: true })
  shortDescription?: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column('simple-array', { nullable: true })
  images?: string[];

  @Column({ type: 'bigint', nullable: true, transformer: moneyTransformer })
  price?: number;

  @Column({ type: 'bigint', nullable: true, transformer: moneyTransformer })
  salePrice?: number;

  @Column({ length: 8, default: 'GBP' })
  currency: string;

  /** The external page where the customer buys or pays for this offering. */
  @Column({ type: 'varchar', length: 2048 })
  destinationUrl: string;

  /** Customer-facing button label, e.g. "Buy now" or "Click here". */
  @Column({ type: 'varchar', length: 60, nullable: true })
  ctaText?: string | null;

  @Index('IDX_promotion_offers_availability')
  @Column({ type: 'varchar', length: 20, default: 'all' })
  availability: PromotionOfferAvailability;

  /** `public` = every business; `plan_only` = only selected plan variants. */
  @Index('IDX_promotion_offers_visibility')
  @Column({ type: 'varchar', length: 20, default: 'public' })
  visibility: PromotionOfferVisibility;

  /** PlanVariant IDs from /admin/plans, e.g. Gold · Pro. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  allowedPlanVariantIds: string[];

  @Index('IDX_promotion_offers_status')
  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: PromotionOfferStatus;

  @Column({ type: 'timestamptz', nullable: true })
  startDate?: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  endDate?: Date | null;

  @Column({ type: 'text', nullable: true })
  termsAndConditions?: string;

  @Column({ default: false })
  isFeatured: boolean;

  @Column({ type: 'int', default: 0 })
  displayOrder: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, unknown> | null;

  @Column({ type: 'uuid', nullable: true })
  createdById?: string | null;

  @OneToMany(
    () => PromotionOfferBusiness,
    (selection) => selection.offer,
  )
  availableBusinesses?: PromotionOfferBusiness[];

  @OneToMany(
    () => BusinessPromotionOffer,
    (importRecord) => importRecord.offer,
  )
  businessImports?: BusinessPromotionOffer[];
}
