import { Column, Entity, Index } from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import {
  AccessPassEmailStatus,
  AccessPassEmailType,
} from '../enums/access-pass.enums';

/**
 * Durable outbox for access-pass email. The business transaction only writes
 * this row; a retrying worker performs the slow, failure-prone SMTP call.
 */
@Entity('access_pass_email_outbox')
@Index('IDX_access_pass_email_outbox_status_next', [
  'status',
  'nextAttemptAt',
])
@Index('UQ_access_pass_email_outbox_dedupe', ['dedupeKey'], { unique: true })
export class AccessPassEmailOutbox extends AbstractBaseEntity {
  @ApiProperty({ enum: AccessPassEmailType })
  @Column({ type: 'enum', enum: AccessPassEmailType })
  type: AccessPassEmailType;

  @ApiProperty({ example: 'business@example.com' })
  @Column({ name: 'recipient_email', type: 'varchar' })
  recipientEmail: string;

  @ApiProperty({ description: 'Prevents duplicate automatic sends' })
  @Column({ name: 'dedupe_key', type: 'varchar' })
  dedupeKey: string;

  @ApiProperty()
  @Column({ type: 'jsonb' })
  payload: Record<string, unknown>;

  @ApiProperty({ enum: AccessPassEmailStatus })
  @Column({
    type: 'enum',
    enum: AccessPassEmailStatus,
    default: AccessPassEmailStatus.PENDING,
  })
  status: AccessPassEmailStatus;

  @ApiProperty({ example: 0 })
  @Column({ type: 'int', default: 0 })
  attempts: number;

  @ApiProperty({ example: 5 })
  @Column({ name: 'max_attempts', type: 'int', default: 5 })
  maxAttempts: number;

  @ApiProperty()
  @Column({
    name: 'next_attempt_at',
    type: 'timestamptz',
    default: () => 'now()',
  })
  nextAttemptAt: Date;

  @ApiProperty({ nullable: true })
  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sentAt: Date | null;
}
