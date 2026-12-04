import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { Plan } from './plan.entity';
import { PlanTierLevel } from './plan-tier-level.entity';
import { PlanPrice } from './plan-price.entity';
import { PlanVariantFeature } from './plan-variant-feature.entity';

export interface PlanVariantQuotas {
  allowProductListing: boolean;
  allowServiceListing: boolean;
  allowCouponCreation: boolean;
  allowVoucherCreation: boolean;
  allowGiftCardCreation: boolean;
  allowLoyaltyPrograms: boolean;
  allowPromotionalProductImports: boolean;
  allowPromotionalServiceImports: boolean;
  maxProducts: number;
  maxServices: number;
  maxCouponTemplates: number;
  maxVoucherTemplates: number;
  maxGiftCardTemplates: number;
  maxLoyaltyPrograms: number;
  maxPromotionalProductImports: number;
  maxPromotionalServiceImports: number;
  maxImagesPerListing: number;
  featuredListingAllowance: number;
}

export interface PlanVariantFeatureFlags {
  priorityInSearch: boolean;
  advancedAnalytics: boolean;
  dedicatedSupport: boolean;
  allowCustomBranding: boolean;
  allowGroupCreation: boolean;
}

export interface PlanVariantConfiguration {
  quotas: PlanVariantQuotas;
  featureFlags: PlanVariantFeatureFlags;
  disabledNavIds?: string[];
}

/**
 * The sellable unit: one plan family × one tier level
 * (e.g. Gold × Pro). Auto-created 3-per-plan; UNIQUE(plan, tier).
 */
@Entity('plan_variants')
@Index(['planId', 'tierLevelId'], { unique: true })
@Index(['planId'])
export class PlanVariant extends AbstractBaseEntity {
  @ApiProperty({ description: 'Owning plan family id' })
  @Column({ name: 'plan_id' })
  planId: string;

  @ManyToOne(() => Plan, (plan) => plan.variants, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'plan_id' })
  plan: Plan;

  @ApiProperty({ description: 'Tier level id (Standard / Pro / Pro+)' })
  @Column({ name: 'tier_level_id' })
  tierLevelId: string;

  @ManyToOne(() => PlanTierLevel, (level) => level.variants)
  @JoinColumn({ name: 'tier_level_id' })
  tierLevel: PlanTierLevel;

  @ApiProperty({ example: true })
  @Column({ default: true })
  isActive: boolean;

  @ApiProperty({
    example: 'mall-pro-plus',
    nullable: true,
    description:
      'MCOM Central plan id used to map a bundled membership package ' +
      '(membership.updated → package.externalPlanId) onto this variant.',
  })
  @Index()
  @Column({ name: 'external_plan_id', type: 'varchar', nullable: true })
  externalPlanId: string | null;

  @ApiProperty({
    description: 'Display-only bullet list for pricing pages',
    example: ['Priority support', 'Advanced analytics'],
    nullable: true,
  })
  @Column({ type: 'simple-array', nullable: true })
  features: string[] | null;

  @ApiProperty({
    description: 'Enforced quotas + feature flags for this variant',
  })
  @Column({ type: 'jsonb' })
  configuration: PlanVariantConfiguration;

  @OneToMany(() => PlanPrice, (price) => price.planVariant)
  prices: PlanPrice[];

  @OneToMany(() => PlanVariantFeature, (link) => link.planVariant)
  variantFeatures: PlanVariantFeature[];
}
