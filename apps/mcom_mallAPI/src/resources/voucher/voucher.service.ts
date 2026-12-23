import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  UnprocessableEntityException,
  Inject,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager, In, LessThanOrEqual } from 'typeorm';
import * as crypto from 'crypto';

import { Voucher, VoucherStatus } from './entities/voucher.entity';
import { VoucherProduct } from './entities/voucher-product.entity';
import { VoucherShare } from './entities/voucher-share.entity';
import {
  VoucherTransaction,
  TransactionType,
} from './entities/voucher-transaction.entity';
import {
  InstrumentShareRole,
  InstrumentShareStatus,
} from '../../common/enums/instrument-share.enum';
import { EmailService } from '../email/email.service';
import { EmailQueueService } from '../email/email-queue.service';
import {
  InstrumentCodeAccessService,
  CheckoutOtpChallenge,
} from '../instrument-code-access/instrument-code-access.service';
import { maskInstrumentForResponse } from '../../common/utils/instrument-code.util';

import { CreateVoucherProductDto } from './dto/create-voucher-product.dto';
import { UpdateVoucherProductDto } from './dto/update-voucher-product.dto';
import { RedeemVoucherDto } from './dto/redeem-voucher.dto';
import { User } from '../users/entities/user.entity';
import { Business } from '../listings/entities/listing.entity';
import { BusinessStatus } from '../listings/listing.enum';
import {
  applySellerLocationFilter,
  applySellerNearOrder,
} from '../geography/location-filter.util';
import { PaymentProviderService } from '../payments/services/payment-provider.service';
import { PaymentOrchestratorService } from '../payments/services/payment-orchestrator.service';
import { CentralIntegrationService } from '../payments/services/central-integration.service';
import { CashbackEvent } from '../../common/enums/cashback-event.enum';
import {
  OrderPayment,
  PaymentMethod,
} from '../order/entities/order-payment.entity';
import { Order } from '../order/entities/order.entity';
import { OrderStatus } from '../order/enums/order-status.enum';
import { InitiateVoucherPurchaseDto } from './dto/initiate-voucher-purchase.dto';
import { VerifyVoucherPurchaseDto } from './dto/verify-voucher-purchase.dto';
import { InitiateReloadDto } from './dto/initiate-reload.dto';
import { VerifyReloadDto } from './dto/verify-reload.dto';
import { VoucherSummaryStatisticsDto } from './dto/voucher-summary-statistics.dto';
import { VoucherHistoryQueryDto } from './dto/voucher-history-query.dto';
import { PageDto } from 'src/common/dto/page.dto';
import {
  ApprovalStatus,
  resubmitForApproval,
  stripModerationFields,
} from 'src/common/moderation/catalog-approval';
import { VoucherTransactionHistoryDto } from './dto/voucher-transaction-history.dto';
import { PageMetaDto } from 'src/common/dto/page-meta.dto';
import { WalletService } from '../wallet/wallet.service';
import { WalletTransactionType } from '../wallet/entities/wallet-transaction.entity';
import { VoucherProductSearchDto } from './dto/voucher-product-search.dto';import { DigitalValueService } from '../digital-value/digital-value.service';
import { DigitalValueType } from '../digital-value/digital-value.enums';
import { UserRole } from '../../common/role.enum';
import { InstrumentScopeService } from '../partner-instruments/instrument-scope.service';
import {
  InstrumentType,
  PARTNER_INSTRUMENT_CONSUMED_EVENT,
} from '../partner-instruments/enums';
import { InstrumentScopeDto } from '../partner-instruments/dto/instrument-scope.dto';
import { PartnerRequestContext } from '../partner-instruments/instrument-scope.service';
import { markReplayed } from '../partner-instruments/replay';
import {
  ActionType,
  CapabilityService,
} from '../capability/capability.service';
import { QuotaLockService } from '../capability/quota-lock.service';

@Injectable()
export class VoucherService {
  private readonly logger = new Logger(VoucherService.name);

  constructor(
    @InjectRepository(Voucher)
    private readonly voucherRepository: Repository<Voucher>,
    @InjectRepository(VoucherProduct)
    private readonly voucherProductRepository: Repository<VoucherProduct>,
    @InjectRepository(VoucherShare)
    private readonly voucherShareRepository: Repository<VoucherShare>,
    @InjectRepository(VoucherTransaction)
    private readonly voucherTransactionRepository: Repository<VoucherTransaction>,
    @InjectRepository(Business)
    private readonly businessRepository: Repository<Business>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(OrderPayment)
    private readonly orderPaymentRepository: Repository<OrderPayment>,
    private readonly paymentProviderService: PaymentProviderService,
    private readonly paymentOrchestrator: PaymentOrchestratorService,
    private readonly centralIntegrationService: CentralIntegrationService,
    @Inject(forwardRef(() => WalletService))
    private readonly walletService: WalletService,
    private readonly emailService: EmailService,
    private readonly emailQueueService: EmailQueueService,
    private readonly instrumentCodeAccessService: InstrumentCodeAccessService,
    @Inject(forwardRef(() => CapabilityService))
    private readonly capabilityService: CapabilityService,
    private readonly quotaLockService: QuotaLockService,
    private readonly dataSource: DataSource,
    private readonly digitalValueService: DigitalValueService,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
    @Optional()
    private readonly instrumentScopeService?: InstrumentScopeService,
  ) {}

  // --- Business Owner Methods ---

