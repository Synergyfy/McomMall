import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { GiftCard } from './gift-card.entity';
import {
  InstrumentShareRole,
  InstrumentShareStatus,
} from '../../../common/enums/instrument-share.enum';

/**
 * A granted access record on a gift card.
 *
 * - Gifts create an auto-accepted `recipient` record at purchase time.
 * - Sharing creates a `pending` record that the invited friend must accept
 *   before they can spend from the card.
 */
@Entity('gift_card_shares')
@Index('UQ_gift_card_shares_card_email', ['giftCardId', 'email'], {
  unique: true,
})
export class GiftCardShare extends AbstractBaseEntity {
  @ManyToOne(() => GiftCard, (giftCard) => giftCard.shares, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'gift_card_id' })
  giftCard: GiftCard;

  @Column({ name: 'gift_card_id', type: 'uuid' })
  giftCardId: string;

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
