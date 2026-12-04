import { Column, Entity, Index } from 'typeorm';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import {
  TakedealsApprovalStatus,
  TakedealsPublicationStatus,
} from '../takedeals.constants';

/**
 * A coupon imported from TakeDeals. Coupons are catalog candidates and are not
 * public until an admin approves and publishes them (directly or via an offer).
 */
@Entity('takedeals_coupons')
export class TakedealsCoupon extends AbstractBaseEntity {
  @Index('IDX_takedeals_coupons_external', { unique: true })
  @Column({ length: 160 })
  externalCouponId: string;

  @Index('IDX_takedeals_coupons_merchant')
  @Column({ type: 'uuid', nullable: true })
  merchantId?: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  externalMerchantId?: string | null;

  @Column({ length: 300 })
  name: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  code?: string | null;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 2048, nullable: true })
  imageUrl?: string | null;

  @Column({ type: 'varchar', length: 2048, nullable: true })
  trackingLink?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  startDate?: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  endDate?: Date | null;

  @Column({ default: true })
  isActive: boolean;

  @Column('simple-array', { nullable: true })
  languageCodes?: string[] | null;

  @Column('simple-array', { nullable: true })
  countryCodes?: string[] | null;

  @Column('simple-array', { nullable: true })
  upstreamCategoryIds?: string[] | null;

  @Column({ type: 'jsonb', nullable: true })
  rawPayload?: Record<string, unknown> | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastSyncedAt?: Date | null;

  @Index('IDX_takedeals_coupons_approval')
  @Column({ type: 'varchar', length: 20, default: 'pending' })
  approvalStatus: TakedealsApprovalStatus;

  @Index('IDX_takedeals_coupons_publication')
  @Column({ type: 'varchar', length: 20, default: 'unpublished' })
  publicationStatus: TakedealsPublicationStatus;

  @Column({ default: false })
  adminDisabled: boolean;

  @Column({ type: 'text', nullable: true })
  reviewNote?: string | null;

  @Column({ type: 'uuid', nullable: true })
  reviewedBy?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt?: Date | null;
}
