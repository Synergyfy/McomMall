import { Column, Entity, Index } from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { AccessPassSyncStatus } from '../enums/access-pass.enums';

/**
 * Inbound upstream event ledger. `eventId` is the upstream idempotency key;
 * a repeated delivery is acknowledged without re-applying the grant.
 */
@Entity('access_pass_sync_events')
@Index('UQ_access_pass_sync_events_event', ['eventId'], { unique: true })
@Index('IDX_access_pass_sync_events_status', ['status'])
export class AccessPassSyncEvent extends AbstractBaseEntity {
  @ApiProperty()
  @Column({ name: 'event_id', type: 'varchar' })
  eventId: string;

  @ApiProperty({ example: 'access_pass.granted' })
  @Column({ name: 'event_type', type: 'varchar' })
  eventType: string;

  @ApiProperty({ enum: AccessPassSyncStatus })
  @Column({
    type: 'enum',
    enum: AccessPassSyncStatus,
    default: AccessPassSyncStatus.RECEIVED,
  })
  status: AccessPassSyncStatus;

  @ApiProperty()
  @Column({ type: 'jsonb' })
  payload: Record<string, unknown>;

  @ApiProperty({ nullable: true })
  @Column({ type: 'text', nullable: true })
  error: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'processed_at', type: 'timestamptz', nullable: true })
  processedAt: Date | null;
}
