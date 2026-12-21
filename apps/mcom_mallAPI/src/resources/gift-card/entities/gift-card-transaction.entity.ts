import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { moneyTransformer } from '../../../common/money/money';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { GiftCard } from './gift-card.entity';
import { Order } from '../../order/entities/order.entity';
import { User } from '../../users/entities/user.entity';
import { Business } from '../../listings/entities/listing.entity';

export enum GiftCardTransactionType {
  PURCHASE = 'PURCHASE',
  REDEEM = 'REDEEM',
  REFUND = 'REFUND',
  RELOAD = 'RELOAD',
  ADJUSTMENT = 'ADJUSTMENT',
  EXPIRY = 'EXPIRY',
}

@Entity('gift_card_transactions')
export class GiftCardTransaction extends AbstractBaseEntity {
  @ManyToOne(() => GiftCard, (giftCard) => giftCard.transactions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'giftCardId' })
  giftCard: GiftCard;

  @Column()
  giftCardId: string;

  @ManyToOne(() => Order, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'orderId' })
  order?: Order;

  @Column({ nullable: true })
  orderId?: string;

  @Column({ type: 'bigint', transformer: moneyTransformer })
  amount: number;

  @Column({
    type: 'enum',
    enum: GiftCardTransactionType,
  })
  type: GiftCardTransactionType;

  @Column({ type: 'text', nullable: true })
  notes: string;

  /** Staff member / admin who performed a manual adjustment. */
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'processedById' })
  processedBy?: User;

  @Column({ nullable: true })
  processedById?: string;

  /** The user who actually spent from this gift card (redemption/booking). */
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'spentById' })
  spentBy?: User;

  @Column({ name: 'spentById', type: 'uuid', nullable: true })
  spentById?: string | null;

  /** The business where the gift card was spent, when applicable. */
  @ManyToOne(() => Business, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'businessId' })
  business?: Business;

  @Column({ name: 'businessId', type: 'uuid', nullable: true })
  businessId?: string | null;
}