  async createVoucherProduct(
    userId: string,
    createDto: CreateVoucherProductDto,
  ): Promise<VoucherProduct> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User with ID "${userId}" not found.`);
    }

    const fixedAmounts = Array.isArray(createDto.fixedAmounts)
      ? createDto.fixedAmounts.filter((amount) => Number(amount) > 0)
      : [];
    const allowCustomAmount = createDto.allowCustomAmount === true;
    if (fixedAmounts.length === 0 && !allowCustomAmount) {
      throw new BadRequestException(
        'Add at least one fixed amount or allow a custom amount so customers can buy this voucher.',
      );
    }
    if (
      allowCustomAmount &&
      (Number(createDto.minCustomAmount) <= 0 ||
        Number(createDto.maxCustomAmount) <= 0)
    ) {
      throw new BadRequestException(
        'Custom amount vouchers need a positive minimum and maximum.',
      );
    }

    await this.capabilityService.checkPermission(
      userId,
      ActionType.CREATE_VOUCHER,
    );

    const allowReloading = createDto.allowReloading === true;
    const allowSharing = createDto.allowSharing === true;
    const maxReloadAmount = allowReloading
      ? Number(createDto.maxReloadAmount) > 0
        ? Number(createDto.maxReloadAmount)
        : 500
      : createDto.maxReloadAmount;
    const maxSharers = allowSharing
      ? Number.isInteger(Number(createDto.maxSharers)) &&
        Number(createDto.maxSharers) >= 1
        ? Math.floor(Number(createDto.maxSharers))
        : 3
      : createDto.maxSharers;

    const newProduct = this.voucherProductRepository.create({
      ...stripModerationFields({ ...createDto } as Record<string, any>),
      fixedAmounts,
      allowCustomAmount,
      allowReloading,
      allowGifting: createDto.allowGifting === true,
      allowSharing,
      maxReloadAmount,
      maxSharers,
      // Merchant vouchers are stored-value products. Percentage/currency
      // discount products belong to the coupon/discount engine instead.
      valueType: createDto.valueType || 'fixed',
      value: createDto.value ?? 0,
      user,
      // New merchant voucher products wait for admin approval; admin-authored
      // products are immediately usable.
      approvalStatus:
        user.role === UserRole.ADMIN
          ? ApprovalStatus.APPROVED
          : ApprovalStatus.PENDING,
      adminDisabled: false,
    });

    return this.voucherProductRepository.save(newProduct);
  }

  async updateVoucherProduct(
    id: string,
    updateDto: UpdateVoucherProductDto,
    userId: string,
  ): Promise<VoucherProduct> {
    const product = await this.voucherProductRepository.findOne({
      where: { id },
      relations: ['user'],
    });

    if (!product) {
      throw new NotFoundException(`VoucherProduct with ID "${id}" not found.`);
    }

    if (product.user?.id !== userId) {
      throw new ForbiddenException(
        'You do not have permission to modify this voucher product.',
      );
    }

    Object.assign(
      product,
      stripModerationFields({ ...updateDto } as Record<string, any>),
    );
    if (
      product.allowReloading &&
      (!product.maxReloadAmount || Number(product.maxReloadAmount) <= 0)
    ) {
      product.maxReloadAmount = 500;
    }
    if (
      product.allowSharing &&
      (!product.maxSharers || Number(product.maxSharers) < 1)
    ) {
      product.maxSharers = 3;
    }

    if (product.approvalStatus === ApprovalStatus.REJECTED) {
      resubmitForApproval(product);
    }

    return this.voucherProductRepository.save(product);
  }

  async findVoucherProductsByBusiness(
    businessId: string,
  ): Promise<VoucherProduct[]> {
    const business = await this.businessRepository.findOne({
      where: { id: businessId },
      relations: ['user'],
    });
    if (!business) {
      throw new NotFoundException(
        `Business with ID "${businessId}" not found.`,
      );
    }
    if (!business.user) {
      throw new InternalServerErrorException(
        `Business with ID "${businessId}" has no associated owner.`,
      );
    }
    return this.voucherProductRepository.find({
      where: { user: { id: business.user.id } },
    });
  }

  async findVoucherProductsForUser(userId: string): Promise<VoucherProduct[]> {
    const products = await this.voucherProductRepository.find({
      where: { user: { id: userId } },
    });
    return this.quotaLockService.annotateRows(
      userId,
      ['voucher_product'],
      products,
    );
  }

  async findVoucherProductById(
    productId: string,
    userId?: string,
  ): Promise<VoucherProduct> {
    const product = await this.voucherProductRepository.findOne({
      where: { id: productId },
      relations: ['user'],
    });
    if (!product) {
      throw new NotFoundException(
        `Voucher product with ID ${productId} not found`,
      );
    }
    if (userId && product.user?.id !== userId) {
      throw new ForbiddenException(
        'You do not have permission to access this voucher product.',
      );
    }
    return product;
  }

  private async enqueueVoucherDeliveryEmail(
    voucher: Pick<Voucher, 'id' | 'recipientEmail' | 'deliveryDate' | 'status'>,
    options?: { force?: boolean },
  ): Promise<void> {
    if (!voucher?.recipientEmail) return;
    const isScheduled =
      voucher.status === VoucherStatus.DISABLED &&
      voucher.deliveryDate &&
      new Date(voucher.deliveryDate).getTime() > Date.now();
    const scheduledAt = isScheduled
      ? new Date(voucher.deliveryDate)
      : new Date();
    await this.emailQueueService.enqueueVoucherDelivery({
      voucherId: voucher.id,
      recipientEmail: voucher.recipientEmail,
      scheduledAt,
      force: options?.force,
    });
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async handleScheduledDeliveryCron(): Promise<void> {
    try {
      await this.processScheduledDeliveries();
    } catch (err: any) {
      this.logger.error(
        `Scheduled voucher delivery sweep failed: ${err?.message || err}`,
      );
    }
  }

  async processScheduledDeliveries(): Promise<{
    delivered: number;
    failed: number;
  }> {
    const vouchersToDeliver = await this.voucherRepository.find({
      where: {
        status: VoucherStatus.DISABLED,
        deliveryDate: LessThanOrEqual(new Date()),
      },
    });

    let delivered = 0;
    let failed = 0;
    for (const voucher of vouchersToDeliver) {
      try {
        await this.enqueueVoucherDeliveryEmail({
          ...voucher,
          status: VoucherStatus.UNREDEEMED,
        });
        voucher.status = VoucherStatus.UNREDEEMED;
        await this.voucherRepository.save(voucher);
        delivered++;
      } catch (error) {
        failed++;
        this.logger.error(
          `Failed to activate scheduled voucher ${voucher.id}: ${(error as Error).message}`,
        );
      }
    }

    return { delivered, failed };
  }

  async findActiveVoucherProductsByBusiness(
    businessId: string,
  ): Promise<VoucherProduct[]> {
    const business = await this.businessRepository.findOne({
      where: { id: businessId },
      relations: ['user'],
    });
    if (!business) {
      throw new NotFoundException(
        `Business with ID "${businessId}" not found.`,
      );
    }
    if (!business.user) {
      throw new InternalServerErrorException(
        `Business with ID "${businessId}" has no associated owner.`,
      );
    }
    if (
      business.status !== BusinessStatus.PUBLISHED ||
      business.user.isActive === false ||
      business.user.centralDeletedAt
    ) {
      throw new NotFoundException(
        `Business with ID "${businessId}" not found.`,
      );
    }
    const products = await this.voucherProductRepository.find({
      where: {
        user: { id: business.user.id },
        isEnabled: true,
        approvalStatus: ApprovalStatus.APPROVED,
        adminDisabled: false,
      },
    });
    const locked = await this.quotaLockService.getLockedIdSetForUser(
      business.user.id,
      ['voucher_product'],
    );
    return products.filter((product) => !locked.has(product.id));
  }
  async findVouchersSoldByBusiness(businessId: string): Promise<Voucher[]> {
    const business = await this.businessRepository.findOne({
      where: { id: businessId },
      relations: ['user'],
    });
    if (!business) {
      throw new NotFoundException(
        `Business with ID "${businessId}" not found.`,
      );
    }
    if (!business.user) {
      throw new InternalServerErrorException(
        `Business with ID "${businessId}" has no associated owner.`,
      );
    }
    return this.findVouchersSoldByOwner(business.user.id);
  }

  async findVouchersSoldByOwner(ownerId: string): Promise<Voucher[]> {
    return this.voucherRepository.find({
      where: { owner: { id: ownerId } },
      relations: ['buyer', 'recipient', 'order', 'voucherProduct'],
      order: { createdAt: 'DESC' },
    });
  }

  async deleteVoucherProduct(id: string, ownerId: string): Promise<VoucherProduct> {
    const product = await this.voucherProductRepository.findOne({
      where: { id },
      relations: ['user'],
    });
    if (!product) {
      throw new NotFoundException(`Voucher product with ID "${id}" not found.`);
    }
    if (product.user?.id !== ownerId) {
      throw new ForbiddenException(
        'You are not authorized to delete this voucher product.',
      );
    }
    // Deactivate instead of deleting so existing purchased vouchers remain valid.
    product.isEnabled = false;
    product.status = 'inactive';
    return this.voucherProductRepository.save(product);
  }

  async updateVoucherProductStatus(
    id: string,
    ownerId: string,
    status: string,
  ): Promise<VoucherProduct> {
    const product = await this.voucherProductRepository.findOne({
      where: { id },
      relations: ['user'],
    });
    if (!product) {
      throw new NotFoundException(`Voucher product with ID "${id}" not found.`);
    }
    if (product.user?.id !== ownerId) {
      throw new ForbiddenException(
        'You are not authorized to update this voucher product.',
      );
    }
    product.status = status;
    product.isEnabled = status === 'active';
    if (product.approvalStatus === ApprovalStatus.REJECTED) {
      resubmitForApproval(product);
    }
    return this.voucherProductRepository.save(product);
  }

  // --- Consumer Methods ---

  private async requireCentralUserId(userId: string): Promise<string> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: ['id', 'centralUserId'],
    });
    if (!user?.centralUserId) {
      throw new BadRequestException(
        'MCOM Wallet is not linked for this account. Please re-authenticate via SSO.',
      );
    }
    return user.centralUserId;
  }

  private normalizeEmail(value?: string | null): string {
    return (value || '').trim().toLowerCase();
  }

  private async findUserByEmail(
    email: string,
    manager?: EntityManager,
  ): Promise<User | null> {
    const normalized = this.normalizeEmail(email);
    if (!normalized) return null;
    const repo =
      manager && typeof manager.getRepository === 'function'
        ? manager.getRepository(User)
        : this.userRepository;
    return repo
      .createQueryBuilder('user')
      .where('LOWER(user.email) = :email', { email: normalized })
      .getOne();
  }

  private async getUserEmail(
    userId?: string | null,
    manager?: EntityManager,
  ): Promise<string> {
    if (!userId) return '';
    try {
      const repo =
        manager && typeof manager.getRepository === 'function'
          ? manager.getRepository(User)
          : this.userRepository;
      const user = await repo.findOne({ where: { id: userId } });
      return this.normalizeEmail(user?.email);
    } catch {
      return '';
    }
  }

  /**
   * Resolve recipient for a voucher purchase and enforce gifting switch
   * before payment is initiated/verified.
   */
  private async resolveVoucherRecipient(
    product: VoucherProduct,
    buyerId: string,
    details: { recipientEmail?: string; recipientName?: string },
    manager: EntityManager,
  ): Promise<{
    buyer: User;
    buyerEmail: string;
    recipientEmail: string;
    recipientName?: string;
    isGift: boolean;
    recipientUser: User | null;
  }> {
    const buyer = await manager.findOne(User, { where: { id: buyerId } });
    if (!buyer) throw new NotFoundException('User not found.');
    const buyerEmail = this.normalizeEmail(buyer.email);
    const hasExplicit = Boolean(details.recipientEmail?.trim());
    const recipientEmail = hasExplicit
      ? this.normalizeEmail(details.recipientEmail)
      : buyerEmail;
    if (!recipientEmail) {
      throw new BadRequestException('Recipient email is required.');
    }
    const isGift = recipientEmail !== buyerEmail;
    if (isGift && !product.allowGifting) {
      throw new BadRequestException(
        'This voucher product does not allow gifting to someone else.',
      );
    }
    const buyerName =
      `${buyer.firstName ?? ''} ${buyer.lastName ?? ''}`.trim() || buyer.name;
    const recipientName =
      details.recipientName?.trim() || (isGift ? undefined : buyerName);
    const recipientUser = isGift
      ? await this.findUserByEmail(recipientEmail, manager)
      : buyer;
    return {
      buyer,
      buyerEmail,
      recipientEmail,
      recipientName,
      isGift,
      recipientUser,
    };
  }

  private async ensureRecipientShare(
    manager: EntityManager,
    voucherId: string,
    recipientEmail: string,
    invitedById: string | null,
  ): Promise<void> {
    const normalized = this.normalizeEmail(recipientEmail);
    if (!normalized) return;
    const repo =
      manager && typeof manager.getRepository === 'function'
        ? manager.getRepository(VoucherShare)
        : this.voucherShareRepository;
    if (!repo) return;
    const recipientUser = await this.findUserByEmail(normalized, manager);
    const existing = await repo.findOne({
      where: { voucherId, email: normalized },
    });
    if (existing) {
      existing.role = InstrumentShareRole.RECIPIENT;
      existing.status = InstrumentShareStatus.ACCEPTED;
      existing.acceptedAt = existing.acceptedAt ?? new Date();
      existing.userId = recipientUser?.id ?? existing.userId ?? null;
      existing.invitedById = invitedById ?? existing.invitedById ?? null;
      existing.user = recipientUser ?? existing.user ?? null;
      await repo.save(existing);
      return;
    }
    await repo.save(
      repo.create({
        voucherId,
        voucher: { id: voucherId } as Voucher,
        email: normalized,
        user: recipientUser ?? undefined,
        userId: recipientUser?.id ?? null,
        role: InstrumentShareRole.RECIPIENT,
        status: InstrumentShareStatus.ACCEPTED,
        invitedById,
        acceptedAt: new Date(),
      }),
    );
  }

  private async loadSharesForVoucher(
    voucherId: string,
    manager?: EntityManager,
  ): Promise<VoucherShare[]> {
    try {
      const repo =
        manager && typeof manager.getRepository === 'function'
          ? manager.getRepository(VoucherShare)
          : this.voucherShareRepository;
      if (!repo) return [];
      return await repo.find({ where: { voucherId } });
    } catch {
      return [];
    }
  }

  private evaluateVoucherAccess(
    voucher: Voucher,
    callerId: string | null | undefined,
    callerEmail: string,
    shares: VoucherShare[],
  ): 'allowed' | 'pending' | 'none' {
    const buyerId = voucher.buyer?.id ?? (voucher as any).buyerId ?? null;
    const ownerId = voucher.owner?.id ?? (voucher as any).ownerId ?? null;
    const recipientId =
      voucher.recipient?.id ?? (voucher as any).recipientId ?? null;
    if (callerId && (callerId === buyerId || callerId === ownerId || callerId === recipientId)) {
      return 'allowed';
    }
    const email = this.normalizeEmail(callerEmail);
    const matchingShares = shares.filter(
      (share) =>
        (callerId && share.userId === callerId) ||
        (email && this.normalizeEmail(share.email) === email),
    );
    if (
      matchingShares.some((share) => share.status === InstrumentShareStatus.ACCEPTED)
    ) {
      return 'allowed';
    }
    const recipientEmail = this.normalizeEmail(voucher.recipientEmail);
    if (
      recipientEmail &&
      email &&
      recipientEmail === email &&
      !matchingShares.length
    ) {
      return 'allowed';
    }
    if (
      matchingShares.some((share) => share.status === InstrumentShareStatus.PENDING)
    ) {
      return 'pending';
    }
    return 'none';
  }

  private async assertVoucherAccess(
    voucher: Voucher,
    context: {
      userId?: string | null;
      email?: string | null;
      role?: string | null;
    },
    manager?: EntityManager,
    preloadedShares?: VoucherShare[] | null,
  ): Promise<void> {
    if (context.role === UserRole.ADMIN) return;
    const shares =
      preloadedShares ?? (await this.loadSharesForVoucher(voucher.id, manager));
    const email = this.normalizeEmail(
      context.email || (await this.getUserEmail(context.userId, manager)),
    );
    const access = this.evaluateVoucherAccess(
      voucher,
      context.userId,
      email,
      shares,
    );
    if (access === 'allowed') return;
    if (context.userId) {
      try {
        const otpAuthorized =
          await this.instrumentCodeAccessService?.hasValidCheckoutVerification?.(
            'voucher',
            voucher.id,
            context.userId,
          );
        if (otpAuthorized) return;
      } catch {
        // Fall through to the normal access error.
      }
    }
    if (access === 'pending') {
      throw new ForbiddenException(
        'Please accept the voucher share invitation before using this voucher.',
      );
    }
    throw new ForbiddenException(
      'You are not authorized to redeem this voucher.',
    );
  }

  /** Public pre-check used by checkout/booking quote validation. */
  async assertCanRedeemVoucher(
    voucher: Voucher,
    caller: { id?: string | null; email?: string | null; role?: string | null },
  ): Promise<void> {
    await this.assertVoucherAccess(voucher, {
      userId: caller?.id,
      email: caller?.email,
      role: caller?.role,
    });
  }

  async initiateVoucherPurchase(
    initiateDto: InitiateVoucherPurchaseDto,
    userId?: string,
  ): Promise<{
    clientSecret?: string;
    orderId?: string;
    approvalUrl?: string | null;
    transactionId?: string;
    holdId?: string;
    expiresAt?: string;
    provider: PaymentMethod;
  }> {
    const product = await this.voucherProductRepository.findOne({
      where: {
        id: initiateDto.voucherProductId,
        isEnabled: true,
        approvalStatus: ApprovalStatus.APPROVED,
        adminDisabled: false,
      },
      relations: ['user'],
    });
    if (!product) {
      throw new NotFoundException('Voucher product not found or is inactive.');
    }

    if (product.user?.id) {
      const locked = await this.quotaLockService.getLockedIdSetForUser(
        product.user.id,
        ['voucher_product'],
      );
      if (locked.has(product.id)) {
        throw new NotFoundException('Voucher product not found or is inactive.');
      }
    }

    if (!product.user || !product.user.isActive) {
      throw new BadRequestException(
        'The owner of this voucher product is not currently active and cannot accept purchases.',
      );
    }

    this.validatePurchaseAmount(initiateDto.amount, product);
    const purchaseRecipient = await this.resolveVoucherRecipient(
      product,
      userId,
      {
        recipientEmail: initiateDto.recipientEmail,
        recipientName: initiateDto.recipientName,
      },
      this.dataSource.manager,
    );
    const purchaseDetails = {
      ...initiateDto,
      recipientEmail: purchaseRecipient.recipientEmail,
      ...(purchaseRecipient.recipientName
        ? { recipientName: purchaseRecipient.recipientName }
        : {}),
    };

    const currency = 'GBP'; // Or get from config/product
    const reference = `voucher-purchase-${product.id}-${userId}`;
    const seller = {
      userId: product.user.id,
      centralUserId: product.user.centralUserId,
      externalId: `user:${product.user.id}`,
    };
    const metadata = {
      reference,
      userId,
      idempotencyKey: `voucher-${product.id}-${userId}-${crypto.randomUUID()}`,
      description: 'MCOM Mall voucher purchase',
      intent: 'PURCHASE',
      splits: this.paymentProviderService.buildSellerSplits(
        initiateDto.amount,
        seller,
      ),
      returnUrl: initiateDto.returnUrl,
      cancelUrl: initiateDto.cancelUrl,
      localContext: {
        purpose: 'VOUCHER',
        userId,
        purchaseDetails,
      },
    };

    const centralUserId = await this.requireCentralUserId(userId);
    const initiated = await this.paymentOrchestrator.initiate({
      rail: initiateDto.paymentProvider,
      amount: initiateDto.amount,
      currency,
      payer: { mallUserId: userId, centralUserId },
      metadata,
      reference,
      idempotencyKey: metadata.idempotencyKey,
      walletIdempotencyKey: this.paymentProviderService.buildWalletKey(
        'voucher-hold',
        product.id,
        userId,
        metadata.idempotencyKey,
      ),
      walletHoldMetadata: {
        purpose: 'VOUCHER',
        productId: product.id,
        userId,
      },
      description: 'MCOM Mall voucher purchase',
      intent: 'PURCHASE',
      splits: metadata.splits,
      walletMode: 'hold',
    });

    if (initiated.rail === 'mcom_wallet') {
      return {
        transactionId: initiated.holdId,
        holdId: initiated.holdId,
        expiresAt: initiated.expiresAt,
        provider: PaymentMethod.MCOM_WALLET,
      };
    }
    if (initiated.rail === 'stripe') {
      return {
        clientSecret: initiated.clientSecret,
        provider: PaymentMethod.STRIPE,
      };
    }
    return {
      orderId: initiated.orderId,
      approvalUrl: initiated.approvalUrl,
      provider: PaymentMethod.PAYPAL,
    };
  }

  async verifyAndCompletePurchase(
    verifyDto: VerifyVoucherPurchaseDto,
    userId: string,
  ): Promise<Voucher> {
    const { purchaseDetails, paymentProvider, transactionId } = verifyDto;
    const { voucherProductId, amount } = purchaseDetails;

    const product = await this.voucherProductRepository.findOne({
      where: {
        id: voucherProductId,
        isEnabled: true,
        approvalStatus: ApprovalStatus.APPROVED,
        adminDisabled: false,
      },
      relations: ['user'],
    });

    if (!product) {
      throw new NotFoundException('Voucher product not found or is inactive.');
    }

    if (!product.user || !product.user.isActive) {
      throw new BadRequestException(
        'The owner of this voucher product is no longer active. Payment cannot be verified.',
      );
    }

    // Fail fast before charging if gifting is not allowed for this product.
    await this.resolveVoucherRecipient(
      product,
      userId,
      {
        recipientEmail: purchaseDetails.recipientEmail,
        recipientName: purchaseDetails.recipientName,
      },
      this.dataSource.manager,
    );

    const currency = 'GBP'; // Or get from config/product
    const centralUserId = await this.requireCentralUserId(userId);
    const seller = {
      userId: product.user.id,
      centralUserId: product.user.centralUserId,
      externalId: `user:${product.user.id}`,
    };
    const expectedSplits = this.paymentProviderService.buildSellerSplits(
      amount,
      seller,
    );

    const verification = await this.paymentOrchestrator.confirm({
      rail: paymentProvider,
      reference: transactionId,
      amount,
      currency,
      payer: { mallUserId: userId, centralUserId },
      holdId:
        paymentProvider === PaymentMethod.MCOM_WALLET
          ? transactionId
          : undefined,
      contextReference: `voucher-purchase-${product.id}-${userId}`,
      intent: 'PURCHASE',
      splits: expectedSplits,
      localContext: {
        purpose: 'VOUCHER',
        userId,
        purchaseDetails: { ...purchaseDetails, paymentProvider },
      },
      idempotencyKey: this.paymentProviderService.buildWalletKey(
        'voucher-capture',
        transactionId,
      ),
    });

    if (!verification.ok) {
      throw new BadRequestException(
        `Payment verification failed: ${verification.reason}`,
      );
    }

    const paidChargeId = verification.chargeId;
    const paidProviderRef = verification.providerRef;
    const paidFeeMinor = verification.feeMinor;
    const paidNetMinor = verification.netMinor;
    const paymentReference = verification.transactionId || transactionId;

    const localCharge = paidChargeId
      ? await this.paymentProviderService.getLocalChargeMeta(paidChargeId)
      : { splits: [], intent: null };
    const appliedSplits = localCharge.splits.length
      ? localCharge.splits
      : localCharge.intent === 'PURCHASE'
        ? expectedSplits ?? []
        : [];
    const sellerCashMinor = this.paymentProviderService.sellerCashMinor(
      appliedSplits,
      seller,
    );
    const localEarningAmount = Math.max(
      0,
      Number(amount) - Number(sellerCashMinor) / 100,
    );

    try {
      const savedVoucher = await this.dataSource.transaction(async (manager) => {
        const orderRepo = manager.getRepository(Order);
        const paymentRepo = manager.getRepository(OrderPayment);
        const voucherRepo = manager.getRepository(Voucher);
        const _transactionRepo = manager.getRepository(VoucherTransaction);

        // Serialise browser confirmation and the MCOM Pay webhook for the same
        // user so one payment can only ever issue one voucher.
        await manager.findOne(User, {
          where: { id: userId },
          lock: { mode: 'pessimistic_write' },
        });

        // Idempotency check: only return a voucher tied to this exact payment.
        const existingPayment = await paymentRepo.findOne({
          where: [
            { transactionId: paymentReference },
            ...(paidChargeId ? [{ mcomChargeId: paidChargeId }] : []),
          ],
          relations: ['order'],
        });
        if (existingPayment) {
          const existingVoucher = await voucherRepo.findOne({
            where: { order: { id: (existingPayment as any).order?.id } },
          });
          if (existingVoucher) return existingVoucher;
        }

        const newPayment = paymentRepo.create({
          user: { id: userId } as User,
          amount,
          currency,
          transactionId: paymentReference,
          paymentMethod: paymentProvider,
          mcomChargeId: paidChargeId,
          providerRef: paidProviderRef,
          feeMinor: paidFeeMinor,
          netMinor: paidNetMinor,
          status: 'paid',
        });
        const savedPayment = await paymentRepo.save(newPayment);

        const newOrder = orderRepo.create({
          user: { id: userId } as User,
          total: amount,
          payment: savedPayment,
          status: OrderStatus.COMPLETED,
        });
        const savedOrder = await orderRepo.save(newOrder);

        await this.paymentProviderService.allocateCharge(
          {
            mcomChargeId: paidChargeId || `wallet:${paymentReference}`,
            purpose: 'VOUCHER',
            entityType: 'order',
            entityId: savedOrder.id,
            userId,
            amountMinor: String(Math.round(Number(amount) * 100)),
            currency: 'GBP',
          },
          manager,
        );

        const user = await manager.findOne(User, { where: { id: userId } });

        const purchaseRecipient = await this.resolveVoucherRecipient(
          product,
          userId,
          {
            recipientEmail: purchaseDetails.recipientEmail,
            recipientName: purchaseDetails.recipientName,
          },
          manager,
        );

        const deliveryDate = purchaseDetails.deliveryDate
          ? new Date(purchaseDetails.deliveryDate)
          : new Date();
        const isScheduled = deliveryDate > new Date();

        const expiresAt = product.expiryDays
          ? new Date(Date.now() + product.expiryDays * 24 * 60 * 60 * 1000)
          : null;

        let finalAmount = amount;
        if (
          product.bonusThreshold &&
          product.bonusAmount &&
          amount >= product.bonusThreshold
        ) {
          finalAmount = Number(amount) + Number(product.bonusAmount);
        }

        const dv = await this.digitalValueService.create(
          {
            type: DigitalValueType.VOUCHER,
            initialValue: finalAmount,
            ownerId: userId,
            metadata: {
              ...purchaseDetails,
              recipientEmail: purchaseRecipient.recipientEmail,
              recipientName: purchaseRecipient.recipientName,
              voucherProductId: product.id,
            },
            expiryDate: expiresAt ? expiresAt.toISOString() : null,
          },
          userId,
          manager,
        );

        const newVoucher = voucherRepo.create({
          code: dv.code,
          initialValue: finalAmount,
          balance: finalAmount,
          status: isScheduled
            ? VoucherStatus.DISABLED
            : VoucherStatus.UNREDEEMED,
          expiresAt,
          buyer: { id: userId } as User,
          owner: product.user,
          recipient: purchaseRecipient.recipientUser ?? undefined,
          voucherProduct: product,
          order: savedOrder,
          deliveryDate,
          recipientName: purchaseRecipient.recipientName,
          recipientEmail: purchaseRecipient.recipientEmail,
          personalMessage: purchaseDetails.personalMessage,
        });

        const savedVoucher = await voucherRepo.save(newVoucher);

        if (purchaseRecipient.isGift) {
          await this.ensureRecipientShare(
            manager,
            savedVoucher.id,
            purchaseRecipient.recipientEmail,
            userId,
          );
        }

        await this.createTransaction(
          {
            voucher: savedVoucher,
            amount,
            type: TransactionType.PURCHASE,
            balanceBefore: 0,
            balanceAfter: amount,
            notes: 'Initial voucher purchase.',
          },
          manager,
        );

        if (localEarningAmount > 0) {
          await this.walletService.creditEarning(
            {
              userId: product.user.id,
              amount: localEarningAmount,
              type: WalletTransactionType.EARNING_VOUCHER,
              description: `Voucher purchase - ${savedVoucher.code}`,
            },
            manager,
          );
        }

        // Process Cashback
        if (user.email) {
          try {
            await this.centralIntegrationService.processCashback(
              user.email,
              Number(amount),
              CashbackEvent.VOUCHER_PURCHASE,
              transactionId,
            );
          } catch (error) {
            this.logger.error(
              `Failed to process cashback for voucher ${transactionId}: ${error.message}`,
            );
          }
        }

        return {
          ...savedVoucher,
          transactionId: savedOrder.id,
        };
      });

      // Enqueue after commit; the response is returned immediately while the
      // worker sends now or at the scheduled delivery time.
      await this.enqueueVoucherDeliveryEmail(savedVoucher).catch((err) => {
        this.logger.error(
          `Failed to enqueue voucher email for ${savedVoucher.id}: ${err.message}`,
        );
      });

      return savedVoucher;
    } catch (dbErr) {
      // Concurrent webhook/browser completion may have already issued the
      // voucher for this payment — return it instead of refunding.
      try {
        const existingPayment = await this.dataSource
          .getRepository(OrderPayment)
          .findOne({
            where: [
              { transactionId: paymentReference },
              ...(paidChargeId ? [{ mcomChargeId: paidChargeId }] : []),
            ],
            relations: ['order'],
          });
        if (existingPayment) {
          const existingVoucher = await this.dataSource
            .getRepository(Voucher)
            .findOne({
              where: { order: { id: (existingPayment as any).order?.id } },
            });
          if (existingVoucher) return existingVoucher;
        }
      } catch {
        // Fall through to the compensating refund.
      }

      this.logger.error(
        `Database transaction failed for voucher purchase after payment was captured. Initiating compensating refund.`,
        dbErr,
      );
      try {
        await this.paymentOrchestrator.refundCharge(
          paidChargeId || verification.transactionId || transactionId,
          amount,
          'MCOM Mall voucher purchase failed',
        );
      } catch (refundErr) {
        this.logger.error(
          `Compensating refund also failed for voucher transaction ${transactionId}: ${refundErr.message}`,
        );
      }
      throw new InternalServerErrorException(
        'An error occurred while creating your voucher. If your account was charged, a refund has been initiated.',
      );
    }
  }

  async initiateVoucherReload(
    code: string,
    initiateDto: InitiateReloadDto,
    userId?: string,
  ): Promise<{
    clientSecret?: string;
    orderId?: string;
    approvalUrl?: string | null;
    transactionId?: string;
    holdId?: string;
    expiresAt?: string;
    provider: PaymentMethod;
  }> {
    const voucher = await this.findActiveVoucherByCode(code);
    const product = await this.voucherProductRepository.findOne({
      where: { id: voucher.voucherProduct.id },
      relations: ['user'],
    });

    if (!product.user || !product.user.isActive) {
      throw new BadRequestException(
        'The owner of this voucher is not currently active and cannot accept reloads.',
      );
    }

    if (
      product.approvalStatus !== ApprovalStatus.APPROVED ||
      product.adminDisabled
    ) {
      throw new BadRequestException(
        'This voucher product is no longer available for reloads.',
      );
    }

    if (!product.allowReloading) {
      throw new BadRequestException('This voucher cannot be reloaded.');
    }

    const currency = 'GBP';
    this.validatePurchaseAmount(initiateDto.amount, product);
    this.validateReloadAmountLimit(initiateDto.amount, product);
    const reference = `voucher-reload-${voucher.id}-${userId}`;
    const metadata = {
      reference,
      userId: userId!,
      idempotencyKey: `voucher-reload-${voucher.id}-${userId}-${crypto.randomUUID()}`,
      description: 'MCOM Mall voucher reload',
      intent: 'PURCHASE',
      splits: this.paymentProviderService.buildSellerSplits(
        initiateDto.amount,
        {
          userId: product.user.id,
          centralUserId: product.user.centralUserId,
          externalId: `user:${product.user.id}`,
        },
      ),
      returnUrl: initiateDto.returnUrl,
      cancelUrl: initiateDto.cancelUrl,
      localContext: {
        purpose: 'VOUCHER_RELOAD',
        userId,
        voucherId: voucher.id,
        code: voucher.code,
        amount: initiateDto.amount,
      },
    };

    const centralUserId = await this.requireCentralUserId(userId!);
    const initiated = await this.paymentOrchestrator.initiate({
      rail: initiateDto.paymentProvider,
      amount: initiateDto.amount,
      currency,
      payer: { mallUserId: userId!, centralUserId },
      metadata,
      reference,
      idempotencyKey: metadata.idempotencyKey,
      walletIdempotencyKey: this.paymentProviderService.buildWalletKey(
        'voucher-reload-hold',
        voucher.id,
        userId,
        metadata.idempotencyKey,
      ),
      walletHoldMetadata: {
        purpose: 'VOUCHER',
        voucherId: voucher.id,
        userId,
      },
      description: 'MCOM Mall voucher reload',
      intent: 'PURCHASE',
      splits: metadata.splits,
      walletMode: 'hold',
    });

    if (initiated.rail === 'mcom_wallet') {
      return {
        transactionId: initiated.holdId,
        holdId: initiated.holdId,
        expiresAt: initiated.expiresAt,
        provider: PaymentMethod.MCOM_WALLET,
      };
    }
    if (initiated.rail === 'stripe') {
      return {
        clientSecret: initiated.clientSecret,
        provider: PaymentMethod.STRIPE,
      };
    }
    return {
      orderId: initiated.orderId,
      approvalUrl: initiated.approvalUrl,
      provider: PaymentMethod.PAYPAL,
    };
  }

  async verifyAndCompleteReload(
    code: string,
    verifyDto: VerifyReloadDto,
    userId: string,
  ): Promise<Voucher> {
    const { reloadDetails, paymentProvider, transactionId } = verifyDto;
    const { amount } = reloadDetails;

    const voucher = await this.findActiveVoucherByCode(code);
    const product = await this.voucherProductRepository.findOne({
      where: { id: voucher.voucherProduct.id },
      relations: ['user'],
    });

    if (!product.user || !product.user.isActive) {
      throw new BadRequestException(
        'The owner of this voucher is no longer active. Reload payment cannot be verified.',
      );
    }

    if (
      product.approvalStatus !== ApprovalStatus.APPROVED ||
      product.adminDisabled
    ) {
      throw new BadRequestException(
        'This voucher product is no longer available for reloads.',
      );
    }

    if (!product.allowReloading) {
      throw new BadRequestException('This voucher cannot be reloaded.');
    }

    const currency = 'GBP';
    this.validatePurchaseAmount(amount, product);
    this.validateReloadAmountLimit(amount, product);
    const centralUserId = await this.requireCentralUserId(userId);
    const reloadSeller = {
      userId: product.user.id,
      centralUserId: product.user.centralUserId,
      externalId: `user:${product.user.id}`,
    };
    const expectedSplits = this.paymentProviderService.buildSellerSplits(
      amount,
      reloadSeller,
    );

    const verification = await this.paymentOrchestrator.confirm({
      rail: paymentProvider,
      reference: transactionId,
      amount,
      currency,
      payer: { mallUserId: userId, centralUserId },
      holdId:
        paymentProvider === PaymentMethod.MCOM_WALLET
          ? transactionId
          : undefined,
      contextReference: `voucher-reload-${voucher.id}-${userId}`,
      intent: 'PURCHASE',
      splits: expectedSplits,
      localContext: {
        purpose: 'VOUCHER_RELOAD',
        userId,
        code: voucher.code,
        amount,
      },
      idempotencyKey: this.paymentProviderService.buildWalletKey(
        'voucher-reload-capture',
        transactionId,
      ),
    });

    if (!verification.ok) {
      throw new BadRequestException(
        `Payment verification failed: ${verification.reason}`,
      );
    }

    const paidChargeId = verification.chargeId;
    const paidProviderRef = verification.providerRef;
    const paidFeeMinor = verification.feeMinor;
    const paidNetMinor = verification.netMinor;
    const paymentReference = verification.transactionId || transactionId;

    const localCharge = paidChargeId
      ? await this.paymentProviderService.getLocalChargeMeta(paidChargeId)
      : { splits: [], intent: null };
    const appliedSplits = localCharge.splits.length
      ? localCharge.splits
      : localCharge.intent === 'PURCHASE'
        ? expectedSplits ?? []
        : [];
    const sellerCashMinor = this.paymentProviderService.sellerCashMinor(
      appliedSplits,
      reloadSeller,
    );
    const localEarningAmount = Math.max(
      0,
      Number(amount) - Number(sellerCashMinor) / 100,
    );

    return this.dataSource.transaction(async (manager) => {
      const orderRepo = manager.getRepository(Order);
      const paymentRepo = manager.getRepository(OrderPayment);
      const voucherRepo = manager.getRepository(Voucher);

      // Lock the voucher balance before checking idempotency/funding so a
      // concurrent reload and redemption cannot overwrite each other.
      const lockedVoucher = await manager.findOne(Voucher, {
        where: { id: voucher.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lockedVoucher) throw new NotFoundException('Voucher not found.');
      if (lockedVoucher.status === VoucherStatus.DISABLED) {
        throw new BadRequestException('This voucher is currently disabled.');
      }
      if (lockedVoucher.expiresAt && new Date() > lockedVoucher.expiresAt) {
        throw new BadRequestException('This voucher has expired.');
      }

      // Idempotency check: only replay when this exact payment was used.
      const existingPayment = await paymentRepo.findOne({
        where: [
          { transactionId: paymentReference },
          ...(paidChargeId ? [{ mcomChargeId: paidChargeId }] : []),
        ],
      });
      if (existingPayment) {
        return lockedVoucher;
      }

      const newPayment = paymentRepo.create({
        user: { id: userId } as User,
        amount,
        currency,
        transactionId: paymentReference,
        paymentMethod: paymentProvider,
        mcomChargeId: paidChargeId,
        providerRef: paidProviderRef,
        feeMinor: paidFeeMinor,
        netMinor: paidNetMinor,
        status: 'paid',
      });
      const savedPayment = await paymentRepo.save(newPayment);

      const newOrder = orderRepo.create({
        user: { id: userId } as User,
        total: amount,
        payment: savedPayment,
        status: OrderStatus.COMPLETED,
      });
      const savedOrder = await orderRepo.save(newOrder);

      await this.paymentProviderService.allocateCharge(
        {
          mcomChargeId: paidChargeId || `wallet:${paymentReference}`,
          purpose: 'VOUCHER',
          entityType: 'order',
          entityId: savedOrder.id,
          userId,
          amountMinor: String(Math.round(Number(amount) * 100)),
          currency: 'GBP',
        },
        manager,
      );

      try {
        const dv = await this.digitalValueService.getByCode(voucher.code);
        await this.digitalValueService.fund(dv.id, { amount }, manager);
      } catch (e) {
        if (e instanceof NotFoundException) {
          /* ignore legacy */
        } else {
          throw e;
        }
      }

      const user = await manager.findOne(User, { where: { id: userId } });

      const balanceBefore = roundMoney(Number(lockedVoucher.balance));
      lockedVoucher.balance = roundMoney(balanceBefore + Number(amount));
      if (lockedVoucher.status === VoucherStatus.REDEEMED) {
        lockedVoucher.status = VoucherStatus.UNREDEEMED;
      }
      const savedVoucher = await voucherRepo.save(lockedVoucher);

      await this.createTransaction(
        {
          voucher: savedVoucher,
          amount,
          type: TransactionType.RELOAD,
          balanceBefore,
          balanceAfter: Number(savedVoucher.balance),
          order: savedOrder,
        },
        manager,
      );

      if (localEarningAmount > 0) {
        await this.walletService.creditEarning(
          {
            userId: voucher.voucherProduct.user.id,
            amount: localEarningAmount,
            type: WalletTransactionType.EARNING_VOUCHER,
            description: `Voucher reload - ${savedVoucher.code}`,
          },
          manager,
        );
      }

      // Process Cashback
      if (user?.email) {
        try {
          await this.centralIntegrationService.processCashback(
            user.email,
            Number(amount),
            CashbackEvent.VOUCHER_PURCHASE, // Treat as voucher purchase event for cashback
            transactionId,
          );
        } catch (error) {
          this.logger.error(
            `Failed to process cashback for voucher reload ${transactionId}: ${error.message}`,
          );
        }
      }

      return savedVoucher;
    });
  }

  async redeemVoucher(
    redeemDto: RedeemVoucherDto,
    requester?: { id: string; role?: string } | string,
  ): Promise<Voucher> {
    const { code, amount } = redeemDto;
    const requesterObj =
      typeof requester === 'string' ? { id: requester } : requester;

    return this.dataSource.transaction(async (manager) => {
      const voucherRepo = manager.getRepository(Voucher);
      const voucher = await this.lockAndLoadVoucher(voucherRepo, { code });

      if (!voucher) {
        throw new NotFoundException('Voucher not found.');
      }

      if (!requesterObj?.id) {
        // No caller context — deny by default to prevent anonymous code enumeration.
        throw new ForbiddenException(
          'Authentication context is required to redeem a voucher.',
        );
      }

      await this.assertVoucherAccess(
        voucher,
        { userId: requesterObj.id, role: requesterObj.role },
        manager,
      );

      await this.validateVoucherForRedemption(voucher, manager);

      const product = voucher.voucherProduct;
      const currentBalance = roundMoney(Number(voucher.balance));
      const redemptionAmount = roundMoney(
        amount !== undefined ? Number(amount) : currentBalance,
      );
      if (!Number.isFinite(redemptionAmount) || redemptionAmount <= 0) {
        throw new BadRequestException(
          'Redemption amount must be positive.',
        );
      }

      if (redemptionAmount > currentBalance) {
        throw new BadRequestException(
          'Redemption amount exceeds voucher balance.',
        );
      }

      // Partner-issued vouchers may not have a Mall voucher-product template.
      // They behave as spend-like balances, so partial redemption is allowed
      // unless an attached template explicitly forbids it.
      if (amount && product && product.allowPartialRedemption === false) {
        throw new BadRequestException(
          'This voucher does not allow partial redemption.',
        );
      }

      try {
        const dv = await this.digitalValueService.getByCode(code);
        await this.digitalValueService.redeem(
          dv.id,
          {
            amount: redemptionAmount,
            merchantId: undefined,
          },
          manager,
        );
      } catch (e) {
        if (e instanceof NotFoundException) {
          /* ignore legacy */
        } else {
          throw e;
        }
      }

      const balanceBefore = currentBalance;
      voucher.balance = roundMoney(balanceBefore - redemptionAmount);
      const balanceAfter = Number(voucher.balance);

      voucher.status =
        balanceAfter === 0
          ? VoucherStatus.REDEEMED
          : VoucherStatus.PARTIALLY_REDEEMED;

      await this.createTransaction(
        {
          voucher,
          amount: redemptionAmount,
          type: TransactionType.REDEMPTION,
          balanceBefore,
          balanceAfter,
          spentById: requesterObj?.id,
          notes: `Spent on voucher redemption.`,
        },
        manager,
      );

      return voucherRepo.save(voucher);
    });
  }

  async redeemForOrder(
    redeemDto: RedeemVoucherDto,
    order: Order,
    manager?: EntityManager,
  ): Promise<Voucher> {
    const { code, amount } = redeemDto;

    const entityManager = manager || this.dataSource.manager;
    const result = await entityManager.transaction(async (transactionalManager) => {
      const voucherRepo = transactionalManager.getRepository(Voucher);
      const voucher = await this.lockAndLoadVoucher(voucherRepo, { code });

      if (!voucher) {
        throw new NotFoundException('Voucher not found.');
      }

      // Authorization: buyer, recipient, issuer, accepted share, or admin.
      // Pending share invitees are rejected with an explicit message.
      const callerId = (order as any)?.user?.id;
      if (!callerId) {
        throw new ForbiddenException(
          'Authentication context is required to redeem a voucher.',
        );
      }
      await this.assertVoucherAccess(
        voucher,
        {
          userId: callerId,
          email: (order as any)?.user?.email,
          role: (order as any)?.user?.role,
        },
        transactionalManager,
      );

      await this.validateVoucherForRedemption(voucher, transactionalManager);

      const product = voucher.voucherProduct;
      const currentBalance = roundMoney(Number(voucher.balance));
      const redemptionAmount = roundMoney(
        amount !== undefined ? Number(amount) : currentBalance,
      );
      if (!Number.isFinite(redemptionAmount) || redemptionAmount <= 0) {
        throw new BadRequestException(
          'Redemption amount must be positive.',
        );
      }

      if (redemptionAmount > currentBalance) {
        throw new BadRequestException(
          'Redemption amount exceeds voucher balance.',
        );
      }

      // Partner-issued vouchers may not have a Mall voucher-product template.
      // They behave as spend-like balances, so partial redemption is allowed
      // unless an attached template explicitly forbids it.
      if (amount && product && product.allowPartialRedemption === false) {
        throw new BadRequestException(
          'This voucher does not allow partial redemption.',
        );
      }

      try {
        const dv = await this.digitalValueService.getByCode(code);
        await this.digitalValueService.redeem(
          dv.id,
          {
            amount: redemptionAmount,
            merchantId: order.business ? order.business.id : undefined,
          },
          transactionalManager,
        );
      } catch (e) {
        if (e instanceof NotFoundException) {
          /* ignore legacy */
        } else {
          throw e;
        }
      }

      const balanceBefore = currentBalance;
      voucher.balance = roundMoney(balanceBefore - redemptionAmount);
      const balanceAfter = Number(voucher.balance);

      voucher.status =
        balanceAfter === 0
          ? VoucherStatus.REDEEMED
          : VoucherStatus.PARTIALLY_REDEEMED;

      await this.createTransaction(
        {
          voucher,
          amount: redemptionAmount,
          type: TransactionType.REDEMPTION,
          balanceBefore,
          balanceAfter,
          spentById: callerId,
          businessId: order.business?.id ?? null,
          notes: `Spent on order ${order.id}.`,
          order,
        },
        transactionalManager,
      );

      return voucherRepo.save(voucher);
    });

    if (!manager && result.issuanceId) {
      this.eventEmitter?.emit(PARTNER_INSTRUMENT_CONSUMED_EVENT, {
        issuanceId: result.issuanceId,
        code: result.code,
        instrumentType: InstrumentType.VOUCHER,
        instrumentId: result.id,
        amount: amount ?? Number(result.initialValue),
        note: 'voucher_redeemed_at_checkout',
      });
    }

    return result;
  }

  async findUserVouchers(userId: string): Promise<Voucher[]> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    const email = this.normalizeEmail(user?.email);

    const qb = this.voucherRepository
      .createQueryBuilder('voucher')
      .leftJoinAndSelect('voucher.owner', 'owner')
      .leftJoinAndSelect('voucher.buyer', 'buyer')
      .leftJoinAndSelect('voucher.recipient', 'recipient')
      .leftJoinAndSelect('voucher.voucherProduct', 'voucherProduct')
      .leftJoinAndSelect('voucher.shares', 'shares')
      .where('buyer.id = :userId', { userId })
      .orWhere('recipient.id = :userId', { userId });

    if (email) {
      qb.orWhere('LOWER(voucher.recipientEmail) = :email', { email });
      qb.orWhere(
        `EXISTS (
          SELECT 1 FROM "voucher_shares" vs
          WHERE vs."voucher_id" = voucher.id
            AND vs.status = :acceptedStatus
            AND (vs."user_id" = :userId OR LOWER(vs.email) = :email)
        )`,
        { acceptedStatus: InstrumentShareStatus.ACCEPTED, userId, email },
      );
    } else {
      qb.orWhere(
        `EXISTS (
          SELECT 1 FROM "voucher_shares" vs
          WHERE vs."voucher_id" = voucher.id
            AND vs.status = :acceptedStatus
            AND vs."user_id" = :userId
        )`,
        { acceptedStatus: InstrumentShareStatus.ACCEPTED, userId },
      );
    }

    const vouchers = await qb.orderBy('voucher.createdAt', 'DESC').getMany();
    return vouchers.map(
      (voucher) => maskInstrumentForResponse(voucher) as unknown as Voucher,
    );
  }

  async findMyVoucherById(id: string, user: User): Promise<Voucher> {
    const voucher = await this.voucherRepository.findOne({
      where: { id },
      relations: [
        'owner',
        'buyer',
        'recipient',
        'voucherProduct',
        'voucherProduct.user',
        'business',
        'shares',
      ],
    });
    if (!voucher) {
      throw new NotFoundException('Voucher not found.');
    }
    await this.assertVoucherAccess(
      voucher,
      { userId: user.id, email: user.email, role: (user as any).role },
      undefined,
      voucher.shares,
    );
    return maskInstrumentForResponse(voucher) as unknown as Voucher;
  }

  private async findVoucherForCodeAccess(
    id: string,
    user: Pick<User, 'id' | 'email'> & { role?: string },
  ): Promise<Voucher> {
    const voucher = await this.voucherRepository.findOne({
      where: { id },
      relations: [
        'owner',
        'buyer',
        'recipient',
        'voucherProduct',
        'business',
        'shares',
      ],
    });
    if (!voucher) {
      throw new NotFoundException('Voucher not found.');
    }
    await this.assertVoucherAccess(
      voucher,
      { userId: user.id, email: user.email, role: (user as any).role },
      undefined,
      voucher.shares,
    );
    return voucher;
  }

  async requestVoucherCodeReveal(id: string, user: User) {
    const voucher = await this.findVoucherForCodeAccess(id, user);
    return this.instrumentCodeAccessService.revealForUser(user, {
      instrumentType: 'voucher',
      instrumentId: voucher.id,
      code: voucher.code,
      balance: voucher.balance,
      instrumentLabel: voucher.voucherProduct?.name || 'voucher',
    });
  }

  async verifyVoucherCodeReveal(id: string, user: User, otp: string) {
    const voucher = await this.findVoucherForCodeAccess(id, user);
    return this.instrumentCodeAccessService.verifyOtpForUser(user, {
      instrumentType: 'voucher',
      instrumentId: voucher.id,
      code: voucher.code,
      balance: voucher.balance,
      instrumentLabel: voucher.voucherProduct?.name || 'voucher',
      otp,
    });
  }

  async getTransactionsForVoucher(id: string, user: User) {
    const voucher = await this.findVoucherForCodeAccess(id, user);
    const transactions = await this.voucherTransactionRepository
      .createQueryBuilder('transaction')
      .leftJoinAndSelect('transaction.voucher', 'voucher')
      .leftJoinAndSelect('transaction.spentBy', 'spentBy')
      .leftJoinAndSelect('transaction.processedBy', 'processedBy')
      .leftJoinAndSelect('transaction.business', 'business')
      .leftJoinAndSelect('transaction.order', 'order')
      .where('voucher.id = :id', { id: voucher.id })
      .orderBy('transaction.createdAt', 'DESC')
      .getMany();

    return transactions.map((transaction) => ({
      id: transaction.id,
      type: transaction.type,
      amount: Number(transaction.amount),
      balanceBefore: Number(transaction.balanceBefore),
      balanceAfter: Number(transaction.balanceAfter),
      notes: transaction.notes,
      createdAt: transaction.createdAt,
      orderId: transaction.orderId ?? transaction.order?.id ?? null,
      business: transaction.business
        ? {
            id: transaction.business.id,
            businessName: transaction.business.businessName,
          }
        : null,
      spentBy: transaction.spentBy
        ? {
            id: transaction.spentBy.id,
            name:
              `${transaction.spentBy.firstName ?? ''} ${
                transaction.spentBy.lastName ?? ''
              }`.trim() || transaction.spentBy.email,
            email: transaction.spentBy.email,
          }
        : null,
      processedBy: transaction.processedBy
        ? {
            id: transaction.processedBy.id,
            name:
              `${transaction.processedBy.firstName ?? ''} ${
                transaction.processedBy.lastName ?? ''
              }`.trim() || transaction.processedBy.email,
            email: transaction.processedBy.email,
          }
        : null,
    }));
  }

  // --- Gifting / Sharing ---

  private async findVoucherForShareManagement(
    voucherId: string,
    userId: string,
  ): Promise<Voucher> {
    const voucher = await this.voucherRepository.findOne({
      where: { id: voucherId },
      relations: [
        'voucherProduct',
        'voucherProduct.user',
        'buyer',
        'recipient',
        'business',
      ],
    });
    if (!voucher) {
      throw new NotFoundException('Voucher not found.');
    }
    const isBuyer =
      voucher.buyer?.id === userId ||
      (voucher as any).buyerId === userId;
    if (!isBuyer) {
      throw new ForbiddenException(
        'You do not have permission to manage this voucher.',
      );
    }
    return voucher;
  }

  async listVoucherShares(voucherId: string, userId: string) {
    await this.findVoucherForShareManagement(voucherId, userId);
    return this.voucherShareRepository.find({
      where: { voucherId },
      relations: ['user'],
      order: { created_at: 'ASC' },
    });
  }

  async inviteVoucherShare(voucherId: string, email: string, userId: string) {
    const voucher = await this.findVoucherForShareManagement(voucherId, userId);
    if (!voucher.voucherProduct?.allowSharing) {
      throw new BadRequestException(
        'Sharing is not enabled for this voucher product.',
      );
    }
    const normalizedEmail = this.normalizeEmail(email);
    if (!normalizedEmail) {
      throw new BadRequestException('A valid email is required.');
    }
    const inviter = await this.userRepository.findOne({
      where: { id: userId },
    });
    if (this.normalizeEmail(inviter?.email) === normalizedEmail) {
      throw new BadRequestException('You cannot share a voucher with yourself.');
    }
    if (
      this.normalizeEmail(voucher.recipientEmail) === normalizedEmail &&
      voucher.buyer?.id === userId
    ) {
      throw new ConflictException('This person already has access.');
    }

    const invitedUser = await this.findUserByEmail(normalizedEmail);
    let share = await this.voucherShareRepository.findOne({
      where: { voucherId, email: normalizedEmail },
    });
    const alreadyCounted =
      share &&
      (share.status === InstrumentShareStatus.PENDING ||
        share.status === InstrumentShareStatus.ACCEPTED);
    if (!alreadyCounted) {
      const maxSharers = voucher.voucherProduct?.maxSharers;
      if (maxSharers != null) {
        const activeShareCount = await this.voucherShareRepository.count({
          where: {
            voucherId,
            role: InstrumentShareRole.SHARED,
            status: In([
              InstrumentShareStatus.PENDING,
              InstrumentShareStatus.ACCEPTED,
            ]),
          },
        });
        if (activeShareCount >= Number(maxSharers)) {
          throw new BadRequestException(
            `Sharing limit reached. You can share this voucher with up to ${Number(maxSharers)} ${
              Number(maxSharers) === 1 ? 'person' : 'people'
            }.`,
          );
        }
      }
    }
    if (share) {
      if (share.status === InstrumentShareStatus.ACCEPTED) {
        throw new ConflictException('This person already has access.');
      }
      if (share.role === InstrumentShareRole.RECIPIENT) {
        throw new ConflictException('This person is already the gift recipient.');
      }
      share.status = InstrumentShareStatus.PENDING;
      share.userId = invitedUser?.id ?? null;
      share.user = invitedUser ?? undefined;
      share.invitedById = userId;
      share.acceptedAt = null;
      share = await this.voucherShareRepository.save(share);
    } else {
      share = await this.voucherShareRepository.save(
        this.voucherShareRepository.create({
          voucherId,
          voucher: { id: voucherId } as Voucher,
          email: normalizedEmail,
          userId: invitedUser?.id ?? null,
          user: invitedUser ?? undefined,
          role: InstrumentShareRole.SHARED,
          status: InstrumentShareStatus.PENDING,
          invitedById: userId,
        }),
      );
    }

    const frontendUrl = (
      process.env.MALL_FRONTEND_URL ||
      process.env.FRONTEND_URL ||
      'http://localhost:3003'
    ).replace(/\/$/, '');
    const inviterName =
      `${inviter?.firstName ?? ''} ${inviter?.lastName ?? ''}`.trim() ||
      inviter?.email ||
      'A friend';
    const invitePayload = {
      to: normalizedEmail,
      inviterName,
      inviterEmail: inviter?.email,
      instrumentType: 'voucher' as const,
      instrumentName: voucher.voucherProduct?.name,
      businessName: voucher.business?.businessName,
      acceptUrl: `${frontendUrl}/dashboard/history/my-vouchers`,
    };
    try {
      if (this.emailQueueService) {
        await this.emailQueueService.enqueueInstrumentShareInvite({
          ...invitePayload,
          dedupeKey: `share-invite:voucher:${share.id}:${Date.now()}`,
        });
      } else {
        await this.emailService.sendInstrumentShareInvite(invitePayload);
      }
    } catch (err: any) {
      this.logger.warn(
        `Share invite email failed for voucher ${voucher.id}: ${err?.message}`,
      );
    }

    return share;
  }

  private async findShareForRecipient(shareId: string, user: User) {
    const share = await this.voucherShareRepository.findOne({
      where: { id: shareId },
      relations: ['voucher', 'voucher.voucherProduct', 'voucher.buyer'],
    });
    if (!share) {
      throw new NotFoundException('Share invitation not found.');
    }
    const email = this.normalizeEmail(user.email);
    const matches =
      (share.userId && share.userId === user.id) ||
      (email && this.normalizeEmail(share.email) === email);
    if (!matches) {
      throw new ForbiddenException(
        'This share invitation belongs to another account.',
      );
    }
    return share;
  }

  async acceptVoucherShare(shareId: string, user: User) {
    const share = await this.findShareForRecipient(shareId, user);
    if (share.status !== InstrumentShareStatus.PENDING) {
      throw new BadRequestException(
        'This share invitation is no longer pending.',
      );
    }
    const voucher = share.voucher;
    if (!voucher || voucher.status === VoucherStatus.DISABLED) {
      throw new BadRequestException('This voucher is not active.');
    }
    if (voucher.expiresAt && new Date() > voucher.expiresAt) {
      throw new BadRequestException('This voucher has expired.');
    }
    share.status = InstrumentShareStatus.ACCEPTED;
    share.userId = user.id;
    share.user = user;
    share.acceptedAt = new Date();
    const saved = await this.voucherShareRepository.save(share);
    const maskedVoucher = maskInstrumentForResponse(voucher) as unknown as Voucher;
    saved.voucher = maskedVoucher;
    return {
      share: saved,
      voucher: maskedVoucher,
    };
  }

  async declineVoucherShare(shareId: string, user: User) {
    const share = await this.findShareForRecipient(shareId, user);
    if (share.status !== InstrumentShareStatus.PENDING) {
      throw new BadRequestException(
        'This share invitation is no longer pending.',
      );
    }
    share.status = InstrumentShareStatus.DECLINED;
    share.userId = user.id;
    const saved = await this.voucherShareRepository.save(share);
    if (saved.voucher) {
      saved.voucher = maskInstrumentForResponse(
        saved.voucher,
      ) as unknown as Voucher;
    }
    return saved;
  }

  async revokeVoucherShare(voucherId: string, shareId: string, userId: string) {
    await this.findVoucherForShareManagement(voucherId, userId);
    const share = await this.voucherShareRepository.findOne({
      where: { id: shareId, voucherId },
    });
    if (!share) {
      throw new NotFoundException('Share not found.');
    }
    share.status = InstrumentShareStatus.REVOKED;
    return this.voucherShareRepository.save(share);
  }

  async findIncomingVoucherShares(user: User): Promise<any[]> {
    const email = this.normalizeEmail(user.email);
    if (!email) return [];
    const shares = await this.voucherShareRepository
      .createQueryBuilder('share')
      .leftJoinAndSelect('share.voucher', 'voucher')
      .leftJoinAndSelect('voucher.voucherProduct', 'voucherProduct')
      .leftJoinAndSelect('voucher.business', 'business')
      .where('LOWER(share.email) = :email', { email })
      .andWhere('share.status = :status', {
        status: InstrumentShareStatus.PENDING,
      })
      .orderBy('share.created_at', 'DESC')
      .getMany();

    return shares.map((share) => ({
      id: share.id,
      email: share.email,
      role: share.role,
      status: share.status,
      createdAt: share.created_at,
      voucher: share.voucher
        ? {
            id: share.voucher.id,
            balance: Number(share.voucher.balance),
            status: share.voucher.status,
            expiresAt: share.voucher.expiresAt,
            voucherProduct: share.voucher.voucherProduct
              ? {
                  id: share.voucher.voucherProduct.id,
                  name: share.voucher.voucherProduct.name,
                  description: share.voucher.voucherProduct.description,
                  backgroundImage: share.voucher.voucherProduct.backgroundImage,
                  textColor: share.voucher.voucherProduct.textColor,
                }
              : null,
            business: share.voucher.business
              ? {
                  id: share.voucher.business.id,
                  businessName: share.voucher.business.businessName,
                }
              : null,
          }
        : null,
    }));
  }

  async findVouchersSharedWithMe(user: User): Promise<Voucher[]> {
    const email = this.normalizeEmail(user.email);
    const acceptedShares = await this.voucherShareRepository
      .createQueryBuilder('share')
      .leftJoinAndSelect('share.voucher', 'voucher')
      .leftJoinAndSelect('voucher.voucherProduct', 'voucherProduct')
      .leftJoinAndSelect('voucher.business', 'business')
      .where('share.status = :status', {
        status: InstrumentShareStatus.ACCEPTED,
      })
      .andWhere(
        email
          ? '(share.userId = :userId OR LOWER(share.email) = :email)'
          : 'share.userId = :userId',
        email ? { userId: user.id, email } : { userId: user.id },
      )
      .orderBy('share.created_at', 'DESC')
      .getMany();

    const vouchers: Voucher[] = [];
    for (const share of acceptedShares) {
      if (
        share.voucher &&
        !vouchers.some((existing) => existing.id === share.voucher.id)
      ) {
        vouchers.push(
          maskInstrumentForResponse(share.voucher) as unknown as Voucher,
        );
      }
    }

    if (email) {
      const legacyGifts = await this.voucherRepository
        .createQueryBuilder('voucher')
        .leftJoinAndSelect('voucher.voucherProduct', 'voucherProduct')
        .leftJoinAndSelect('voucher.business', 'business')
        .leftJoin('voucher.buyer', 'buyer')
        .where('LOWER(voucher.recipientEmail) = :email', { email })
        .andWhere('buyer.id IS NOT NULL')
        .andWhere('buyer.id != :userId', { userId: user.id })
        .getMany();
      for (const voucher of legacyGifts) {
        if (!vouchers.some((existing) => existing.id === voucher.id)) {
          vouchers.push(
            maskInstrumentForResponse(voucher) as unknown as Voucher,
          );
        }
      }
    }
    return vouchers;
  }

  // --- Admin & Utility Methods ---

  async findVoucherByCode(code: string): Promise<Voucher> {
    const voucher = await this.voucherRepository.findOne({
      where: { code },
      relations: [
        'voucherProduct',
        'voucherProduct.user',
        'transactions',
        'owner',
        'owner.businesses',
        'buyer',
        'recipient',
        'business',
      ],
    });
    if (!voucher) {
      throw new NotFoundException('Voucher not found.');
    }
    return voucher;
  }

  /**
   * Balance for a voucher the authenticated user is entitled to see.
   *
   * The public `GET /vouchers/:code` endpoint deliberately masks the balance.
   * Checkout needs it to let a shopper apply the voucher, so this method
   * authorises the caller first: they must own the voucher, or their account
   * email must match the reward recipient (covers vouchers materialised before
   * the shopper signed up).
   */
  async getOwnedVoucherBalance(code: string, user: User) {
    const voucher = await this.voucherRepository.findOne({
      where: { code },
      relations: ['voucherProduct', 'owner', 'buyer', 'recipient'],
    });
    if (!voucher) {
      throw new NotFoundException('Voucher not found.');
    }

    try {
      await this.assertVoucherAccess(voucher, {
        userId: user.id,
        email: user.email,
        role: (user as any).role,
      });
    } catch (error) {
      if (error instanceof ForbiddenException) {
        throw new ForbiddenException(
          'You do not have permission to view this voucher.',
        );
      }
      throw error;
    }

    return this.toVoucherBalancePayload(voucher);
  }

  private toVoucherBalancePayload(voucher: Voucher) {
    return {
      code: voucher.code,
      status: voucher.status,
      balance: Number(voucher.balance),
      currency: 'GBP',
      initialValue: Number(voucher.initialValue),
      expiresAt: voucher.expiresAt,
      allowPartialRedemption:
        voucher.voucherProduct?.allowPartialRedemption ?? true,
    };
  }

  private async loadVoucherForCheckout(code: string): Promise<Voucher> {
    const voucher = await this.voucherRepository.findOne({
      where: { code },
      relations: [
        'voucherProduct',
        'owner',
        'owner.businesses',
        'buyer',
        'recipient',
        'business',
        'shares',
      ],
    });
    if (!voucher) {
      throw new NotFoundException('Voucher not found.');
    }
    if (
      voucher.status === VoucherStatus.REDEEMED ||
      voucher.status === VoucherStatus.DISABLED ||
      (voucher.expiresAt && new Date() > voucher.expiresAt)
    ) {
      throw new BadRequestException('Voucher is invalid or expired.');
    }
    return voucher;
  }

  /**
   * Who receives the checkout authorisation OTP when the voucher does not
   * belong to the shopper? Prefer the buyer, then the recipient, then the
   * stored owner account.
   */
  private async resolveVoucherOtpRecipient(
    voucher: Voucher,
  ): Promise<{ userId?: string | null; email: string; name?: string }> {
    const buyer = voucher.buyer as User | undefined;
    if (buyer?.email) {
      return {
        userId: buyer.id,
        email: buyer.email,
        name:
          `${buyer.firstName ?? ''} ${buyer.lastName ?? ''}`.trim() ||
          buyer.email,
      };
    }
    const buyerId = (voucher as any).buyerId;
    if (buyerId) {
      const loadedBuyer = await this.userRepository.findOne({
        where: { id: buyerId },
      });
      if (loadedBuyer?.email) {
        return {
          userId: loadedBuyer.id,
          email: loadedBuyer.email,
          name:
            `${loadedBuyer.firstName ?? ''} ${loadedBuyer.lastName ?? ''}`.trim() ||
            loadedBuyer.email,
        };
      }
    }

    const recipient = voucher.recipient as User | undefined;
    if (recipient?.email) {
      return {
        userId: recipient.id,
        email: recipient.email,
        name:
          `${recipient.firstName ?? ''} ${recipient.lastName ?? ''}`.trim() ||
          recipient.email,
      };
    }
    if (voucher.recipientEmail) {
      const recipientUser = await this.findUserByEmail(voucher.recipientEmail);
      return {
        userId: recipientUser?.id ?? null,
        email: voucher.recipientEmail,
        name:
          voucher.recipientName ||
          `${recipientUser?.firstName ?? ''} ${recipientUser?.lastName ?? ''}`.trim() ||
          recipientUser?.email ||
          voucher.recipientEmail,
      };
    }

    const owner = voucher.owner as User | undefined;
    if (owner?.email) {
      return {
        userId: owner.id,
        email: owner.email,
        name:
          `${owner.firstName ?? ''} ${owner.lastName ?? ''}`.trim() ||
          owner.email,
      };
    }
    const ownerId = (voucher as any).ownerId;
    if (ownerId) {
      const loadedOwner = await this.userRepository.findOne({
        where: { id: ownerId },
      });
      if (loadedOwner?.email) {
        return {
          userId: loadedOwner.id,
          email: loadedOwner.email,
          name:
            `${loadedOwner.firstName ?? ''} ${loadedOwner.lastName ?? ''}`.trim() ||
            loadedOwner.email,
        };
      }
    }

    throw new BadRequestException(
      'No owner email is registered for this voucher.',
    );
  }

  /**
   * Checkout balance lookup with ownership guard.
   *
   * Entitled shoppers (buyer, recipient, accepted share) get the balance
   * immediately. Everyone else triggers an OTP to the voucher owner and must
   * verify it before the balance is returned and the voucher can be applied.
   */
  async requestVoucherCheckoutBalance(
    code: string,
    user: Pick<User, 'id' | 'email' | 'firstName' | 'lastName'> & {
      role?: string | null;
    },
  ): Promise<
    | (ReturnType<VoucherService['toVoucherBalancePayload']> & {
        requiresOtp: false;
      })
    | CheckoutOtpChallenge
  > {
    const voucher = await this.loadVoucherForCheckout(code);
    const shares =
      (voucher.shares as VoucherShare[] | undefined) ??
      (await this.loadSharesForVoucher(voucher.id));
    const email =
      this.normalizeEmail(user.email) || (await this.getUserEmail(user.id));
    const access =
      user.role === UserRole.ADMIN
        ? 'allowed'
        : this.evaluateVoucherAccess(voucher, user.id, email, shares);
    if (access === 'allowed') {
      return {
        requiresOtp: false,
        ...this.toVoucherBalancePayload(voucher),
      };
    }

    const recipient = await this.resolveVoucherOtpRecipient(voucher);
    return this.instrumentCodeAccessService.requestCheckoutOtp({
      instrumentType: 'voucher',
      instrumentId: voucher.id,
      requester: user,
      ownerId: recipient.userId ?? null,
      ownerEmail: recipient.email,
      ownerName: recipient.name,
      instrumentLabel: voucher.voucherProduct?.name || 'voucher',
    });
  }

  async verifyVoucherCheckoutBalance(
    code: string,
    otp: string,
    user: Pick<User, 'id'>,
  ): Promise<
    ReturnType<VoucherService['toVoucherBalancePayload']> & {
      requiresOtp: false;
    }
  > {
    const voucher = await this.loadVoucherForCheckout(code);
    await this.instrumentCodeAccessService.verifyCheckoutOtp({
      instrumentType: 'voucher',
      instrumentId: voucher.id,
      requesterId: user.id,
      otp,
    });
    return {
      requiresOtp: false,
      ...this.toVoucherBalancePayload(voucher),
    };
  }

  async findPublicVoucherByCode(code: string) {
    const voucher = await this.voucherRepository.findOne({
      where: { code },
      relations: ['voucherProduct'],
    });
    if (!voucher) {
      throw new NotFoundException('Voucher not found.');
    }
    // Never expose balance, owner PII, or transaction history publicly —
    // callers must authenticate + prove ownership to redeem or view value.
    return {
      code: voucher.code,
      status: voucher.status,
      expiresAt: voucher.expiresAt,
      voucherProduct: voucher.voucherProduct
        ? {
            id: voucher.voucherProduct.id,
            name: voucher.voucherProduct.name,
            allowPartialRedemption:
              voucher.voucherProduct.allowPartialRedemption,
          }
        : null,
    };
  }

  /**
   * Consume a voucher against a service booking without requiring an Order.
   */
  async consumeForBooking(
    input: {
      code: string;
      amount: number;
      userId: string;
      businessId?: string;
      bookingId?: string;
    },
    manager?: EntityManager,
  ): Promise<void> {
    const amount = roundMoney(input.amount);
    if (amount <= 0) {
      throw new BadRequestException('Redemption amount must be positive.');
    }
    const entityManager = manager || this.dataSource.manager;
    let consumed: Voucher | null = null;

    await entityManager.transaction(async (transactionalManager) => {
      const voucherRepo = transactionalManager.getRepository(Voucher);
      const voucher = await this.lockAndLoadVoucher(voucherRepo, {
        code: input.code,
      });
      if (!voucher) throw new NotFoundException('Voucher not found.');

      await this.assertVoucherAccess(
        voucher,
        { userId: input.userId },
        transactionalManager,
      );

      await this.validateVoucherForRedemption(voucher, transactionalManager);

      const currentBalance = roundMoney(Number(voucher.balance));
      if (amount > currentBalance) {
        throw new BadRequestException(
          'Redemption amount exceeds voucher balance.',
        );
      }
      if (
        voucher.voucherProduct &&
        !voucher.voucherProduct.allowPartialRedemption &&
        amount < currentBalance
      ) {
        throw new BadRequestException(
          'This voucher does not allow partial redemption.',
        );
      }

      try {
        const dv = await this.digitalValueService.getByCode(input.code);
        await this.digitalValueService.redeem(
          dv.id,
          { amount, merchantId: input.businessId },
          transactionalManager,
        );
      } catch (e) {
        if (!(e instanceof NotFoundException)) throw e;
      }

      const balanceBefore = currentBalance;
      voucher.balance = roundMoney(balanceBefore - amount);
      const balanceAfter = Number(voucher.balance);
      voucher.status =
        balanceAfter === 0
          ? VoucherStatus.REDEEMED
          : VoucherStatus.PARTIALLY_REDEEMED;

      await this.createTransaction(
        {
          voucher,
          amount,
          type: TransactionType.REDEMPTION,
          balanceBefore,
          balanceAfter,
          spentById: input.userId,
          businessId: input.businessId ?? null,
          notes: `Spent on booking ${input.bookingId ?? ''}`.trim(),
        },
        transactionalManager,
      );

      consumed = await voucherRepo.save(voucher);
    });

    if (!manager && consumed?.issuanceId) {
      this.eventEmitter?.emit(PARTNER_INSTRUMENT_CONSUMED_EVENT, {
        issuanceId: consumed.issuanceId,
        code: consumed.code,
        instrumentType: InstrumentType.VOUCHER,
        instrumentId: consumed.id,
        amount,
        note: 'voucher_redeemed_for_booking',
      });
    }
  }

  async manuallyMarkAsRedeemed(
    code: string,
    staffId: string,
  ): Promise<Voucher> {
    const result = await this.dataSource.transaction(async (manager) => {
      const voucherRepo = manager.getRepository(Voucher);
      const voucher = await this.lockAndLoadVoucher(voucherRepo, { code });

      if (!voucher) {
        throw new NotFoundException('Voucher not found.');
      }

      // Authorization: only the issuing merchant may manually redeem a voucher.
      const merchantId =
        (voucher.voucherProduct as any)?.user?.id ||
        (voucher.voucherProduct as any)?.userId;
      if (!merchantId || merchantId !== staffId) {
        throw new ForbiddenException(
          'You are not authorized to redeem this voucher.',
        );
      }

      await this.validateVoucherForRedemption(voucher, manager);

      const balanceBefore = roundMoney(Number(voucher.balance));
      const redemptionAmount = balanceBefore;
      if (redemptionAmount <= 0) {
        throw new BadRequestException('Voucher has no balance to redeem.');
      }

      try {
        const dv = await this.digitalValueService.getByCode(code);
        await this.digitalValueService.redeem(
          dv.id,
          {
            amount: redemptionAmount,
            merchantId: undefined,
          },
          manager,
        );
      } catch (e) {
        if (e instanceof NotFoundException) {
          /* ignore legacy */
        } else {
          throw e;
        }
      }

      voucher.balance = 0;
      const balanceAfter = 0;

      await this.createTransaction(
        {
          voucher,
          amount: redemptionAmount,
          type: TransactionType.REDEMPTION,
          balanceBefore,
          balanceAfter,
          processedById: staffId,
          spentById: staffId,
          businessId: voucher.business?.id ?? voucher.businessId ?? null,
          notes: 'Manually marked as redeemed by staff.',
        },
        manager,
      );

      voucher.status = VoucherStatus.REDEEMED;
      return voucherRepo.save(voucher);
    });

    if (result.issuanceId) {
      this.eventEmitter?.emit(PARTNER_INSTRUMENT_CONSUMED_EVENT, {
        issuanceId: result.issuanceId,
        code: result.code,
        instrumentType: InstrumentType.VOUCHER,
        instrumentId: result.id,
        amount: Number(result.initialValue),
        note: 'voucher_redeemed_manually',
      });
    }

    return result;
  }

  // --- Statistics and History ---

  async findAllVouchers(ownerId: string, query: VoucherHistoryQueryDto) {
    const qb = this.voucherRepository
      .createQueryBuilder('voucher')
      .leftJoinAndSelect('voucher.buyer', 'buyer')
      .leftJoinAndSelect('voucher.recipient', 'recipient')
      .leftJoinAndSelect('voucher.voucherProduct', 'voucherProduct')
      .where('voucher.ownerId = :ownerId', { ownerId })
      .orderBy('voucher.createdAt', query.order ?? 'DESC')
      .skip(query.skip ?? 0)
      .take(query.take ?? 50);

    if (query.startDate) {
      qb.andWhere('voucher.createdAt >= :startDate', {
        startDate: query.startDate,
      });
    }

    if (query.endDate) {
      qb.andWhere('voucher.createdAt <= :endDate', {
        endDate: query.endDate,
      });
    }

    const [vouchers, total] = await qb.getManyAndCount();

    const items = vouchers.map((voucher) => ({
      id: voucher.id,
      code: voucher.code,
      status: voucher.status,
      initialValue: voucher.initialValue,
      balance: voucher.balance,
      createdAt: voucher.createdAt,
      expiresAt: voucher.expiresAt,
      buyer: voucher.buyer
        ? {
            id: voucher.buyer.id,
            name: voucher.buyer.name,
            email: voucher.buyer.email,
          }
        : null,
      recipient: voucher.recipient
        ? { id: voucher.recipient.id, name: voucher.recipient.name }
        : null,
      product: voucher.voucherProduct
        ? {
            id: voucher.voucherProduct.id,
            name: voucher.voucherProduct.name,
          }
        : null,
    }));

    const pageMeta = new PageMetaDto({
      pageOptionsDto: query,
      itemCount: vouchers.length,
      totalItems: total,
    });

    return new PageDto(items, pageMeta);
  }

  async getVoucherProductAnalytics(productId: string): Promise<any> {
    const product = await this.voucherProductRepository.findOne({
      where: { id: productId },
      relations: ['vouchers'],
    });
    if (!product) {
      throw new NotFoundException(
        `Voucher product with ID ${productId} not found`,
      );
    }

    const vouchers = product.vouchers ?? [];
    const totalSold = vouchers.length;
    const totalRedeemed = vouchers.filter(
      (voucher) => voucher.status === 'redeemed',
    ).length;
    const totalValue = vouchers.reduce(
      (sum, voucher) => sum + Number(voucher.initialValue ?? 0),
      0,
    );
    const redeemedValue = vouchers.reduce(
      (sum, voucher) =>
        sum +
        (Number(voucher.initialValue ?? 0) - Number(voucher.balance ?? 0)),
      0,
    );
    const redemptionRate =
      totalSold > 0 ? Math.round((totalRedeemed / totalSold) * 100) : 0;

    return {
      product: {
        id: product.id,
        name: product.name,
        value: product.value,
        valueType: product.valueType,
      },
      metrics: {
        totalSold,
        totalRedeemed,
        redemptionRate,
        totalValue,
        redeemedValue,
        outstandingValue: totalValue - redeemedValue,
      },
      recentTransactions: vouchers.slice(0, 20),
    };
  }

  async getSummaryStatistics(
    ownerId: string,
  ): Promise<VoucherSummaryStatisticsDto> {
    const soldQuery = this.voucherTransactionRepository
      .createQueryBuilder('transaction')
      .innerJoin('transaction.voucher', 'voucher')
      .select('SUM(transaction.amount) / 100.0', 'total')
      .where('voucher.ownerId = :ownerId', { ownerId })
      .andWhere('transaction.type = :type', { type: TransactionType.PURCHASE });

    const redeemedQuery = this.voucherTransactionRepository
      .createQueryBuilder('transaction')
      .innerJoin('transaction.voucher', 'voucher')
      .select('SUM(transaction.amount) / 100.0', 'total')
      .where('voucher.ownerId = :ownerId', { ownerId })
      .andWhere('transaction.type = :type', {
        type: TransactionType.REDEMPTION,
      });

    const [sold, redeemed] = await Promise.all([
      soldQuery.getRawOne(),
      redeemedQuery.getRawOne(),
    ]);

    const totalSold = parseFloat(sold.total) || 0;
    const totalRedeemed = parseFloat(redeemed.total) || 0;

    return {
      totalSold,
      totalRedeemed,
      outstandingLiability: totalSold - totalRedeemed,
    };
  }

  async getTransactionHistory(
    ownerId: string,
    query: VoucherHistoryQueryDto,
  ): Promise<PageDto<VoucherTransactionHistoryDto>> {
    const qb = this.voucherTransactionRepository
      .createQueryBuilder('transaction')
      .innerJoinAndSelect('transaction.voucher', 'voucher')
      .innerJoinAndSelect('voucher.buyer', 'buyer')
      .where('voucher.ownerId = :ownerId', { ownerId })
      .orderBy('transaction.createdAt', query.order)
      .skip(query.skip)
      .take(query.take);

    if (query.startDate) {
      qb.andWhere('transaction.createdAt >= :startDate', {
        startDate: query.startDate,
      });
    }

    if (query.endDate) {
      qb.andWhere('transaction.createdAt <= :endDate', {
        endDate: query.endDate,
      });
    }

    const [transactions, total] = await qb.getManyAndCount();

    const history = transactions.map((t) => ({
      id: t.id,
      amount: t.amount,
      type: t.type,
      createdAt: t.createdAt,
      customer: {
        id: t.voucher.buyer.id,
        name: t.voucher.buyer.name,
        email: t.voucher.buyer.email,
      },
    }));

    const pageMeta = new PageMetaDto({
      pageOptionsDto: query,
      itemCount: transactions.length,
      totalItems: total,
    });

    return new PageDto(history, pageMeta);
  }

  /**
   * Lock a voucher row without joins, then load its nullable relations.
   *
   * Postgres rejects `FOR UPDATE` on the nullable side of an outer join, which
   * TypeORM emits for `relations: [...]` + `pessimistic_write`. Locking the base
   * row first keeps redemption atomic without hitting that error.
   */
  private async lockAndLoadVoucher(
    voucherRepo: Repository<Voucher>,
    where: { code?: string; id?: string },
  ): Promise<Voucher | null> {
    const locked = await voucherRepo.findOne({
      where,
      lock: { mode: 'pessimistic_write' },
    });
    if (!locked) return null;
    return (
      (await voucherRepo.findOne({
        where: { id: locked.id },
        relations: [
          'voucherProduct',
          'voucherProduct.user',
          'owner',
          'buyer',
          'recipient',
          'business',
        ],
      })) ?? locked
    );
  }

  private async findActiveVoucherByCode(code: string): Promise<Voucher> {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        code,
      );
    const voucher = await this.voucherRepository.findOne({
      where: isUuid ? [{ code }, { id: code }] : { code },
      relations: [
        'voucherProduct',
        'voucherProduct.user',
        'owner',
        'business',
      ],
    });

    if (!voucher) {
      throw new NotFoundException('Voucher not found.');
    }
    if (voucher.status === VoucherStatus.DISABLED) {
      throw new BadRequestException('This voucher is not active.');
    }
    if (voucher.expiresAt && new Date() > voucher.expiresAt) {
      throw new BadRequestException('This voucher has expired.');
    }
    if (voucher.status === VoucherStatus.REDEEMED) {
      throw new BadRequestException('This voucher has been fully redeemed.');
    }

    return voucher;
  }
  // --- Partner (ecosystem M2M) Integration Methods ---

  /**
   * Issue a voucher reward on behalf of an ecosystem partner (e.g. MCOM
   * Rewards). Called over the zero-hop service mesh — the caller is
   * authenticated by an RS256 service token, never a shared secret.
   */
  async createPartnerVoucher(payload: {
    amount: number;
    recipientEmail?: string;
    recipientName?: string;
    message?: string;
    businessName?: string;
    code?: string;
    issuanceId?: string;
    templateId?: string;
    businessId?: string;
    scope?: InstrumentScopeDto;
    metadata?: Record<string, any>;
    context?: PartnerRequestContext;
    expiresAt?: string;
  }): Promise<Voucher> {
    const amount = roundMoney(Number(payload.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Voucher amount must be positive.');
    }
    const {
      recipientEmail,
      recipientName,
      message,
      businessName,
      issuanceId,
    } = payload;
    const sourceApp = 'mcom-rewards';

    if (issuanceId) {
      const existing = await this.voucherRepository.findOne({
        where: { sourceApp, issuanceId },
      });
      if (existing) return markReplayed(existing);
    }

    const providedCode = (payload.code || '').trim();
    if (providedCode) {
      const existingCode = await this.voucherRepository.findOne({
        where: { code: providedCode },
      });
      if (existingCode) {
        if (issuanceId && existingCode.issuanceId !== issuanceId) {
          throw new ConflictException(
            'CODE_ALREADY_USED: this code belongs to a different issuance.',
          );
        }
        return markReplayed(existingCode);
      }
    }

    let product: VoucherProduct | null = null;
    if (payload.templateId) {
      product = await this.voucherProductRepository.findOne({
        where: { id: payload.templateId },
        relations: ['user'],
      });
      if (!product) throw new NotFoundException('Voucher product not found.');
      if (!product.isEnabled || product.status === 'inactive') {
        throw new UnprocessableEntityException('TEMPLATE_INACTIVE');
      }
      if (
        product.approvalStatus !== ApprovalStatus.APPROVED ||
        product.adminDisabled
      ) {
        throw new UnprocessableEntityException('TEMPLATE_NOT_AVAILABLE');
      }
      this.assertVoucherAmount(amount, product);
    }

    let business: Business | null = null;
    if (payload.businessId) {
      business = await this.businessRepository.findOne({
        where: { id: payload.businessId },
        relations: ['user'],
      });
      if (!business) throw new NotFoundException('Business not found.');
    } else if (product?.user?.id) {
      business = await this.businessRepository.findOne({
        where: { user: { id: product.user.id } },
        relations: ['user'],
      });
    }

    if (
      product &&
      business &&
      product.user?.id &&
      product.user.id !== business.user?.id
    ) {
      throw new ForbiddenException(
        'TEMPLATE_NOT_OWNED: the voucher product is not owned by the bound business.',
      );
    }

    const expiresAt = payload.expiresAt
      ? new Date(payload.expiresAt)
      : product?.expiryDays
        ? new Date(Date.now() + Number(product.expiryDays) * 86_400_000)
        : new Date(new Date().setFullYear(new Date().getFullYear() + 1));

    const owner = recipientEmail
      ? await this.userRepository.findOne({ where: { email: recipientEmail } })
      : null;

    const dv = await this.digitalValueService.create({
      type: DigitalValueType.VOUCHER,
      initialValue: amount,
      ownerId: owner?.id,
      metadata: {
        recipientEmail,
        recipientName,
        personalMessage: message,
        businessName,
        issuanceId: issuanceId ?? null,
        templateId: product?.id ?? null,
        businessId: business?.id ?? null,
      },
      expiryDate: expiresAt.toISOString(),
    });

    const newVoucher = this.voucherRepository.create({
      code: providedCode || dv.code,
      initialValue: amount,
      balance: amount,
      status: VoucherStatus.UNREDEEMED,
      expiresAt,
      owner: owner || null,
      buyer: owner || null,
      recipientEmail,
      recipientName,
      personalMessage: message || `Reward from ${businessName || 'MCOM Rewards'}`,
      voucherProduct: product || null,
      business: business || null,
      businessId: business?.id ?? null,
      issuanceId: issuanceId ?? null,
      sourceApp: issuanceId ? sourceApp : null,
      metadata: {
        ...(payload.metadata ?? {}),
        businessName,
        templateId: product?.id ?? null,
        allowPartialRedemption: product?.allowPartialRedemption ?? true,
        allowReloading: product?.allowReloading ?? false,
        usage: product?.usage ?? null,
      },
    });

    let savedVoucher: Voucher;
    try {
      savedVoucher = await this.voucherRepository.save(newVoucher);
    } catch (err: any) {
      if (err?.code === '23505') {
        const existing = issuanceId
          ? await this.voucherRepository.findOne({
              where: { sourceApp, issuanceId },
            })
          : await this.voucherRepository.findOne({
              where: { code: providedCode },
            });
        if (existing) {
          if (
            issuanceId &&
            existing.issuanceId &&
            existing.issuanceId !== issuanceId
          ) {
            throw new ConflictException(
              'CODE_ALREADY_USED: this code belongs to a different issuance.',
            );
          }
          return markReplayed(existing);
        }
      }
      throw err;
    }

    await this.createTransaction({
      voucher: savedVoucher,
      amount,
      type: TransactionType.PURCHASE,
      balanceBefore: 0,
      balanceAfter: amount,
      notes: `Generated by Loyalty System for ${businessName || 'MCOM Rewards'}`,
    });

    if (
      this.instrumentScopeService &&
      payload.context?.scopeEnabled !== false &&
      (payload.scope || business || product?.scopeConfig)
    ) {
      await this.instrumentScopeService.saveScope({
        instrumentType: InstrumentType.VOUCHER,
        instrumentId: savedVoucher.id,
        businessId: business?.id ?? null,
        scope: payload.scope,
        context: payload.context,
        templateScope: (product?.scopeConfig as any) ?? null,
        tenantBusinessId: business?.id ?? null,
      });
    }

    return savedVoucher;
  }

  private assertVoucherAmount(
    amount: number,
    product: VoucherProduct,
  ): void {
    const fixed = (product.fixedAmounts || []).map((value) => Number(value));
    const matchesFixed = fixed.includes(amount);
    const withinCustom =
      product.allowCustomAmount &&
      (product.minCustomAmount === null ||
        product.minCustomAmount === undefined ||
        amount >= Number(product.minCustomAmount)) &&
      (product.maxCustomAmount === null ||
        product.maxCustomAmount === undefined ||
        amount <= Number(product.maxCustomAmount));

    if (!matchesFixed && !withinCustom) {
      throw new UnprocessableEntityException(
        'AMOUNT_OUT_OF_RANGE: amount is not allowed by the voucher product.',
      );
    }
  }

  // --- Private Helper Methods ---

  private validateReloadAmountLimit(
    amount: number,
    product: VoucherProduct,
  ): void {
    if (!product.allowReloading) {
      throw new BadRequestException('This voucher cannot be reloaded.');
    }
    if (
      product.maxReloadAmount !== null &&
      product.maxReloadAmount !== undefined &&
      Number(amount) > Number(product.maxReloadAmount)
    ) {
      throw new BadRequestException(
        `Maximum reload amount is £${Number(product.maxReloadAmount).toFixed(2)}.`,
      );
    }
  }

  private validatePurchaseAmount(
    amount: number,
    product: VoucherProduct,
  ): void {
    const {
      fixedAmounts,
      allowCustomAmount,
      minCustomAmount,
      maxCustomAmount,
    } = product;

    const isFixedAmountValid = fixedAmounts?.includes(amount);

    if (isFixedAmountValid) {
      return;
    }

    const isCustomAmountValid =
      allowCustomAmount &&
      (minCustomAmount === null || amount >= minCustomAmount) &&
      (maxCustomAmount === null || amount <= maxCustomAmount);

    if (isCustomAmountValid) {
      return;
    }

    // If we reach here, the amount is invalid. Construct a helpful error message.
    const buildErrorMessage = () => {
      const validOptions: string[] = [];
      if (fixedAmounts?.length > 0) {
        validOptions.push(`one of: ${fixedAmounts.join(', ')}`);
      }
      if (allowCustomAmount) {
        if (minCustomAmount !== null && maxCustomAmount !== null) {
          validOptions.push(
            `a custom amount between ${minCustomAmount} and ${maxCustomAmount}`,
          );
        } else if (minCustomAmount !== null) {
          validOptions.push(
            `a custom amount greater than or equal to ${minCustomAmount}`,
          );
        } else if (maxCustomAmount !== null) {
          validOptions.push(
            `a custom amount less than or equal to ${maxCustomAmount}`,
          );
        }
      }

      if (validOptions.length === 0) {
        return 'This voucher product is not configured for purchasing.';
      }

      return `Invalid amount. Must be ${validOptions.join(' or ')}.`;
    };

    throw new BadRequestException(buildErrorMessage());
  }

  private async generateUniqueVoucherCode(): Promise<string> {
    let code: string;
    let isUnique = false;
    while (!isUnique) {
      code = crypto.randomBytes(4).toString('hex').toUpperCase();
      const existing = await this.voucherRepository.findOne({
        where: { code },
      });
      if (!existing) {
        isUnique = true;
      }
    }
    return code;
  }

  private async validateVoucherForRedemption(
    voucher: Voucher,
    manager?: EntityManager,
  ): Promise<void> {
    if (voucher.status === VoucherStatus.REDEEMED) {
      throw new ConflictException(
        'This voucher has already been fully redeemed.',
      );
    }
    if (voucher.status === VoucherStatus.DISABLED) {
      throw new BadRequestException('This voucher is currently disabled.');
    }
    const issuer = voucher.voucherProduct?.user ?? voucher.owner;
    if (
      (issuer && (issuer.isActive === false || issuer.centralDeletedAt)) ||
      (voucher.business &&
        (voucher.business.status !== BusinessStatus.PUBLISHED ||
          voucher.business.centralDeletedAt))
    ) {
      throw new BadRequestException(
        'This voucher is no longer redeemable because its issuer is inactive.',
      );
    }
    if (voucher.expiresAt && new Date() > voucher.expiresAt) {
      voucher.status = VoucherStatus.EXPIRED;
      const voucherRepo = manager
        ? manager.getRepository(Voucher)
        : this.voucherRepository;
      await voucherRepo.save(voucher);
      throw new BadRequestException('This voucher has expired.');
    }
  }

  private async createTransaction(
    options: {
      voucher: Voucher;
      amount: number;
      type: TransactionType;
      balanceBefore: number;
      balanceAfter: number;
      processedById?: string;
      spentById?: string;
      businessId?: string | null;
      notes?: string;
      order?: Order;
    },
    manager?: EntityManager,
  ): Promise<VoucherTransaction> {
    const finalManager = manager || this.dataSource.manager;
    const transactionRepo = finalManager.getRepository(VoucherTransaction);
    const userRepo = finalManager.getRepository(User);

    let processedBy: User | undefined;
    if (options.processedById) {
      processedBy = await userRepo.findOne({
        where: { id: options.processedById },
      });
    }

    const transaction = transactionRepo.create({
      voucher: options.voucher,
      voucherId: options.voucher?.id,
      amount: options.amount,
      type: options.type,
      balanceBefore: options.balanceBefore,
      balanceAfter: options.balanceAfter,
      notes: options.notes,
      order: options.order,
      orderId: options.order?.id,
      processedBy,
      processedById: options.processedById ?? null,
      spentById: options.spentById ?? options.processedById ?? null,
      businessId: options.businessId ?? null,
    });

    return transactionRepo.save(transaction);
  }

  async findAllPublicVoucherProducts(
    searchDto: VoucherProductSearchDto,
  ): Promise<PageDto<VoucherProduct>> {
    const {
      page,
      limit,
      search,
      minAmount,
      maxAmount,
      businessId,
      businessName,
    } = searchDto;

    const queryBuilder =
      this.voucherProductRepository.createQueryBuilder('voucherProduct');

    queryBuilder
      .leftJoinAndSelect('voucherProduct.user', 'user')
      .leftJoin('user.businesses', 'business')
      .where('voucherProduct.isEnabled = :isEnabled', { isEnabled: true })
      .andWhere('voucherProduct.approvalStatus = :approvalStatus', {
        approvalStatus: ApprovalStatus.APPROVED,
      })
      .andWhere('voucherProduct.adminDisabled = false')
      .andWhere('user.isActive = :ownerActive', { ownerActive: true })
      .andWhere(
        `EXISTS (
          SELECT 1 FROM "businesses" voucher_owner
          WHERE voucher_owner."userId" = "voucherProduct"."userId"
            AND voucher_owner."status" = :voucherOwnerStatus
            AND voucher_owner."deleted_at" IS NULL
        )`,
        { voucherOwnerStatus: BusinessStatus.PUBLISHED },
      );

    this.quotaLockService.applyLockExclusion(
      queryBuilder,
      'voucherProduct',
      'voucher_product',
    );

    if (search) {
      queryBuilder.andWhere(
        '(voucherProduct.name ILIKE :search OR voucherProduct.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    if (minAmount !== undefined) {
      queryBuilder.andWhere('voucherProduct.minCustomAmount >= :minAmount', {
        minAmount,
      });
    }

    if (maxAmount !== undefined) {
      queryBuilder.andWhere('voucherProduct.maxCustomAmount <= :maxAmount', {
        maxAmount,
      });
    }

    if (businessId) {
      queryBuilder.andWhere('business.id = :businessId', { businessId });
    }

    if (businessName) {
      queryBuilder.andWhere('business.businessName ILIKE :businessName', {
        businessName: `%${businessName}%`,
      });
    }

    applySellerLocationFilter(
      queryBuilder,
      'voucherProduct',
      'userId',
      searchDto,
    );
    applySellerNearOrder(
      queryBuilder,
      'voucherProduct',
      'userId',
      searchDto,
    );

    queryBuilder
      .addOrderBy('voucherProduct.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, totalItems] = await queryBuilder.getManyAndCount();

    const pageMetaDto = new PageMetaDto({
      totalItems,
      itemCount: items.length,
      pageOptionsDto: searchDto,
    });

    return new PageDto(items, pageMetaDto);
  }

  async findProductById(id: string): Promise<VoucherProduct> {
    const product = await this.voucherProductRepository.findOne({
      where: {
        id,
        isEnabled: true,
        approvalStatus: ApprovalStatus.APPROVED,
        adminDisabled: false,
      },
      relations: ['user', 'user.businesses'],
    });

    if (!product) {
      throw new NotFoundException('Voucher product not found.');
    }

    const ownerIsLive =
      product.user?.isActive !== false && !product.user?.centralDeletedAt;
    const hasLiveBusiness =
      product.user?.businesses?.some(
        (business) =>
          business.status === BusinessStatus.PUBLISHED &&
          !business.centralDeletedAt,
      ) ?? false;
    if (!ownerIsLive || !hasLiveBusiness) {
      throw new NotFoundException('Voucher product not found.');
    }

    return product;
  }
}

function roundMoney(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}
