import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { AccessPassGrant } from './access-pass-grant.entity';
import {
  AccessPassGrantEventType,
  AccessPassSource,
} from '../enums/access-pass.enums';

/**
 * Immutable acquisition/audit trail. The active grant row is extended on a
 * renewal, so this table preserves what happened on each purchase, redemption,
 * grant, revocation and expiry.
 */
@Entity('access_pass_grant_events')
@Index('IDX_access_pass_grant_events_grant', ['grantId', 'created_at'])
export class AccessPassGrantEvent extends AbstractBaseEntity {
  @ApiProperty()
  @Column({ name: 'grant_id', type: 'uuid' })
  grantId: string;

  @ManyToOne(() => AccessPassGrant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'grant_id' })
  grant: AccessPassGrant;

  @ApiProperty({ enum: AccessPassGrantEventType })
  @Column({ name: 'event_type', type: 'enum', enum: AccessPassGrantEventType })
  eventType: AccessPassGrantEventType;

  @ApiProperty({ enum: AccessPassSource, nullable: true })
  @Column({ type: 'enum', enum: AccessPassSource, nullable: true })
  source: AccessPassSource | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'code_id', type: 'uuid', nullable: true })
  codeId: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'checkout_id', type: 'uuid', nullable: true })
  checkoutId: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'transaction_id', type: 'varchar', nullable: true })
  transactionId: string | null;

  @ApiProperty({ nullable: true, description: 'Days added by an extension' })
  @Column({ name: 'delta_days', type: 'int', nullable: true })
  deltaDays: number | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'expires_at_before', type: 'timestamptz', nullable: true })
  expiresAtBefore: Date | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'expires_at_after', type: 'timestamptz', nullable: true })
  expiresAtAfter: Date | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'actor_admin_id', type: 'uuid', nullable: true })
  actorAdminId: string | null;

  @ApiProperty({ nullable: true })
  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;
}
