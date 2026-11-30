import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { moneyTransformer } from '../../../common/money/money';
import { CapabilityConfig } from '../../capability/interfaces/capability-config.interface';
import { User } from '../../users/entities/user.entity';
import { AccessPassPlan } from './access-pass-plan.entity';
import { AccessPassCode } from './access-pass-code.entity';
import {
  AccessPassGrantStatus,
  AccessPassSource,
} from '../enums/access-pass.enums';

/**
 * The entitlement a user actually holds.
 *
 * Plan values are snapshotted here so a later catalogue edit cannot silently
 * change what someone already bought. There is at most one active grant per
 * `(user, plan)`; renewing the same plan extends that row in place and writes
 * an immutable `access_pass_grant_events` row for the acquisition.
 */
@Entity('access_pass_grants')
@Index('IDX_access_pass_grants_user_status_expiry', [
  'userId',
  'status',
  'expiresAt',
])
@Index('IDX_access_pass_grants_plan', ['planId'])
@Index('IDX_access_pass_grants_transaction', ['transactionId'])
@Index('IDX_access_pass_grants_source', ['source'])
@Index('UQ_access_pass_grants_active_plan', ['userId', 'planId'], {
  unique: true,
  where: `"status" = 'active'`,
})
export class AccessPassGrant extends AbstractBaseEntity {
  @ApiProperty({ description: 'Local user that owns the entitlement' })
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ApiProperty({ nullable: true, description: 'Origin catalogue plan' })
  @Column({ name: 'plan_id', type: 'uuid', nullable: true })
  planId: string | null;

  @ManyToOne(() => AccessPassPlan, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'plan_id' })
  plan: AccessPassPlan | null;

  @ApiProperty({ nullable: true, description: 'Code used, when source=code' })
  @Column({ name: 'code_id', type: 'uuid', nullable: true })
  codeId: string | null;

  @ManyToOne(() => AccessPassCode, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'code_id' })
  code: AccessPassCode | null;

  @ApiProperty({ enum: AccessPassSource, example: 'purchase' })
  @Column({ type: 'enum', enum: AccessPassSource })
  source: AccessPassSource;

  @ApiProperty({ enum: AccessPassGrantStatus, example: 'active' })
  @Column({
    type: 'enum',
    enum: AccessPassGrantStatus,
    default: AccessPassGrantStatus.ACTIVE,
  })
  status: AccessPassGrantStatus;

  @ApiProperty({ example: '2026-11-30T10:00:00Z' })
  @Column({ name: 'starts_at', type: 'timestamptz' })
  startsAt: Date;

  @ApiProperty({ example: '2026-12-30T10:00:00Z' })
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  // ── Snapshot of the plan at grant time ────────────────────────────────────
  @ApiProperty({ example: 'Summer Boost' })
  @Column({ name: 'plan_name' })
  planName: string;

  @ApiProperty({ example: 30 })
  @Column({ name: 'duration_days', type: 'int' })
  durationDays: number;

  @ApiProperty({ type: [String], nullable: true })
  @Column({ type: 'simple-array', nullable: true })
  features: string[] | null;

  @ApiProperty({ description: 'Frozen quotas, flags and disabled navigation' })
  @Column({ type: 'jsonb' })
  configuration: CapabilityConfig;

  @ApiProperty({ example: 0 })
  @Column({ type: 'bigint', transformer: moneyTransformer, default: 0 })
  price: number;

  @ApiProperty({ example: 'GBP' })
  @Column({ length: 3, default: 'GBP' })
  currency: string;

  @ApiProperty({
    nullable: true,
    description: 'Payment reference or upstream namespace (CENTRAL-...)',
  })
  @Column({ name: 'transaction_id', type: 'varchar', nullable: true })
  transactionId: string | null;

  @ApiProperty({ nullable: true, example: 'stripe' })
  @Column({ name: 'payment_provider', type: 'varchar', nullable: true })
  paymentProvider: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'granted_by_admin_id', type: 'uuid', nullable: true })
  grantedByAdminId: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'revoked_reason', type: 'text', nullable: true })
  revokedReason: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'revoked_by_admin_id', type: 'uuid', nullable: true })
  revokedByAdminId: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'external_plan_id', type: 'varchar', nullable: true })
  externalPlanId: string | null;

  @ApiProperty({ nullable: true })
  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;
}
