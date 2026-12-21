import {
  Column,
  Entity,
  OneToMany,
  OneToOne,
  AfterLoad,
  BeforeInsert,
  BeforeUpdate,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { AdminRole } from '../../admin-roles/entities/admin-role.entity';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { Offer } from '../../offer/entities/offer.entity';
import { UserRole } from '../../../common/role.enum';
import { Business } from '../../listings/entities/listing.entity';
import { Coupon } from '../../coupon/entities/coupon.entity';
import { Review } from '../../reviews/entities/review.entity';
import { Social } from './social.entity';
import { Transaction } from '../../transaction/entities/transaction.entity';
import { Wallet } from '../../wallet/entities/wallet.entity';
import { Voucher } from '../../voucher/entities/voucher.entity';
import { VoucherProduct } from '../../voucher/entities/voucher-product.entity';
import { ServiceProviderProfile } from '../../service-provider-profile/entities/service-provider-profile.entity';
import { Membership } from '../../membership/entities/membership.entity';
import { ShippingAddress } from '../../shipping-address/entities/shipping-address.entity';
import { Expose } from 'class-transformer';

@Entity('users')
export class User extends AbstractBaseEntity {
  @Column()
  firstName: string;

  @Column()
  lastName: string;

  @Column({ nullable: true })
  fullName: string;

  @Column({ unique: true })
  email: string;

  @Column({ unique: true })
  phoneNumber: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isSuperUser: boolean;

  @Column({ default: false })
  isEmailVerified: boolean;

  @Column({ type: 'enum', enum: UserRole })
  role: UserRole;

  @Column({ type: 'uuid', nullable: true })
  adminRoleId?: string | null;

  @ManyToOne(() => AdminRole, (adminRole) => adminRole.members, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'adminRoleId' })
  adminRole?: AdminRole | null;

  @Column({ nullable: true })
  profilePictureUrl?: string;

  @Column({ select: false })
  password: string;

  @Expose()
  name: string;

  @AfterLoad()
  populateName() {
    this.name = `${this.firstName} ${this.lastName}`;
  }

  @BeforeInsert()
  @BeforeUpdate()
  updateFullName() {
    this.fullName = `${this.firstName} ${this.lastName}`;
  }

  @OneToMany(() => Business, (business) => business.user)
  businesses: Business[];

  // @OneToMany(() => Coupon, (coupon) => coupon.owner)
  // coupons: Coupon[];

  // @OneToMany(() => Coupon, (coupon) => coupon.buyer)
  // purchasedCoupons: Coupon[];

  // @OneToMany(() => CouponProduct, (couponProduct) => couponProduct.user)
  // couponProducts: CouponProduct[];

  @OneToMany(() => Review, (review) => review.user)
  reviews: Review[];

  @OneToOne(() => Social, (socials) => socials.user, { cascade: true })
  socials: Social;

  @OneToMany(() => Transaction, (transaction) => transaction.user)
  transactions: Transaction[];

  @Column({ type: 'int', default: 0 })
  points: number;

  @OneToOne(() => Wallet, (wallet) => wallet.user, { cascade: true })
  wallet: Wallet;

  @OneToMany(() => Voucher, (voucher) => voucher.buyer)
  purchasedVouchers: Voucher[];

  @OneToMany(() => VoucherProduct, (voucherProduct) => voucherProduct.user)
  voucherProducts: VoucherProduct[];

  @OneToMany(() => Voucher, (voucher) => voucher.owner)
  vouchers: Voucher[];

  @OneToMany(() => Offer, (offer) => offer.user)
  offers: Offer[];

  @OneToOne(
    () => ServiceProviderProfile,
    (serviceProviderProfile) => serviceProviderProfile.user,
    { cascade: true },
  )
  serviceProviderProfile: ServiceProviderProfile;

  @OneToOne(() => Membership, (membership) => membership.user, {
    cascade: true,
  })
  membership: Membership;

  @OneToMany(() => ShippingAddress, (address) => address.user)
  shippingAddresses: ShippingAddress[];

  @Column({ default: true })
  giftCard: boolean;

  @Column({ default: true })
  voucher: boolean;

  @Column({ nullable: true })
  lastLogin: Date;

  @Column({ nullable: true })
  centralUserId: string;

  /** Timestamp of the last successful OTP verification for revealing a code. */
  @Column({ name: 'instrument_code_verified_at', type: 'timestamptz', nullable: true })
  instrumentCodeVerifiedAt?: Date | null;

  @Column({ name: 'instrument_code_otp_hash', type: 'varchar', nullable: true })
  instrumentCodeOtpHash?: string | null;

  @Column({ name: 'instrument_code_otp_expires_at', type: 'timestamptz', nullable: true })
  instrumentCodeOtpExpiresAt?: Date | null;

  @Column({ name: 'instrument_code_otp_sent_at', type: 'timestamptz', nullable: true })
  instrumentCodeOtpSentAt?: Date | null;

  @Column({ name: 'instrument_code_otp_attempts', type: 'int', default: 0 })
  instrumentCodeOtpAttempts?: number;

  @Column({ type: 'text', nullable: true })
  centralRefreshToken: string | null;

  // -------------------------------------------------------------------------
  // MCOM Central identity mirror
  // -------------------------------------------------------------------------
  // MCOM Central is the source of truth for identity and business details.
  // These columns hold the canonical central values so the mall can render a
  // complete profile without calling Central on every page load.
  @Column({ nullable: true })
  jobTitle?: string | null;

  @Column({ nullable: true })
  address?: string | null;

  @Column({ nullable: true })
  postcode?: string | null;

  @Column({ nullable: true })
  country?: string | null;

  @Column({ default: false })
  isAffiliate: boolean;

  /** Full canonical SSO identity payload (all role profiles). */
  @Column({ type: 'jsonb', nullable: true })
  centralProfile?: Record<string, unknown> | null;

  @Column({ type: 'timestamptz', nullable: true })
  centralProfileSyncedAt?: Date | null;

  /**
   * Set when Central publishes `profile.deleted` for this account. The local
   * account and its data are retained (never hard-deleted); this marker is the
   * single source of truth for blocking sign-in and public visibility. A later
   * `profile.updated` (Central restore) clears it.
   */
  @Column({ type: 'timestamptz', nullable: true })
  centralDeletedAt?: Date | null;

  @Column({ type: 'int', default: 100 })
  trustScore: number;

  @Column({ unique: true, nullable: true })
  referralCode: string;

  @Column({ nullable: true })
  referredById: string;

  @ManyToOne(() => User, (user) => user.referredUsers)
  @JoinColumn({ name: 'referredById' })
  referredBy: User;

  @OneToMany(() => User, (user) => user.referredBy)
  referredUsers: User[];
}
