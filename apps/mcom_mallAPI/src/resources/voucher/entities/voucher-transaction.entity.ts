import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  JoinColumn,
} from 'typeorm';
import { moneyTransformer } from '../../../common/money/money';
import { Voucher } from './voucher.entity';
import { User } from '../../users/entities/user.entity';
import { Order } from '../../order/entities/order.entity';
import { Business } from '../../listings/entities/listing.entity';

export enum TransactionType {
  PURCHASE = 'purchase',
  RELOAD = 'reload',
  REDEMPTION = 'redemption',
  REVERSAL = 'reversal',
  REFUND = 'refund',
}

@Entity('voucher_transactions')
export class VoucherTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Voucher, (voucher) => voucher.transactions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'voucherId' })
  voucher: Voucher;

  @Column({ name: 'voucherId', type: 'uuid', nullable: true })
  voucherId?: string;

  @Column({ type: 'bigint', transformer: moneyTransformer })
  amount: number;

  @Column({
    type: 'enum',
    enum: TransactionType,
    default: TransactionType.REDEMPTION,
  })
  type: TransactionType;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ nullable: true })
  notes: string;

  // The staff member who processed the transaction
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'processedById' })
  processedBy: User;

  @Column({ name: 'processedById', type: 'uuid', nullable: true })
  processedById?: string | null;

  /** The user who actually spent from this voucher. */
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'spentById' })
  spentBy?: User;

  @Column({ name: 'spentById', type: 'uuid', nullable: true })
  spentById?: string | null;

  /** The business where the voucher was spent, when applicable. */
  @ManyToOne(() => Business, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'businessId' })
  business?: Business;

  @Column({ name: 'businessId', type: 'uuid', nullable: true })
  businessId?: string | null;

  // The order in which this voucher was used
  @ManyToOne(() => Order, { nullable: true })
  @JoinColumn({ name: 'orderId' })
  order: Order;

  @Column({ name: 'orderId', type: 'uuid', nullable: true })
  orderId?: string | null;

  @Column({ type: 'bigint', comment: 'Balance before the transaction', transformer: moneyTransformer })
  balanceBefore: number;

  @Column({ type: 'bigint', comment: 'Balance after the transaction', transformer: moneyTransformer })
  balanceAfter: number;
}
