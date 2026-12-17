import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  Repository,
  EntityManager,
  In,
  Like,
} from 'typeorm';
import { randomUUID } from 'crypto';
import { Wallet } from './entities/wallet.entity';
import { User } from '../users/entities/user.entity';
import { PaymentProviderService } from '../payments/services/payment-provider.service';
import { PaymentOrchestratorService } from '../payments/services/payment-orchestrator.service';
import { InitiateFundingDto } from './dto/initiate-funding.dto';
import {
  OrderPayment,
  PaymentMethod,
} from '../order/entities/order-payment.entity';
import { VerifyFundingDto } from './dto/verify-funding.dto';
import { Order } from '../order/entities/order.entity';
import {
  WalletTransaction,
  WalletTransactionType,
} from './entities/wallet-transaction.entity';
import { GiftCardService } from '../gift-card/gift-card.service';
import { VoucherService } from '../voucher/voucher.service';
import { CouponService } from '../coupon/coupon.service';
import { OrderService } from '../order/order.service';
import { CreditEarningDto } from './dto/credit-earning.dto';
import { BookingService } from '../booking/booking.service';
import { ServiceBooking } from '../booking/entities/service-booking.entity';
import { Withdrawal, WithdrawalStatus } from './entities/withdrawal.entity';
import { RequestWithdrawalDto } from './dto/request-withdrawal.dto';

