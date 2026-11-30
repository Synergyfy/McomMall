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
import { User } from '../../users/entities/user.entity';
import { AccessPassPlan } from './access-pass-plan.entity';
import { AccessPassGrant } from './access-pass-grant.entity';
import { AccessPassCode } from './access-pass-code.entity';
import {
  AccessPassCheckoutStatus,
  AccessPassFulfilmentMode,
  AccessPassProvider,
} from '../enums/access-pass.enums';

/**
 * Idempotent purchase attempt. The row is created before the provider is
 * called so a webhook can finish fulfilment even if the browser closes.
 */
@Entity('access_pass_checkouts')
@Index('UQ_access_pass_checkouts_idempotency', ['idempotencyKey'], {
  unique: true,
})
@Index('IDX_access_pass_checkouts_user_status', ['userId', 'status'])
@Index('IDX_access_pass_checkouts_charge', ['chargeId'])
export class AccessPassCheckout extends AbstractBaseEntity {
  @ApiProperty()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ApiProperty()
  @Column({ name: 'plan_id', type: 'uuid' })
  planId: string;

  @ManyToOne(() => AccessPassPlan, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'plan_id' })
  plan: AccessPassPlan;

  @ApiProperty({ enum: AccessPassProvider })
  @Column({ type: 'enum', enum: AccessPassProvider })
  provider: AccessPassProvider;

  @ApiProperty({ enum: AccessPassCheckoutStatus })
  @Column({
    type: 'enum',
    enum: AccessPassCheckoutStatus,
    default: AccessPassCheckoutStatus.PENDING,
  })
  status: AccessPassCheckoutStatus;

  @ApiProperty({ enum: AccessPassFulfilmentMode })
  @Column({
    name: 'fulfilment_mode',
    type: 'enum',
    enum: AccessPassFulfilmentMode,
    default: AccessPassFulfilmentMode.IMMEDIATE,
  })
  fulfilmentMode: AccessPassFulfilmentMode;

  @ApiProperty({ example: 49.99 })
  @Column({ type: 'bigint', transformer: moneyTransformer })
  amount: number;

  @ApiProperty({ example: 'GBP' })
  @Column({ length: 3, default: 'GBP' })
  currency: string;

  @ApiProperty({ description: 'Stable key for purchase retries' })
  @Column({ name: 'idempotency_key', type: 'varchar' })
  idempotencyKey: string;

  @ApiProperty({ nullable: true, description: 'MCOM Pay charge id' })
  @Column({ name: 'charge_id', type: 'varchar', nullable: true })
  chargeId: string | null;

  @ApiProperty({ nullable: true, description: 'Intent/order/hold id' })
  @Column({ name: 'provider_ref', type: 'varchar', nullable: true })
  providerRef: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'grant_id', type: 'uuid', nullable: true })
  grantId: string | null;

  @ManyToOne(() => AccessPassGrant, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'grant_id' })
  grant: AccessPassGrant | null;

  @ApiProperty({ nullable: true, description: 'Code issued for fulfilmentMode=code' })
  @Column({ name: 'code_id', type: 'uuid', nullable: true })
  codeId: string | null;

  @ManyToOne(() => AccessPassCode, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'code_id' })
  code: AccessPassCode | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'failure_reason', type: 'text', nullable: true })
  failureReason: string | null;

  @ApiProperty({ nullable: true })
  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;
}
