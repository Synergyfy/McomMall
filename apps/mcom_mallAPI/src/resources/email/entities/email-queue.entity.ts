import { Column, Entity, Index } from 'typeorm';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';

export enum EmailQueueStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  SENT = 'SENT',
  FAILED = 'FAILED',
}

export enum EmailQueueType {
  GIFT_CARD_DELIVERY = 'GIFT_CARD_DELIVERY',
  VOUCHER_DELIVERY = 'VOUCHER_DELIVERY',
  INSTRUMENT_SHARE_INVITE = 'INSTRUMENT_SHARE_INVITE',
  INSTRUMENT_CODE_OTP = 'INSTRUMENT_CODE_OTP',
  INSTRUMENT_USE_OTP = 'INSTRUMENT_USE_OTP',
  ORDER_RECEIPT = 'ORDER_RECEIPT',
}

/**
 * Durable outbox for business-triggered emails.
 *
 * API requests only insert a row here; the worker performs the Resend/SMTP
 * call in the background, retries with backoff and honours `nextAttemptAt`
 * for scheduled deliveries.
 */
@Entity('email_queue')
@Index('IDX_email_queue_status_next', ['status', 'nextAttemptAt'])
@Index('UQ_email_queue_dedupe', ['dedupeKey'], { unique: true })
export class EmailQueue extends AbstractBaseEntity {
  @Column({ type: 'varchar', length: 50 })
  type: EmailQueueType;

  @Column({ name: 'recipient_email', type: 'varchar', length: 320 })
  recipientEmail: string;

  @Column({ name: 'dedupe_key', type: 'varchar', nullable: true })
  dedupeKey: string | null;

  @Column({ type: 'jsonb' })
  payload: Record<string, any>;

  @Column({
    type: 'varchar',
    length: 20,
    default: EmailQueueStatus.PENDING,
  })
  status: EmailQueueStatus;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ name: 'max_attempts', type: 'int', default: 5 })
  maxAttempts: number;

  @Column({
    name: 'next_attempt_at',
    type: 'timestamptz',
    default: () => 'now()',
  })
  nextAttemptAt: Date;

  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sentAt: Date | null;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError: string | null;
}