import {
  McomWalletError,
  McomWalletService,
} from '../payments/services/mcom-wallet.service';

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    @InjectRepository(Wallet)
    private readonly walletRepository: Repository<Wallet>,
    @InjectRepository(WalletTransaction)
    private readonly walletTransactionRepository: Repository<WalletTransaction>,
    @InjectRepository(Withdrawal)
    private readonly withdrawalRepository: Repository<Withdrawal>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @Inject(forwardRef(() => OrderService))
    private readonly orderService: OrderService,
    @Inject(forwardRef(() => GiftCardService))
    private readonly giftCardService: GiftCardService,
    @Inject(forwardRef(() => VoucherService))
    private readonly voucherService: VoucherService,
    @Inject(forwardRef(() => CouponService))
    private readonly couponService: CouponService,
    @Inject(forwardRef(() => BookingService))
    private readonly bookingService: BookingService,
    private readonly paymentProviderService: PaymentProviderService,
    private readonly paymentOrchestrator: PaymentOrchestratorService,
    private readonly mcomWalletService: McomWalletService,
    private readonly dataSource: DataSource,
  ) {}

  async getWallet(userId: string): Promise<Wallet> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['wallet'],
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.wallet) {
      const orders = await this.orderService.getOrdersForOwner(userId, {
        page: 1,
        limit: 1000,
      });
      user.wallet.totalOrders = orders.meta.totalItems;
      await this.walletRepository.save(user.wallet);
      return user.wallet;
    }

    return this.dataSource.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);

      const orders = await this.orderService.getOrdersForOwner(userId, {
        page: 1,
        limit: 1000,
      });
      const giftCardStats = await this.giftCardService.getOwnerStats(userId);
      const voucherStats =
        await this.voucherService.getSummaryStatistics(userId);
      const couponStats = await this.couponService.getSummaryStatistics(userId);
      const completedBookings =
        await this.bookingService.getCompletedBookingsForOwner(userId);

      const earningsFromOrders = orders.data.reduce(
        (sum, order) => sum + Number(order.total),
        0,
      );
      const earningsFromGiftCard = giftCardStats.totalSold;
      const earningsFromVoucher = voucherStats.totalSold;
      const earningsFromCoupons = couponStats.totalSold;
      const earningsFromBookings = completedBookings.reduce(
        (sum, booking) => sum + Number(booking.payment.amount),
        0,
      );

      const newWallet = walletRepo.create({
        user,
        balance: 0,
        earningsBalance:
          earningsFromOrders +
          earningsFromGiftCard +
          earningsFromVoucher +
          earningsFromCoupons +
          earningsFromBookings,
        spendableBalance: 0,
        totalOrders: orders.meta.totalItems,
        earningsFromOrders,
        earningsFromGiftCard,
        earningsFromVoucher,
        earningsFromCoupons,
        earningsFromBookings,
      });

      const savedWallet = await walletRepo.save(newWallet);

      if (earningsFromOrders > 0) {
        await this.createTransaction(
          savedWallet,
          earningsFromOrders,
          WalletTransactionType.EARNING_ORDER,
          'Backfilled order earnings',
          savedWallet.earningsBalance,
          manager,
        );
      }
      if (earningsFromGiftCard > 0) {
        await this.createTransaction(
          savedWallet,
          earningsFromGiftCard,
          WalletTransactionType.EARNING_GIFT_CARD,
          'Backfilled gift card earnings',
          savedWallet.earningsBalance,
          manager,
        );
      }
      if (earningsFromVoucher > 0) {
        await this.createTransaction(
          savedWallet,
          earningsFromVoucher,
          WalletTransactionType.EARNING_VOUCHER,
          'Backfilled voucher earnings',
          savedWallet.earningsBalance,
          manager,
        );
      }
      if (newWallet.earningsFromBookings > 0) {
        await this.createTransaction(
          savedWallet,
          newWallet.earningsFromBookings,
          WalletTransactionType.EARNING_BOOKING,
          'Backfilled booking earnings',
          savedWallet.earningsBalance,
          manager,
        );
      }

      return savedWallet;
    });
  }

  /**
   * Returns the wallet shown on the dashboard.
   *
   * The MCOM Central wallet is the single source of truth. Balance reads are
   * intentionally NOT gated by MCOM_WALLET_ENABLED: that flag only controls
   * whether new wallet payments (holds/debits) are allowed. A misconfigured
   * flag must never make an existing balance look like zero.
   */
  async getWalletDetails(
    userId: string,
    centralUserIdHint?: string,
  ): Promise<any> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    const topUpUrl = this.mcomWalletService.getTopUpUrl();
    const walletEnabled = this.mcomWalletService.isEnabled();
    const centralUserId =
      user?.centralUserId || centralUserIdHint || null;

    const emptyWallet = (status: string) => ({
      id: user?.id || userId,
      balance: null,
      spendableBalance: null,
      earningsBalance: '0',
      pendingBalance: '0',
      earningsFromOrders: '0',
      earningsFromGiftCard: '0',
      earningsFromVoucher: '0',
      earningsFromCoupons: '0',
      earningsFromBookings: '0',
      currency: 'MCOM',
      status,
    });

    if (!centralUserId) {
      return {
        success: false,
        balance: null,
        availableBalance: null,
        currency: 'MCOM',
        status: 'UNLINKED',
        centralUserId: null,
        topUpUrl,
        transactionHistory: [],
        lastSyncedAt: null,
        errorCode: 'WALLET_NOT_LINKED',
        message:
          'MCOM Wallet is not linked. Please log in via MCOM SSO to link your central wallet.',
        centralWallet: {
          enabled: walletEnabled,
          linked: false,
          centralUserId: null,
          message:
            'Please log in via MCOM SSO to link your central wallet.',
          topUpUrl,
        },
        wallet: emptyWallet('UNLINKED'),
      };
    }

    try {
      const centralBalance =
        await this.mcomWalletService.getBalance(centralUserId);

      if (!centralBalance || centralBalance.success !== true) {
        throw new McomWalletError(
          'WALLET_BALANCE_UNAVAILABLE',
          'MCOM Central returned an unsuccessful balance response.',
          502,
        );
      }

      let transactions: any[] = [];
      let transactionHistoryError: string | undefined;
      try {
        const centralTxns = await this.mcomWalletService.getTransactions(
          centralUserId,
          { limit: 50 },
        );
        transactions = (centralTxns?.data || []).map((tx: any) => ({
          id: tx.id,
          createdAt: tx.createdAt,
          updatedAt: tx.createdAt,
          deletedAt: null,
          amount: String(tx.amount),
          type: tx.category || tx.type,
          description:
            tx.description || `${tx.type} (${tx.category || 'MCOM'})`,
          balanceAfter: String(tx.balanceAfter ?? tx.amount),
          reference: tx.reference,
          status: tx.status,
        }));
      } catch (err) {
        transactionHistoryError = this.describeWalletError(err).message;
        this.logger.warn(
          `Could not load wallet transactions for user ${userId} ` +
            `(centralUserId=${centralUserId}): ${transactionHistoryError}`,
        );
      }

      const currency = centralBalance.currency || 'MCOM';

      return {
        success: true,
        balance: centralBalance.balance,
        availableBalance: centralBalance.availableBalance,
        currency,
        status: centralBalance.status,
        centralUserId,
        topUpUrl,
        transactionHistory: transactions,
        ...(transactionHistoryError ? { transactionHistoryError } : {}),
        lastSyncedAt: new Date().toISOString(),
        centralWallet: {
          enabled: walletEnabled,
          linked: true,
          centralUserId,
          balance: centralBalance.balance,
          availableBalance: centralBalance.availableBalance,
          currency,
          status: centralBalance.status,
          topUpUrl,
        },
        wallet: {
          id: user?.id || userId,
          balance: String(centralBalance.balance),
          spendableBalance: String(centralBalance.availableBalance),
          earningsBalance: '0',
          pendingBalance: '0',
          earningsFromOrders: '0',
          earningsFromGiftCard: '0',
          earningsFromVoucher: '0',
          earningsFromCoupons: '0',
          earningsFromBookings: '0',
          currency,
          status: centralBalance.status,
        },
      };
    } catch (err) {
      const { code, message } = this.describeWalletError(err);
      this.logger.error(
        `Failed to load MCOM wallet for user ${userId} ` +
          `(centralUserId=${centralUserId}): ${code} - ${message}`,
      );

      return {
        success: false,
        balance: null,
        availableBalance: null,
        currency: 'MCOM',
        status: 'UNAVAILABLE',
        centralUserId,
        topUpUrl,
        transactionHistory: [],
        lastSyncedAt: null,
        errorCode: code,
        message:
          'Unable to load your MCOM wallet balance right now. Please retry.',
        centralWallet: {
          enabled: walletEnabled,
          linked: true,
          centralUserId,
          message:
            'Unable to load your MCOM wallet balance right now. Please retry.',
          topUpUrl,
        },
        wallet: emptyWallet('UNAVAILABLE'),
      };
    }
  }

  private describeWalletError(err: unknown): {
    code: string;
    message: string;
  } {
    if (err instanceof McomWalletError) {
      return { code: err.code, message: err.message };
    }
    if (err instanceof Error) {
      return { code: 'WALLET_UNAVAILABLE', message: err.message };
    }
    return {
      code: 'WALLET_UNAVAILABLE',
      message: 'Unable to reach MCOM Central.',
    };
  }

  async creditEarning(
    creditEarningDto: CreditEarningDto,
    externalManager?: EntityManager,
  ): Promise<Wallet> {
    const { userId, amount, type, description } = creditEarningDto;

    const execute = async (manager: EntityManager) => {
      const walletRepo = manager.getRepository(Wallet);
      const userRepo = manager.getRepository(User);
      const user = await userRepo.findOneBy({ id: userId });
      if (!user) {
        throw new NotFoundException('User not found');
      }

      let wallet = await walletRepo.findOne({
        where: { user: { id: userId } },
        lock: { mode: 'pessimistic_write' },
      });

      if (!wallet) {
        wallet = walletRepo.create({
          user,
          balance: 0,
          earningsBalance: 0,
          spendableBalance: 0,
          pendingBalance: 0,
          earningsFromOrders: 0,
          earningsFromGiftCard: 0,
          earningsFromVoucher: 0,
        });
      }

      if (type === WalletTransactionType.EARNING_BOOKING) {
        wallet.pendingBalance = Number(wallet.pendingBalance) + amount;
      } else {
        wallet.earningsBalance = Number(wallet.earningsBalance) + amount;
        if (type === WalletTransactionType.EARNING_ORDER) {
          wallet.earningsFromOrders =
            Number(wallet.earningsFromOrders) + amount;
        } else if (type === WalletTransactionType.EARNING_GIFT_CARD) {
          wallet.earningsFromGiftCard =
            Number(wallet.earningsFromGiftCard) + amount;
        } else if (type === WalletTransactionType.EARNING_VOUCHER) {
          wallet.earningsFromVoucher =
            Number(wallet.earningsFromVoucher) + amount;
        } else if (type === WalletTransactionType.EARNING_COUPON) {
          wallet.earningsFromCoupons =
            Number(wallet.earningsFromCoupons) + amount;
        } else if (type === WalletTransactionType.EARNING_TERMINAL_CASHBACK) {
          wallet.earningsFromTerminalCashback =
            Number(wallet.earningsFromTerminalCashback) + amount;
          // Cashback is spending power, not withdrawable cash.
          wallet.lockedCashbackBalance =
            Number(wallet.lockedCashbackBalance ?? 0) + amount;
        }
      }

      const savedWallet = await walletRepo.save(wallet);

      await this.createTransaction(
        savedWallet,
        amount,
        type,
        description,
        type === WalletTransactionType.EARNING_BOOKING
          ? savedWallet.pendingBalance
          : savedWallet.earningsBalance,
        manager,
      );

      return savedWallet;
    };

    if (externalManager) {
      return execute(externalManager);
    }
    return this.dataSource.transaction(execute);
  }

  async releaseBookingPayment(bookingId: string): Promise<Wallet> {
    const booking = await this.dataSource.manager.findOne(ServiceBooking, {
      where: { id: bookingId },
      relations: [
        'payment',
        'service',
        'service.business',
        'service.business.user',
      ],
    });

    if (!booking) {
      throw new NotFoundException('Booking not found.');
    }

    // Bundled service bookings are paid through the parent order and do not
    // have their own ServicePayment row. Release the amount that was credited
    // to pending at payment time (providerAmount), falling back to the legacy
    // payment amount for older rows.
    const amount = Number(booking.providerAmount || booking.payment?.amount || 0);
    if (!amount) {
      throw new BadRequestException(
        'This booking has no provider amount to release.',
      );
    }
    const userId = booking.service.business.user.id;

    return this.dataSource.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const wallet = await walletRepo.findOne({
        where: { user: { id: userId } },
      });

      if (!wallet) {
        throw new NotFoundException('Wallet not found.');
      }

      wallet.pendingBalance = Number(wallet.pendingBalance) - amount;
      wallet.earningsBalance = Number(wallet.earningsBalance) + amount;
      wallet.earningsFromBookings =
        Number(wallet.earningsFromBookings) + amount;

      const savedWallet = await walletRepo.save(wallet);

      await this.createTransaction(
        savedWallet,
        amount,
        WalletTransactionType.BOOKING_PAYMENT_RELEASED,
        `Released payment for booking #${booking.id}`,
        savedWallet.earningsBalance,
        manager,
      );

      return savedWallet;
    });
  }

  /**
   * Reverse the provider's **local** booking earnings when a booking is
   * refunded. Money paid through MCOM Pay splits is reversed by MCOM itself,
   * so only the un-split remainder credited by this ledger is removed.
   */
  async reverseBookingEarnings(
    bookingId: string,
    amount: number,
    manager?: EntityManager,
  ): Promise<void> {
    if (!Number.isFinite(amount) || amount <= 0) return;

    const execute = async (mgr: EntityManager) => {
      const booking = await mgr.findOne(ServiceBooking, {
        where: { id: bookingId },
        relations: ['service', 'service.business', 'service.business.user'],
      });
      const providerId = booking?.service?.business?.user?.id;
      if (!booking || !providerId) return;

      const walletRepo = mgr.getRepository(Wallet);
      const wallet = await walletRepo.findOne({
        where: { user: { id: providerId } },
        lock: { mode: 'pessimistic_write' },
      });
      if (!wallet) return;

      let remaining = Number(amount.toFixed(2));
      const pending = Number(wallet.pendingBalance || 0);
      const fromPending = Math.min(pending, remaining);
      wallet.pendingBalance = Number((pending - fromPending).toFixed(2));
      remaining = Number((remaining - fromPending).toFixed(2));

      if (remaining > 0) {
        const earnings = Number(wallet.earningsBalance || 0);
        const fromEarnings = Math.min(earnings, remaining);
        wallet.earningsBalance = Number((earnings - fromEarnings).toFixed(2));
        wallet.earningsFromBookings = Math.max(
          0,
          Number((Number(wallet.earningsFromBookings || 0) - fromEarnings).toFixed(2)),
        );
        remaining = Number((remaining - fromEarnings).toFixed(2));
      }

      if (remaining > 0.001) {
        // The provider already withdrew part of the local earnings. Clamp at
        // zero and flag for operations instead of creating a negative balance.
        this.logger.warn(
          `Booking ${bookingId} refund could not reverse £${remaining.toFixed(
            2,
          )} of local provider earnings (already withdrawn/spent).`,
        );
      }

      const saved = await walletRepo.save(wallet);
      await this.createTransaction(
        saved,
        -Number((amount - remaining).toFixed(2)),
        WalletTransactionType.ADJUSTMENT,
        `Reversed local provider earnings for refunded booking #${bookingId}`,
        Number(saved.earningsBalance) + Number(saved.pendingBalance),
        mgr,
      );
    };

    if (manager) {
      await execute(manager);
    } else {
      await this.dataSource.transaction(execute);
    }
  }

  /**
   * Reverse the local seller earnings recorded for an order.
   *
   * MCOM reverses the split/cash portion itself; this removes only the
   * earnings rows the Mall credited locally (products, gift-card purchases and
   * bundled service bookings). Idempotent: a second call sees the reversal
   * transaction and does nothing.
   */
  async reverseOrderEarnings(
    orderId: string,
    bookingIds: string[] = [],
    manager?: EntityManager,
  ): Promise<void> {
    const description = `Reversed local earnings for refunded order #${orderId}`;
    const execute = async (mgr: EntityManager) => {
      const transactionRepo = mgr.getRepository(WalletTransaction);
      const already = await transactionRepo.findOne({
        where: { description },
      });
      if (already) return;

      const bookingDescriptions = bookingIds.map(
        (bookingId) => `Pending payment in escrow for booking #${bookingId}`,
      );
      const rows = await transactionRepo.find({
        where: [
          {
            type: WalletTransactionType.EARNING_ORDER,
            description: Like(`Earnings from order #${orderId}%`),
          },
          ...(bookingDescriptions.length > 0
            ? [
                {
                  type: WalletTransactionType.EARNING_BOOKING,
                  description: In(bookingDescriptions),
                },
              ]
            : []),
        ],
        relations: ['wallet'],
      });
      if (rows.length === 0) return;

      const byWallet = new Map<string, WalletTransaction[]>();
      for (const row of rows) {
        const walletId = row.wallet?.id;
        if (!walletId) continue;
        const list = byWallet.get(walletId) ?? [];
        list.push(row);
        byWallet.set(walletId, list);
      }

      const walletRepo = mgr.getRepository(Wallet);
      for (const [walletId, transactions] of byWallet) {
        const amount = transactions.reduce(
          (sum, row) => sum + Number(row.amount),
          0,
        );
        if (amount <= 0) continue;

        const wallet = await walletRepo.findOne({
          where: { id: walletId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!wallet) continue;

        let remaining = Number(amount.toFixed(2));
        const pending = Number(wallet.pendingBalance || 0);
        const fromPending = Math.min(pending, remaining);
        wallet.pendingBalance = Number((pending - fromPending).toFixed(2));
        remaining = Number((remaining - fromPending).toFixed(2));

        if (remaining > 0) {
          const earnings = Number(wallet.earningsBalance || 0);
          const fromEarnings = Math.min(earnings, remaining);
          wallet.earningsBalance = Number((earnings - fromEarnings).toFixed(2));
          wallet.earningsFromOrders = Math.max(
            0,
            Number(
              (
                Number(wallet.earningsFromOrders || 0) - fromEarnings
              ).toFixed(2),
            ),
          );
          remaining = Number((remaining - fromEarnings).toFixed(2));
        }

        if (remaining > 0.001) {
          this.logger.warn(
            `Order ${orderId} refund could not reverse £${remaining.toFixed(
              2,
            )} of seller earnings (already withdrawn/spent).`,
          );
        }

        const saved = await walletRepo.save(wallet);
        await this.createTransaction(
          saved,
          -Number((amount - remaining).toFixed(2)),
          WalletTransactionType.ADJUSTMENT,
          description,
          Number(saved.earningsBalance) + Number(saved.pendingBalance),
          mgr,
        );
      }
    };

    if (manager) {
      await execute(manager);
    } else {
      await this.dataSource.transaction(execute);
    }
  }

  async getTransactionHistory(walletId: string): Promise<WalletTransaction[]> {
    return this.walletTransactionRepository.find({
      where: { wallet: { id: walletId } },
      order: { created_at: 'DESC' },
    });
  }

  async initiateWalletFunding(
    initiateDto: InitiateFundingDto,
    userId: string,
  ): Promise<{
    clientSecret?: string;
    orderId?: string;
    approvalUrl?: string | null;
    provider: PaymentMethod;
  }> {
    if (initiateDto.amount < 10) {
      throw new BadRequestException('Minimum funding amount is 10 GBP');
    }
    if (initiateDto.amount > 500) {
      throw new BadRequestException('Maximum funding amount is 500 GBP');
    }
    if (
      initiateDto.paymentProvider !== PaymentMethod.STRIPE &&
      initiateDto.paymentProvider !== PaymentMethod.PAYPAL
    ) {
      throw new BadRequestException(
        'Wallet top-ups support card or PayPal only.',
      );
    }
    const fundUser = await this.userRepository.findOne({
      where: { id: userId },
      select: ['id', 'centralUserId'],
    });
    const centralUserId = fundUser?.centralUserId?.trim();
    if (!centralUserId) {
      throw new BadRequestException(
        'A linked MCOM Central Hub account is required to top up the MCOM Wallet. Please re-authenticate via SSO.',
      );
    }
    const currency = 'GBP';
    const idempotencyKey =
      initiateDto.idempotencyKey?.trim() ||
      `wallet-topup-${userId}-${randomUUID()}`;

    const initiated = await this.paymentOrchestrator.initiate({
      rail: initiateDto.paymentProvider,
      amount: initiateDto.amount,
      currency,
      payer: { mallUserId: userId, centralUserId },
      metadata: {
        returnUrl: initiateDto.returnUrl,
        cancelUrl: initiateDto.cancelUrl,
        localContext: { purpose: 'WALLET_TOPUP', userId },
      },
      reference: `wallet-topup-${userId}`,
      idempotencyKey,
      description: 'MCOM Wallet top-up',
      intent: 'TOP_UP',
      returnUrl: initiateDto.returnUrl,
      cancelUrl: initiateDto.cancelUrl,
    });

    if (initiated.rail === 'stripe') {
      return {
        clientSecret: initiated.clientSecret,
        provider: PaymentMethod.STRIPE,
      };
    }
    if (initiated.rail === 'paypal') {
      return {
        orderId: initiated.orderId,
        approvalUrl: initiated.approvalUrl,
        provider: PaymentMethod.PAYPAL,
      };
    }
    throw new BadRequestException('Invalid payment provider specified.');
  }

  async verifyAndCompleteFunding(
    verifyDto: VerifyFundingDto,
    userId: string,
  ): Promise<Wallet> {
    const { amount, paymentProvider, transactionId } = verifyDto;
    if (amount < 10 || amount > 500) {
      throw new BadRequestException(
        'Top-up amount must be between 10 and 500 GBP.',
      );
    }
    const currency = 'GBP';

    const topUpUser = await this.userRepository.findOne({
      where: { id: userId },
    });
    const centralUserId = topUpUser?.centralUserId?.trim();
    if (!centralUserId) {
      throw new BadRequestException(
        'A linked MCOM Central Hub account is required to top up the MCOM Wallet. Please re-authenticate via SSO.',
      );
    }

    const verification = await this.paymentOrchestrator.confirm({
      rail: paymentProvider,
      reference: transactionId,
      amount,
      currency,
      payer: { mallUserId: userId, centralUserId },
    });

    if (!verification.ok) {
      throw new BadRequestException(
        `Payment verification failed: ${verification.reason}`,
      );
    }

    const mcomChargeId: string | null = verification.chargeId;
    const providerRef: string | null = verification.providerRef;
    const feeMinor: string | null = verification.feeMinor;
    const netMinor: string | null = verification.netMinor;

    // Credit the centralized MCOM Wallet. The idempotency key is derived from
    // the provider transaction so retries can never double-credit.
    let centralWalletTxnId: string | null = null;
    if (this.mcomWalletService.isEnabled()) {
      try {
        const credited = await this.mcomWalletService.credit({
          userId: topUpUser.centralUserId,
          amount,
          category: 'TRANSFER_IN',
          description: 'MCOM Mall wallet top-up',
          reference: transactionId,
          metadata: {
            platform: 'mcom-mall',
            mallUserId: userId,
            mcomChargeId,
          },
          idempotencyKey: this.mcomWalletService.buildKey(
            'topup',
            mcomChargeId || transactionId,
          ),
        });
        centralWalletTxnId = credited.transactionId;
      } catch (err: any) {
        throw this.mcomWalletService.toHttpException(err);
      }
    }

    return this.dataSource.transaction(async (manager) => {
      const orderRepo = manager.getRepository(Order);
      const paymentRepo = manager.getRepository(OrderPayment);
      const walletRepo = manager.getRepository(Wallet);
      const userRepo = manager.getRepository(User);

      // Idempotency check: if payment with transactionId already processed, return current wallet
      const existingPayment = await paymentRepo.findOne({
        where: { transactionId },
      });
      if (existingPayment) {
        const existingWallet = await walletRepo.findOne({
          where: { user: { id: userId } },
        });
        return existingWallet;
      }

      const user = await userRepo.findOne({
        where: { id: userId },
        relations: ['wallet'],
      });
      if (!user) {
        throw new NotFoundException('User not found');
      }

      const newPayment = paymentRepo.create({
        user: { id: userId } as User,
        amount,
        currency,
        transactionId,
        paymentMethod: paymentProvider,
        mcomChargeId,
        providerRef: providerRef || (centralWalletTxnId
          ? `wallet:${centralWalletTxnId}`
          : null),
        feeMinor,
        netMinor,
        status: 'paid',
      });
      const savedPayment = await paymentRepo.save(newPayment);

      const newOrder = orderRepo.create({
        user: { id: userId } as User,
        total: amount,
        payment: savedPayment,
      });
      const savedOrder = await orderRepo.save(newOrder);

      await this.paymentProviderService.allocateCharge(
        {
          mcomChargeId:
            mcomChargeId || `wallet:${centralWalletTxnId || transactionId}`,
          purpose: 'WALLET_TOPUP',
          entityType: 'wallet_topup',
          entityId: mcomChargeId || transactionId,
          userId,
          amountMinor: String(Math.round(Number(amount) * 100)),
          currency: 'GBP',
        },
        manager,
      );

      // Central is the single source of truth for spendable credits. Keep a
      // local audit entry, but never mirror the spendable balance locally.
      let wallet = user.wallet;
      if (!wallet) {
        wallet = walletRepo.create({
          user,
          balance: 0,
          earningsBalance: 0,
          spendableBalance: 0,
          earningsFromOrders: 0,
          earningsFromGiftCard: 0,
          earningsFromVoucher: 0,
        });
      }
      const savedWallet = await walletRepo.save(wallet);

      await this.createTransaction(
        savedWallet,
        amount,
        WalletTransactionType.FUNDING,
        `MCOM Wallet topped up${centralWalletTxnId ? ` (central txn ${centralWalletTxnId})` : ''}.`,
        savedWallet.spendableBalance,
        manager,
      );

      return savedWallet;
    });
  }

  async spendBalance(
    userId: string,
    amount: number,
    description: string,
    type: WalletTransactionType = WalletTransactionType.SPEND,
    manager?: EntityManager,
  ): Promise<Wallet> {
    const executeSpend = async (execManager: EntityManager) => {
      const walletRepo = execManager.getRepository(Wallet);

      const wallet = await walletRepo.findOne({
        where: { user: { id: userId } },
        lock: { mode: 'pessimistic_write' },
      });

      if (!wallet) {
        throw new NotFoundException('Wallet not found');
      }

      if (Number(wallet.spendableBalance) < amount) {
        throw new BadRequestException('Insufficient spendable balance');
      }

      wallet.spendableBalance = Number(wallet.spendableBalance) - amount;
      const savedWallet = await walletRepo.save(wallet);

      await this.createTransaction(
        savedWallet,
        amount,
        type,
        description,
        savedWallet.spendableBalance,
        execManager,
      );

      return savedWallet;
    };

    if (manager) {
      return executeSpend(manager);
    }
    return this.dataSource.transaction(async (txManager) => {
      return executeSpend(txManager);
    });
  }

  private async createTransaction(
    wallet: Wallet,
    amount: number,
    type: WalletTransactionType,
    description: string,
    balanceAfter: number,
    manager?: EntityManager,
  ): Promise<WalletTransaction> {
    const finalManager = manager || this.dataSource.manager;
    const transactionRepo = finalManager.getRepository(WalletTransaction);

    const transaction = transactionRepo.create({
      wallet,
      amount,
      type,
      description,
      balanceAfter,
    });

    return transactionRepo.save(transaction);
  }

  async requestWithdrawal(
    dto: RequestWithdrawalDto,
    userId: string,
  ): Promise<Withdrawal> {
    if (dto.amount < 10) {
      throw new BadRequestException('Minimum withdrawal amount is 10 GBP');
    }

    return this.dataSource.transaction(async (manager) => {
      const walletRepo = manager.getRepository(Wallet);
      const withdrawalRepo = manager.getRepository(Withdrawal);

      const wallet = await walletRepo.findOne({
        where: { user: { id: userId } },
        lock: { mode: 'pessimistic_write' },
      });

      if (!wallet) {
        throw new NotFoundException('Wallet not found');
      }

      const withdrawable =
        Number(wallet.earningsBalance) -
        Number(wallet.lockedCashbackBalance ?? 0);
      if (withdrawable < dto.amount) {
        throw new BadRequestException(
          'Insufficient withdrawable earnings balance for this withdrawal. Cashback stays inside the network.',
        );
      }

      wallet.earningsBalance = Number(wallet.earningsBalance) - dto.amount;
      const savedWallet = await walletRepo.save(wallet);

      const withdrawal = withdrawalRepo.create({
        userId,
        amount: dto.amount,
        paymentMethod: dto.paymentMethod,
        accountDetails: dto.accountDetails,
        status: WithdrawalStatus.PENDING,
        note: 'Withdrawal requested',
      });
      const savedWithdrawal = await withdrawalRepo.save(withdrawal);

      await this.createTransaction(
        savedWallet,
        dto.amount,
        WalletTransactionType.WITHDRAWAL,
        `Withdrawal request ${savedWithdrawal.id}`,
        savedWallet.earningsBalance,
        manager,
      );

      return savedWithdrawal;
    });
  }

  async getWithdrawalHistory(userId: string): Promise<Withdrawal[]> {
    return this.withdrawalRepository.find({
      where: { userId },
      order: { created_at: 'DESC' },
    });
  }
}
