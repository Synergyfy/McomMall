import { Column, Entity, Index } from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { moneyTransformer } from '../../../common/money/money';
import { CapabilityConfig } from '../../capability/interfaces/capability-config.interface';

export enum AccessPassPlanVisibility {
  PUBLIC = 'public',
  HIDDEN = 'hidden',
}

/**
 * Catalogue definition for a prepaid, fixed-duration access pass.
 *
 * Deliberately separate from `plans`/`plan_variants`: an access pass has one
 * price, one duration and one configuration, with no tier levels.
 */
@Entity('access_pass_plans')
@Index('IDX_access_pass_plans_active', ['isActive', 'purchaseEnabled'])
@Index('IDX_access_pass_plans_external', ['externalPlanId'])
export class AccessPassPlan extends AbstractBaseEntity {
  @ApiProperty({ example: 'Summer Boost' })
  @Column()
  name: string;

  @ApiProperty({ example: 'summer-boost', description: 'URL-safe unique slug' })
  @Column({ unique: true })
  slug: string;

  @ApiProperty({ nullable: true })
  @Column({ type: 'text', nullable: true })
  description: string | null;

  @ApiProperty({ example: 0, description: 'One-off price; 0 = free pass' })
  @Column({ type: 'bigint', transformer: moneyTransformer, default: 0 })
  price: number;

  @ApiProperty({ example: 'GBP' })
  @Column({ length: 3, default: 'GBP' })
  currency: string;

  @ApiProperty({ example: 30, description: 'Days of access per grant' })
  @Column({ name: 'duration_days', type: 'int' })
  durationDays: number;

  @ApiProperty({ type: [String], nullable: true })
  @Column({ type: 'simple-array', nullable: true })
  features: string[] | null;

  @ApiProperty({
    description: 'Enforced quotas, feature flags and disabled navigation',
  })
  @Column({ type: 'jsonb' })
  configuration: CapabilityConfig;

  @ApiProperty({ example: true })
  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @ApiProperty({ example: true })
  @Column({ name: 'purchase_enabled', default: true })
  purchaseEnabled: boolean;

  @ApiProperty({ example: true })
  @Column({ name: 'code_redemption_enabled', default: true })
  codeRedemptionEnabled: boolean;

  @ApiProperty({ enum: AccessPassPlanVisibility, example: 'public' })
  @Column({
    type: 'enum',
    enum: AccessPassPlanVisibility,
    default: AccessPassPlanVisibility.PUBLIC,
  })
  visibility: AccessPassPlanVisibility;

  /**
   * True when the plan was created from an upstream payload for a plan that
   * does not exist locally. Snapshot plans are hidden, inactive and cannot be
   * bought or redeemed, but already-granted access is still honoured.
   */
  @ApiProperty({ example: false })
  @Column({ name: 'is_snapshot', default: false })
  isSnapshot: boolean;

  @ApiProperty({
    nullable: true,
    description: 'Central/Rewards plan identifier used for mapping',
  })
  @Column({ name: 'external_plan_id', type: 'varchar', nullable: true })
  externalPlanId: string | null;

  @ApiProperty({ nullable: true })
  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;
}
