import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { moneyTransformer } from '../../../common/money/money';
import { User } from '../../users/entities/user.entity';

export type CheckoutInstrumentType = 'gift_card' | 'voucher';

/**
 * Checkout guard records for gift cards and vouchers that do not belong to the
 * signed-in shopper.
 *
 * An OTP is emailed to the instrument's owner. Once the shopper enters it we
 * remember the verification for a short window so the quote/checkout calls are
 * authorised, and record which order finally consumed the instrument.
 */
@Entity('instrument_checkout_authorizations')
@Index(
  'UQ_instrument_checkout_auth_instrument_requester',
  ['instrumentType', 'instrumentId', 'requesterId'],
  { unique: true },
)
export class InstrumentCheckoutAuthorization extends AbstractBaseEntity {
  @Column({ name: 'instrument_type', type: 'varchar', length: 20 })
  instrumentType: CheckoutInstrumentType;

  @Column({ name: 'instrument_id', type: 'uuid' })
  instrumentId: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'requester_id' })
  requester?: User;

  @Column({ name: 'requester_id', type: 'uuid' })
  requesterId: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'owner_id' })
  owner?: User | null;

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  ownerId?: string | null;

  @Column({ name: 'owner_email', type: 'varchar', length: 320 })
  ownerEmail: string;

  @Column({ name: 'otp_hash', type: 'varchar', nullable: true })
  otpHash?: string | null;

  @Column({ name: 'otp_expires_at', type: 'timestamptz', nullable: true })
  otpExpiresAt?: Date | null;

  @Column({ name: 'otp_attempts', type: 'int', default: 0 })
  otpAttempts: number;

  @Column({ name: 'verified_at', type: 'timestamptz', nullable: true })
  verifiedAt?: Date | null;

  @Column({
    name: 'verification_expires_at',
    type: 'timestamptz',
    nullable: true,
  })
  verificationExpiresAt?: Date | null;

  @Column({ name: 'used_at', type: 'timestamptz', nullable: true })
  usedAt?: Date | null;

  @Column({ name: 'order_id', type: 'uuid', nullable: true })
  orderId?: string | null;

  @Column({
    name: 'used_amount',
    type: 'bigint',
    nullable: true,
    transformer: moneyTransformer,
  })
  usedAmount?: number | null;
}
