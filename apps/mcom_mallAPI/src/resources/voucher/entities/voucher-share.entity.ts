import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { Voucher } from './voucher.entity';
import {
  InstrumentShareRole,
  InstrumentShareStatus,
} from '../../../common/enums/instrument-share.enum';

/**
 * A granted access record on a voucher. Mirrors gift-card sharing:
 * gifts are auto-accepted recipients, shares require friend acceptance.
 */
@Entity('voucher_shares')
@Index('UQ_voucher_shares_voucher_email', ['voucherId', 'email'], {
  unique: true,
})
export class VoucherShare extends AbstractBaseEntity {
  @ManyToOne(() => Voucher, (voucher) => voucher.shares, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'voucher_id' })
  voucher: Voucher;

  @Column({ name: 'voucher_id', type: 'uuid' })
  voucherId: string;

  @Column({ length: 320 })
  email: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user?: User | null;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId?: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: InstrumentShareRole.SHARED,
  })
  role: InstrumentShareRole;

  @Column({
    type: 'varchar',
    length: 20,
    default: InstrumentShareStatus.PENDING,
  })
  status: InstrumentShareStatus;

  @Column({ name: 'invited_by_id', type: 'uuid', nullable: true })
  invitedById?: string | null;

  @Column({ name: 'accepted_at', type: 'timestamp', nullable: true })
  acceptedAt?: Date | null;
}
