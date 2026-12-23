import { randomBytes, randomUUID } from 'crypto';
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
import {
  Repository,
  DataSource,
  EntityManager,
  In,
  LessThanOrEqual,
  Between,
  MoreThanOrEqual,
} from 'typeorm';
import { GiftCard, GiftCardDeliveryStatus } from './entities/gift-card.entity';
import {
  GiftCardTransaction,
  GiftCardTransactionType,
} from './entities/gift-card-transaction.entity';
import { GiftCardTemplate } from './entities/gift-card-template.entity';
import { GiftCardShare } from './entities/gift-card-share.entity';
import { GiftCardTheme } from './entities/gift-card-theme.entity';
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
import {
  applySellerLocationFilter,
  applySellerNearOrder,
} from '../geography/location-filter.util';
import { CreateGiftCardThemeDto } from './dto/create-gift-card-theme.dto';
import { PurchaseGiftCardDto } from './dto/purchase-gift-card.dto';
import { CheckBalanceResponseDto } from './dto/check-balance-response.dto';
import { RedeemGiftCardDto } from './dto/redeem-gift-card.dto';
import { Business } from '../listings/entities/listing.entity';
import { BusinessStatus } from '../listings/listing.enum';
import { Order } from '../order/entities/order.entity';
import { OrderStatus } from '../order/enums/order-status.enum';
import { GiftCardSettings } from './entities/gift-card-settings.entity';
import { CreateGiftCardTemplateDto } from './dto/create-gift-card-template.dto';
import { UpdateGiftCardTemplateDto } from './dto/update-gift-card-template.dto';
import { UpdateGiftCardSettingsDto } from './dto/update-gift-card-settings.dto';
import { User } from '../users/entities/user.entity';
import { UserRole } from '../../common/role.enum';
import { customAlphabet } from 'nanoid';
import {
  CapabilityService,
  ActionType,
} from '../capability/capability.service';
import { QuotaLockService } from '../capability/quota-lock.service';
import { PaymentProviderService } from '../payments/services/payment-provider.service';
import { PaymentOrchestratorService } from '../payments/services/payment-orchestrator.service';
import { CentralIntegrationService } from '../payments/services/central-integration.service';
import { CashbackEvent } from '../../common/enums/cashback-event.enum';
import { InitiatePurchaseDto } from './dto/initiate-purchase.dto';
import { VerifyPurchaseDto } from './dto/verify-purchase.dto';
import { InitiateReloadDto } from './dto/initiate-reload.dto';
import { VerifyReloadDto } from './dto/verify-reload.dto';
import { GiftCardStatsDto } from './dto/gift-card-stats.dto';
import { SummaryStatisticsDto } from './dto/summary-statistics.dto';
import { GiftCardTransactionHistoryDto } from './dto/gift-card-transaction-history.dto';
import { GiftCardChartDataDto } from './dto/gift-card-chart-data.dto';
import {
  OrderPayment,
  PaymentMethod,
} from '../order/entities/order-payment.entity';
import { GiftCardAsset } from './entities/gift-card-asset.entity';
import { GiftCardAssetService } from './gift-card-asset.service';
import { BulkCreateGiftCardDto } from './dto/bulk-create-gift-card.dto';
import { ImportGiftCardDto } from './dto/import-gift-card.dto';
import { PurchasedGiftCardDto } from './dto/purchased-gift-card.dto';
import { PageDto } from '../../common/dto/page.dto';
import { PageMetaDto } from '../../common/dto/page-meta.dto';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { WalletService } from '../wallet/wallet.service';
import { WalletTransactionType } from '../wallet/entities/wallet-transaction.entity';
import { GiftCardTemplateSearchDto } from './dto/gift-card-template-search.dto';
import { DigitalValueService } from '../digital-value/digital-value.service';
import {
  ApprovalStatus,
  resubmitForApproval,
  stripModerationFields,
} from '../../common/moderation/catalog-approval';
import { DigitalValueType } from '../digital-value/digital-value.enums';
import { InstrumentScopeService } from '../partner-instruments/instrument-scope.service';
import {
  InstrumentType,
  PARTNER_INSTRUMENT_CONSUMED_EVENT,
} from '../partner-instruments/enums';
import { InstrumentScopeDto } from '../partner-instruments/dto/instrument-scope.dto';
import { PartnerRequestContext } from '../partner-instruments/instrument-scope.service';
import { markReplayed } from '../partner-instruments/replay';

const generateNanoId = customAlphabet(
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  16,
);

export type GiftCardCheckoutBalanceResult =
  | (CheckBalanceResponseDto & { requiresOtp: false })
  | CheckoutOtpChallenge;

@Injectable()
export class GiftCardService {
  private readonly logger = new Logger(GiftCardService.name);

  constructor(
    @InjectRepository(GiftCard)
    private readonly giftCardRepository: Repository<GiftCard>,
    @InjectRepository(GiftCardTemplate)
    private readonly templateRepository: Repository<GiftCardTemplate>,
    @InjectRepository(GiftCardShare)
    private readonly giftCardShareRepository: Repository<GiftCardShare>,
    @InjectRepository(GiftCardTransaction)
    private readonly transactionRepository: Repository<GiftCardTransaction>,
    @InjectRepository(GiftCardSettings)
    private readonly settingsRepository: Repository<GiftCardSettings>,
    @InjectRepository(Business)
    private readonly businessRepository: Repository<Business>,
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(OrderPayment)
    private readonly orderPaymentRepository: Repository<OrderPayment>,
    @InjectRepository(GiftCardAsset)
    private readonly giftCardAssetRepository: Repository<GiftCardAsset>,
    @InjectRepository(GiftCardTheme)
    private readonly themeRepository: Repository<GiftCardTheme>,
    private readonly giftCardAssetService: GiftCardAssetService,
    private readonly paymentProviderService: PaymentProviderService,
    private readonly paymentOrchestrator: PaymentOrchestratorService,
    private readonly centralIntegrationService: CentralIntegrationService,
    @Inject(forwardRef(() => WalletService))
    private readonly walletService: WalletService,
    private readonly emailService: EmailService,
    private readonly emailQueueService: EmailQueueService,
    private readonly instrumentCodeAccessService: InstrumentCodeAccessService,
    private readonly dataSource: DataSource,
    private readonly digitalValueService: DigitalValueService,
    @Inject(forwardRef(() => CapabilityService))
    private readonly capabilityService: CapabilityService,
    private readonly quotaLockService: QuotaLockService,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
    @Optional()
    private readonly instrumentScopeService?: InstrumentScopeService,
  ) {}

  // --- Partner (ecosystem M2M) Integration Methods ---

  /**
   * Issue a gift-card reward on behalf of an ecosystem partner (e.g. MCOM
   * Rewards). Called over the zero-hop service mesh — the caller is
   * authenticated by an RS256 service token, never a shared secret.
   */
  async createPartnerGiftCard(payload: {
    amount: number;
    recipientEmail: string;
    recipientName?: string;
    message?: string;
    businessName: string;
    code?: string;
    issuanceId?: string;
    templateId?: string;
    businessId?: string;
    scope?: InstrumentScopeDto;
    metadata?: Record<string, any>;
    context?: PartnerRequestContext;
  }): Promise<GiftCard> {
    const amount = roundMoney(Number(payload.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Gift card amount must be positive.');
    }
    const { recipientEmail, recipientName, message, businessName, issuanceId } =
      payload;
    const sourceApp = 'mcom-rewards';

    // ── Idempotency: replaying an issuance returns the original instrument ──
    if (issuanceId) {
      const existing = await this.giftCardRepository.findOne({
        where: { sourceApp, issuanceId },
      });
      if (existing) return markReplayed(existing);
    }

    const providedCode = (payload.code || '').trim();
    if (providedCode) {
      const existingCode = await this.giftCardRepository.findOne({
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

    // ── Template + business binding ─────────────────────────────────────────
    let template: GiftCardTemplate | null = null;
    if (payload.templateId) {
      template = await this.templateRepository.findOne({
        where: { id: payload.templateId },
        relations: ['owner'],
        withDeleted: false,
      });
      if (!template) {
        throw new NotFoundException('Gift-card template not found.');
      }
      if (!template.isActive) {
        throw new UnprocessableEntityException('TEMPLATE_INACTIVE');
      }
      if (
        template.approvalStatus !== ApprovalStatus.APPROVED ||
        template.adminDisabled
      ) {
        throw new UnprocessableEntityException('TEMPLATE_NOT_AVAILABLE');
      }
    }

    let business: Business | null = null;
    if (payload.businessId) {
      business = await this.businessRepository.findOne({
        where: { id: payload.businessId },
        relations: ['user'],
      });
      if (!business) throw new NotFoundException('Business not found.');
    } else if (template?.ownerId) {
      business = await this.businessRepository.findOne({
        where: { user: { id: template.ownerId } },
        relations: ['user'],
      });
    }

    if (
      template &&
      business &&
      template.ownerId &&
      template.ownerId !== business.user?.id
    ) {
      throw new ForbiddenException(
        'TEMPLATE_NOT_OWNED: the template is not owned by the bound business.',
      );
    }

    // ── Template amount rules ───────────────────────────────────────────────
    if (template) {
      const fixed = (template.fixedAmounts || []).map((value) => Number(value));
      const matchesFixed = fixed.includes(amount);
      const withinCustom =
        template.allowCustomAmount &&
        (template.minCustomAmount === null ||
          template.minCustomAmount === undefined ||
          amount >= Number(template.minCustomAmount)) &&
        (template.maxCustomAmount === null ||
          template.maxCustomAmount === undefined ||
          amount <= Number(template.maxCustomAmount));
      if (!matchesFixed && !withinCustom) {
        throw new UnprocessableEntityException(
          'AMOUNT_OUT_OF_RANGE: amount is not allowed by the gift-card template.',
        );
      }
    }

    // Find or create the recipient; link by central id first when available.
    const userRepo = this.businessRepository.manager.getRepository(User);
    let user: User | null = null;
    if (recipientEmail) {
      user = await userRepo.findOne({ where: { email: recipientEmail } });
    }
    let ownerId = user ? user.id : null;

    if (!ownerId) {
      const nameStr = recipientName || 'Loyalty Recipient';
      const nameParts = nameStr.split(' ');
      const firstName = nameParts[0];
      const lastName = nameParts.slice(1).join(' ') || '';

      const newUser = userRepo.create({
        email: recipientEmail,
        firstName,
        lastName,
        password: randomBytes(16).toString('hex'),
        phoneNumber: `0000000000${Math.floor(Math.random() * 1000)}`,
        isActive: true,
        isEmailVerified: true,
        role: UserRole.CUSTOMER,
      });
      const savedUser = await userRepo.save(newUser);
      ownerId = savedUser.id;
    }

    const expiresAt = template?.expiryPeriodDays
      ? new Date(Date.now() + Number(template.expiryPeriodDays) * 86_400_000)
      : new Date(new Date().setFullYear(new Date().getFullYear() + 1));

    const dv = await this.digitalValueService.create(
      {
        type: DigitalValueType.GIFT_CARD,
        initialValue: amount,
        ownerId,
        metadata: {
          recipientEmail,
          recipientName,
          personalMessage: message,
          businessName,
          issuanceId: issuanceId ?? null,
          templateId: template?.id ?? null,
          businessId: business?.id ?? null,
        },
        expiryDate: expiresAt.toISOString(),
      },
      ownerId,
    );

    const giftCard = this.giftCardRepository.create({
      code: providedCode || dv.code,
      initialBalance: amount,
      currentBalance: amount,
      currency: 'GBP',
      ownerId,
      isActive: true,
      recipientEmail,
      recipientName,
      personalMessage: message || `Reward from ${businessName}`,
      deliveryStatus: GiftCardDeliveryStatus.DELIVERED,
      deliveryDate: new Date(),
      expiryDate: expiresAt,
      purchaseBusinessId: business?.id ?? null,
      templateId: template?.id ?? null,
      issuanceId: issuanceId ?? null,
      sourceApp: issuanceId ? sourceApp : null,
      metadata: {
        ...(payload.metadata ?? {}),
        businessName,
        templateId: template?.id ?? null,
        allowReloading: template?.allowReloading ?? false,
        bonusThreshold: template?.bonusThreshold ?? null,
        bonusAmount: template?.bonusAmount ?? null,
        backgroundColor: template?.backgroundColor ?? null,
        textColor: template?.textColor ?? null,
        backgroundImageUrl: template?.backgroundImageUrl ?? null,
      },
    });

    let savedGiftCard: GiftCard;
    try {
      savedGiftCard = await this.giftCardRepository.save(giftCard);
    } catch (err: any) {
      if (err?.code === '23505') {
        const existing = issuanceId
          ? await this.giftCardRepository.findOne({
              where: { sourceApp, issuanceId },
            })
          : await this.giftCardRepository.findOne({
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

    await this.transactionRepository.save(
      this.transactionRepository.create({
        giftCardId: savedGiftCard.id,
        type: GiftCardTransactionType.PURCHASE,
        amount: savedGiftCard.initialBalance,
        notes: `Loyalty Reward from ${businessName}`,
      }),
    );

    if (
      this.instrumentScopeService &&
      payload.context?.scopeEnabled !== false &&
      (payload.scope || business || template?.scopeConfig)
    ) {
      await this.instrumentScopeService.saveScope({
        instrumentType: InstrumentType.GIFT_CARD,
        instrumentId: savedGiftCard.id,
        businessId: business?.id ?? null,
        scope: payload.scope,
        context: payload.context,
        templateScope: (template?.scopeConfig as any) ?? null,
        tenantBusinessId: business?.id ?? null,
      });
    }

    return savedGiftCard;
  }

  // --- Consumer-Facing Methods ---

  private async getCentralUserId(userId: string): Promise<string> {
    const user = await this.dataSource.manager.findOne(User, {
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
        : this.dataSource.manager.getRepository(User);
    return repo
      .createQueryBuilder('user')
      .where('LOWER(user.email) = :email', { email: normalized })
      .getOne();
  }

  private async getUserEmail(
    userId: string | null | undefined,
    manager?: EntityManager,
  ): Promise<string> {
    if (!userId) return '';
    try {
      const repo =
        manager && typeof manager.getRepository === 'function'
          ? manager.getRepository(User)
          : this.giftCardRepository.manager.getRepository(User);
      const user = await repo.findOne({ where: { id: userId } as any });
      return this.normalizeEmail(user?.email);
    } catch {
      return '';
    }
  }

  /**
   * Resolve the recipient for a purchase and enforce the template's gifting
   * switch before any money moves. A gift card bought for the buyer themselves
   * uses the buyer's email; sending it to another address requires
   * `template.allowGifting`.
   */
  private async resolvePurchaseRecipient(
    template: GiftCardTemplate,
    buyerId: string,
    details: { recipientEmail?: string; recipientName?: string },
    manager: EntityManager,
  ): Promise<{
    buyer: User;
    buyerEmail: string;
    buyerName: string;
    recipientEmail: string;
    recipientName: string;
    isGift: boolean;
  }> {
    const buyer = await manager.findOne(User, { where: { id: buyerId } });
    if (!buyer) {
      throw new NotFoundException('User not found.');
    }
    const buyerEmail = this.normalizeEmail(buyer.email);
    const hasExplicitRecipient = Boolean(details.recipientEmail?.trim());
    const recipientEmail = hasExplicitRecipient
      ? this.normalizeEmail(details.recipientEmail)
      : buyerEmail;
    if (!recipientEmail) {
      throw new BadRequestException('Recipient email is required.');
    }
    const isGift = recipientEmail !== buyerEmail;
    if (isGift && !template.allowGifting) {
      throw new BadRequestException(
        'This gift card template does not allow gifting to someone else.',
      );
    }
    const buyerName =
      `${buyer.firstName ?? ''} ${buyer.lastName ?? ''}`.trim() ||
      buyer.name ||
      'Recipient';
    const recipientName =
      details.recipientName?.trim() || (isGift ? 'Recipient' : buyerName);
    return { buyer, buyerEmail, buyerName, recipientEmail, recipientName, isGift };
  }

  /** Public helper for callers that commit purchases outside this service. */
  async enqueueGiftCardEmail(
    giftCard: Pick<
      GiftCard,
      'id' | 'recipientEmail' | 'deliveryDate' | 'deliveryStatus'
    >,
    options?: { force?: boolean },
  ): Promise<void> {
    await this.enqueueGiftCardDeliveryEmail(giftCard, options);
  }

  private async enqueueGiftCardDeliveryEmail(
    giftCard: Pick<
      GiftCard,
      'id' | 'recipientEmail' | 'deliveryDate' | 'deliveryStatus'
    >,
    options?: { force?: boolean },
  ): Promise<void> {
    if (!giftCard?.recipientEmail) return;
    const isScheduled =
      giftCard.deliveryStatus === GiftCardDeliveryStatus.PENDING &&
      giftCard.deliveryDate &&
      new Date(giftCard.deliveryDate).getTime() > Date.now();
    const scheduledAt = isScheduled
      ? new Date(giftCard.deliveryDate)
      : new Date();
    await this.emailQueueService.enqueueGiftCardDelivery({
      giftCardId: giftCard.id,
      recipientEmail: giftCard.recipientEmail,
      scheduledAt,
      force: options?.force,
    });
  }

  /** Auto-accepted access record for a gifted card recipient. */
  private async ensureRecipientShare(
    manager: EntityManager,
    giftCardId: string,
    recipientEmail: string,
    invitedById: string | null,
  ): Promise<void> {
    const normalized = this.normalizeEmail(recipientEmail);
    if (!normalized) return;
    const repo =
      manager && typeof manager.getRepository === 'function'
        ? manager.getRepository(GiftCardShare)
        : this.giftCardShareRepository;
    if (!repo) return;
    const recipientUser = await this.findUserByEmail(normalized, manager);
    const existing = await repo.findOne({
      where: { giftCardId, email: normalized },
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
        giftCardId,
        giftCard: { id: giftCardId } as GiftCard,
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

  private async loadSharesForCard(
    giftCardId: string,
    manager?: EntityManager,
  ): Promise<GiftCardShare[]> {
    try {
      const repo =
        manager && typeof manager.getRepository === 'function'
          ? manager.getRepository(GiftCardShare)
          : this.giftCardShareRepository;
      if (!repo) return [];
      return await repo.find({ where: { giftCardId } });
    } catch {
      return [];
    }
  }

  /**
   * Membership outcome for a card:
   * - `allowed`: buyer, owner, recipient or an accepted share.
   * - `pending`: matching share still awaiting acceptance.
   * - `none`: no access.
   */
  private evaluateShareAccess(
    giftCard: Pick<
      GiftCard,
      'ownerId' | 'purchaserId' | 'recipientEmail'
    >,
    userId: string | null | undefined,
    userEmail: string,
    shares: GiftCardShare[],
  ): 'allowed' | 'pending' | 'none' {
    if (
      userId &&
      (userId === giftCard.purchaserId || userId === giftCard.ownerId)
    ) {
      return 'allowed';
    }
    const normalizedEmail = this.normalizeEmail(userEmail);
    const matchingShares = shares.filter(
      (share) =>
        (userId && share.userId === userId) ||
        (normalizedEmail &&
          this.normalizeEmail(share.email) === normalizedEmail),
    );
    if (
      matchingShares.some((share) => share.status === InstrumentShareStatus.ACCEPTED)
    ) {
      return 'allowed';
    }
    const recipientEmail = this.normalizeEmail(giftCard.recipientEmail);
    if (
      recipientEmail &&
      normalizedEmail &&
      recipientEmail === normalizedEmail &&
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

  private async hasCheckoutOtpVerification(
    giftCardId: string,
    userId?: string | null,
  ): Promise<boolean> {
    if (!userId) return false;
    try {
      return Boolean(
        await this.instrumentCodeAccessService?.hasValidCheckoutVerification?.(
          'gift_card',
          giftCardId,
          userId,
        ),
      );
    } catch {
      return false;
    }
  }

  private async assertShareMembership(
    giftCard: Pick<GiftCard, 'id' | 'ownerId' | 'purchaserId' | 'recipientEmail'>,
    context: { userId?: string | null },
    manager?: EntityManager,
  ): Promise<void> {
    const shares = await this.loadSharesForCard(giftCard.id, manager);
    const userEmail = await this.getUserEmail(context.userId, manager);
    const access = this.evaluateShareAccess(
      giftCard,
      context.userId,
      userEmail,
      shares,
    );
    if (access === 'allowed') return;
    if (await this.hasCheckoutOtpVerification(giftCard.id, context.userId)) {
      return;
    }
    if (access === 'pending') {
      throw new ForbiddenException(
        'Please accept the share invitation before using this gift card.',
      );
    }
    throw new ForbiddenException(
      'This gift card cannot be redeemed for this order.',
    );
  }

  async initiateGiftCardPurchase(
    initiateDto: InitiatePurchaseDto,
    userId: string,
  ): Promise<{
    clientSecret?: string;
    orderId?: string;
    approvalUrl?: string | null;
    transactionId?: string;
    holdId?: string;
    expiresAt?: string;
    provider: PaymentMethod;
  }> {
    const template = await this.templateRepository.findOne({
      where: {
        id: initiateDto.templateId,
        isActive: true,
        approvalStatus: ApprovalStatus.APPROVED,
        adminDisabled: false,
      },
      relations: ['owner'],
    });
    if (!template) {
      throw new NotFoundException(
        'Gift card template not found or is inactive.',
      );
    }

    if (!template.owner || !template.owner.isActive) {
      throw new BadRequestException(
        'The owner of this gift card template is not currently active and cannot accept purchases.',
      );
    }

    this.validatePurchaseAmount(initiateDto.amount, template);
    const purchaseRecipient = await this.resolvePurchaseRecipient(
      template,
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
      recipientName: purchaseRecipient.recipientName,
    };

    const currency = 'GBP';

    const reference = `gift-card-purchase-${template.id}-${userId}`;
    const idempotencyKey = `gift-card-${template.id}-${userId}-${randomUUID()}`;
    const seller = {
      userId: template.ownerId,
      centralUserId: template.owner?.centralUserId,
      externalId: `user:${template.ownerId}`,
    };
    const splits = this.paymentProviderService.buildSellerSplits(
      initiateDto.amount,
      seller,
    );
    const metadata = {
      reference,
      userId,
      idempotencyKey,
      description: 'MCOM Mall gift card purchase',
      intent: 'PURCHASE',
      splits,
      returnUrl: initiateDto.returnUrl,
      cancelUrl: initiateDto.cancelUrl,
      localContext: {
        purpose: 'GIFT_CARD',
        userId,
        purchaseDetails,
      },
    };

    const centralUserId = await this.getCentralUserId(userId);
    const initiated = await this.paymentOrchestrator.initiate({
      rail: initiateDto.paymentProvider,
      amount: initiateDto.amount,
      currency,
      payer: { mallUserId: userId, centralUserId },
      metadata,
      reference,
      idempotencyKey,
      walletIdempotencyKey: this.paymentProviderService.buildWalletKey(
        'gift-card-hold',
        template.id,
        userId,
        idempotencyKey,
      ),
      walletHoldMetadata: {
        purpose: 'GIFT_CARD',
        templateId: template.id,
        userId,
        intent: 'PURCHASE',
      },
      description: 'MCOM Mall gift card purchase',
      intent: 'PURCHASE',
      splits,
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
    verifyDto: VerifyPurchaseDto,
    userId: string,
  ): Promise<GiftCard> {
    const { purchaseDetails, paymentProvider, transactionId } = verifyDto;
    const { templateId, amount, assetId } = purchaseDetails;

    // Idempotency: a retry with an already-processed transaction must not
    // charge (PayPal capture) or refund again. Return the existing card.
    const existingOrder = await this.dataSource.getRepository(Order).findOne({
      where: { payment: { transactionId } },
    });
    if (existingOrder) {
      const existingCard = await this.giftCardRepository.findOne({
        where: { purchaseOrderId: existingOrder.id },
      });
      if (existingCard) {
        await this.enqueueGiftCardDeliveryEmail(existingCard).catch(() => undefined);
        return existingCard;
      }
    }

    const template = await this.templateRepository.findOne({
      where: {
        id: templateId,
        isActive: true,
        approvalStatus: ApprovalStatus.APPROVED,
        adminDisabled: false,
      },
      relations: ['owner'],
    });
    if (!template) {
      throw new NotFoundException(
        'Gift card template not found or is inactive.',
      );
    }

    if (!template.owner || !template.owner.isActive) {
      throw new BadRequestException(
        'The owner of this gift card template is no longer active. Payment cannot be verified.',
      );
    }

    if (assetId) {
      const asset = await this.giftCardAssetRepository.findOne({
        where: { id: assetId, ownerId: template.ownerId },
      });
      if (!asset) {
        throw new BadRequestException(
          'The selected gift card asset is not valid for this template.',
        );
      }
    }

    const business = await this.businessRepository.findOne({
      where: { user: { id: template.ownerId } },
      relations: ['user'],
    });
    if (!business) {
      throw new NotFoundException('Business for this gift card not found.');
    }

    // Fail fast before charging if this template cannot be gifted and the
    // recipient is someone other than the buyer.
    await this.resolvePurchaseRecipient(
      template,
      userId,
      {
        recipientEmail: purchaseDetails.recipientEmail,
        recipientName: purchaseDetails.recipientName,
      },
      this.dataSource.manager,
    );

    const seller = {
      userId: template.ownerId,
      centralUserId: template.owner?.centralUserId,
      externalId: `user:${template.ownerId}`,
    };
    const expectedSplits = this.paymentProviderService.buildSellerSplits(
      amount,
      seller,
    );
    const currency = 'GBP';
    const centralUserId = await this.getCentralUserId(userId);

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
      contextReference: `gift-card-purchase-${template.id}-${userId}`,
      intent: 'PURCHASE',
      splits: expectedSplits,
      localContext: {
        purpose: 'GIFT_CARD',
        userId,
        purchaseDetails: { ...purchaseDetails, paymentProvider },
      },
      idempotencyKey: this.paymentProviderService.buildWalletKey(
        'gift-card-capture',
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
        ? (expectedSplits ?? [])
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
      const savedGiftCard = await this.dataSource.transaction(
        async (manager) => {
          const orderRepo = manager.getRepository(Order);
          const paymentRepo = manager.getRepository(OrderPayment);
          const giftCardRepo = manager.getRepository(GiftCard);
          const transactionRepo = manager.getRepository(GiftCardTransaction);

          // Serialise browser confirmation and the MCOM Pay webhook for the
          // same user so one payment can only ever issue one gift card.
          await manager.findOne(User, {
            where: { id: userId },
            lock: { mode: 'pessimistic_write' },
          });

          const reused = await paymentRepo.findOne({
            where: [
              { transactionId: paymentReference },
              ...(paidChargeId ? [{ mcomChargeId: paidChargeId }] : []),
            ],
          });
          if (reused) {
            const existingOrder = await orderRepo.findOne({
              where: { payment: { id: reused.id } },
            });
            const existingCard = existingOrder
              ? await giftCardRepo.findOne({
                  where: { purchaseOrderId: existingOrder.id },
                })
              : null;
            if (existingCard) return existingCard;
            throw new BadRequestException(
              'This payment has already been used for another purchase.',
            );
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
              purpose: 'GIFT_CARD',
              entityType: 'order',
              entityId: savedOrder.id,
              userId,
              amountMinor: String(Math.round(Number(amount) * 100)),
              currency: 'GBP',
            },
            manager,
          );

          const purchaseRecipient = await this.resolvePurchaseRecipient(
            template,
            userId,
            {
              recipientEmail: purchaseDetails.recipientEmail,
              recipientName: purchaseDetails.recipientName,
            },
            manager,
          );
          const user = purchaseRecipient.buyer;

          const purchaseDto: PurchaseGiftCardDto = {
            ...purchaseDetails,
            deliveryDate: purchaseDetails.deliveryDate
              ? new Date(purchaseDetails.deliveryDate)
              : undefined,
            recipientEmail: purchaseRecipient.recipientEmail,
            recipientName: purchaseRecipient.recipientName,
            senderName:
              purchaseDetails.senderName?.trim() ||
              (purchaseRecipient.isGift
                ? purchaseRecipient.buyerName
                : purchaseDetails.senderName),
            senderEmail:
              purchaseDetails.senderEmail?.trim() ||
              (purchaseRecipient.isGift
                ? purchaseRecipient.buyerEmail
                : purchaseDetails.senderEmail),
            businessId: business.id,
          };

          const deliveryDate = purchaseDto.deliveryDate || new Date();
          const isScheduled = deliveryDate > new Date();

          let finalAmount = purchaseDto.amount;
          if (
            template.bonusThreshold &&
            template.bonusAmount &&
            purchaseDto.amount >= template.bonusThreshold
          ) {
            finalAmount =
              Number(purchaseDto.amount) + Number(template.bonusAmount);
          }

          const expiryDate = template.expiryPeriodDays
            ? new Date(
                new Date().setDate(
                  new Date().getDate() + template.expiryPeriodDays,
                ),
              )
            : null;

          const dv = await this.digitalValueService.create(
            {
              type: DigitalValueType.GIFT_CARD,
              initialValue: finalAmount,
              ownerId: business.user.id,
              metadata: {
                ...purchaseDto,
                purchaserId: userId,
                templateId: template.id,
              },
              expiryDate: expiryDate ? expiryDate.toISOString() : null,
            },
            business.user.id,
            manager,
          );

          const giftCard = giftCardRepo.create({
            ...purchaseDto,
            code: dv.code,
            initialBalance: finalAmount,
            currentBalance: finalAmount,
            currency: 'GBP',
            ownerId: business.user.id,
            purchaserId: userId,
            purchaseBusinessId: business.id,
            templateId: template.id,
            purchaseOrderId: savedOrder.id,
            assetId,
            htmlBody: purchaseDetails.htmlBody,
            deliveryDate,
            deliveryStatus: isScheduled
              ? GiftCardDeliveryStatus.PENDING
              : GiftCardDeliveryStatus.DELIVERED,
            isActive: !isScheduled,
            expiryDate,
          });

          const saved = await giftCardRepo.save(giftCard);

          if (purchaseRecipient.isGift) {
            await this.ensureRecipientShare(
              manager,
              saved.id,
              purchaseRecipient.recipientEmail,
              userId,
            );
          }

          await transactionRepo.save(
            transactionRepo.create({
              giftCardId: saved.id,
              orderId: savedOrder.id,
              type: GiftCardTransactionType.PURCHASE,
              amount: saved.initialBalance,
            }),
          );

          if (localEarningAmount > 0) {
            await this.walletService.creditEarning(
              {
                userId: business.user.id,
                amount: localEarningAmount,
                type: WalletTransactionType.EARNING_GIFT_CARD,
                description: `Gift card purchase - ${saved.code}`,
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
                CashbackEvent.GIFT_CARD_PURCHASE,
                transactionId,
              );
            } catch (error) {
              this.logger.error(
                `Failed to process cashback for gift card ${transactionId}: ${error.message}`,
              );
            }
          }

          return {
            ...saved,
            transactionId: savedOrder.id,
          };
        },
      );

      // Post-commit email dispatch: enqueue only — the response is returned
      // immediately and the worker sends the email in the background.
      await this.enqueueGiftCardDeliveryEmail(savedGiftCard).catch((err) => {
        this.logger.error(
          `Failed to enqueue gift card email for ${savedGiftCard.id}: ${err.message}`,
        );
      });

      return savedGiftCard;
    } catch (dbErr) {
      // If a concurrent completion (webhook vs browser) already linked this
      // payment to a gift card, return that card — never refund a fulfilled
      // payment just because this duplicate insert lost a unique race.
      try {
        const existingPayment = await this.dataSource
          .getRepository(OrderPayment)
          .findOne({
            where: [
              { transactionId: paymentReference },
              ...(paidChargeId ? [{ mcomChargeId: paidChargeId }] : []),
            ],
          });
        if (existingPayment) {
          const existingOrder = await this.dataSource
            .getRepository(Order)
            .findOne({ where: { payment: { id: existingPayment.id } } });
          const existingCard = existingOrder
            ? await this.dataSource
                .getRepository(GiftCard)
                .findOne({ where: { purchaseOrderId: existingOrder.id } })
            : null;
          if (existingCard) {
            await this.enqueueGiftCardDeliveryEmail(existingCard).catch(
              () => undefined,
            );
            return existingCard;
          }
        }
      } catch {
        // Fall through to the compensating refund.
      }

      this.logger.error(
        `Database transaction failed for gift card purchase after payment was verified/captured. Initiating compensating refund.`,
        dbErr,
      );
      try {
        await this.paymentOrchestrator.refundCharge(
          paidChargeId || verification.transactionId || transactionId,
          amount,
          'MCOM Mall gift card purchase failed',
        );
      } catch (refundErr) {
        this.logger.error(
          `Compensating refund also failed for gift card transaction ${transactionId}: ${refundErr.message}`,
        );
      }
      throw new InternalServerErrorException(
        'An error occurred while creating your gift card. If your account was charged, a refund has been initiated.',
      );
    }
  }

  async initiateGiftCardReload(
    code: string,
    initiateDto: InitiateReloadDto,
    userId: string,
  ): Promise<{
    clientSecret?: string;
    orderId?: string;
    approvalUrl?: string | null;
    transactionId?: string;
    holdId?: string;
    expiresAt?: string;
    provider: PaymentMethod;
  }> {
    const giftCard = await this.findActiveCardByCode(code);
    const template = await this.templateRepository.findOne({
      where: { id: giftCard.templateId },
      relations: ['owner'],
    });

    if (!template.owner || !template.owner.isActive) {
      throw new BadRequestException(
        'The owner of this gift card is not currently active and cannot accept reloads.',
      );
    }

    if (
      template.approvalStatus !== ApprovalStatus.APPROVED ||
      template.adminDisabled
    ) {
      throw new BadRequestException(
        'This gift card template is no longer available for reloads.',
      );
    }

    if (!template.allowReloading) {
      throw new BadRequestException('This gift card cannot be reloaded.');
    }

    const currency = 'GBP';
    this.validatePurchaseAmount(initiateDto.amount, template);
    this.assertReloadAmountAllowed(initiateDto.amount, template);

    const reference = `gift-card-reload-${giftCard.id}-${userId}`;
    const seller = {
      userId: template.ownerId,
      centralUserId: template.owner?.centralUserId,
      externalId: `user:${template.ownerId}`,
    };
    const metadata = {
      reference,
      userId,
      idempotencyKey: `gift-card-reload-${giftCard.id}-${userId}-${randomUUID()}`,
      description: 'MCOM Mall gift card reload',
      intent: 'PURCHASE',
      splits: this.paymentProviderService.buildSellerSplits(
        initiateDto.amount,
        seller,
      ),
      returnUrl: initiateDto.returnUrl,
      cancelUrl: initiateDto.cancelUrl,
      localContext: {
        purpose: 'GIFT_CARD_RELOAD',
        userId,
        giftCardId: giftCard.id,
        code: giftCard.code,
        amount: initiateDto.amount,
      },
    };

    const centralUserId = await this.getCentralUserId(userId);
    const initiated = await this.paymentOrchestrator.initiate({
      rail: initiateDto.paymentProvider,
      amount: initiateDto.amount,
      currency,
      payer: { mallUserId: userId, centralUserId },
      metadata,
      reference,
      idempotencyKey: metadata.idempotencyKey,
      walletIdempotencyKey: this.paymentProviderService.buildWalletKey(
        'gift-card-reload-hold',
        giftCard.id,
        userId,
        metadata.idempotencyKey,
      ),
      walletHoldMetadata: {
        purpose: 'GIFT_CARD',
        giftCardId: giftCard.id,
        userId,
      },
      description: 'MCOM Mall gift card reload',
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
  ): Promise<GiftCard> {
    const { reloadDetails, paymentProvider, transactionId } = verifyDto;
    const { amount } = reloadDetails;

    const giftCard = await this.findActiveCardByCode(code);
    const template = await this.templateRepository.findOne({
      where: { id: giftCard.templateId },
      relations: ['owner'],
    });

    if (!template.owner || !template.owner.isActive) {
      throw new BadRequestException(
        'The owner of this gift card is no longer active. Reload payment cannot be verified.',
      );
    }

    if (
      template.approvalStatus !== ApprovalStatus.APPROVED ||
      template.adminDisabled
    ) {
      throw new BadRequestException(
        'This gift card template is no longer available for reloads.',
      );
    }

    if (!template.allowReloading) {
      throw new BadRequestException('This gift card cannot be reloaded.');
    }

    const currency = 'GBP';

    this.validatePurchaseAmount(amount, template);
    this.assertReloadAmountAllowed(amount, template);

    const centralUserId = await this.getCentralUserId(userId);
    const reloadSeller = {
      userId: template.ownerId,
      centralUserId: template.owner?.centralUserId,
      externalId: `user:${template.ownerId}`,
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
      contextReference: `gift-card-reload-${giftCard.id}-${userId}`,
      intent: 'PURCHASE',
      splits: expectedSplits,
      localContext: {
        purpose: 'GIFT_CARD_RELOAD',
        userId,
        code: giftCard.code,
        amount,
      },
      idempotencyKey: this.paymentProviderService.buildWalletKey(
        'gift-card-reload-capture',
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

    return this.dataSource.transaction(async (manager) => {
      const orderRepo = manager.getRepository(Order);
      const paymentRepo = manager.getRepository(OrderPayment);
      const giftCardRepo = manager.getRepository(GiftCard);
      const transactionRepo = manager.getRepository(GiftCardTransaction);

      // Lock the balance row before checking idempotency/funding so a reload
      // and a concurrent redemption can never overwrite each other's balance.
      const lockedCard = await manager.findOne(GiftCard, {
        where: { id: giftCard.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lockedCard) {
        throw new NotFoundException('Gift card not found.');
      }
      if (!lockedCard.isActive) {
        throw new BadRequestException('This gift card is not active.');
      }
      if (lockedCard.expiryDate && new Date() > lockedCard.expiryDate) {
        throw new BadRequestException('This gift card has expired.');
      }

      // Idempotency check: return giftCard if this payment was already used.
      const existingPayment = await paymentRepo.findOne({
        where: [
          { transactionId: paymentReference },
          ...(paidChargeId ? [{ mcomChargeId: paidChargeId }] : []),
        ],
      });
      if (existingPayment) {
        return lockedCard;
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
          purpose: 'GIFT_CARD',
          entityType: 'order',
          entityId: savedOrder.id,
          userId,
          amountMinor: String(Math.round(Number(amount) * 100)),
          currency: 'GBP',
        },
        manager,
      );

      try {
        const dv = await this.digitalValueService.getByCode(giftCard.code);
        await this.digitalValueService.fund(dv.id, { amount }, manager);
      } catch (e) {
        if (e instanceof NotFoundException) {
          /* ignore legacy */
        } else {
          throw e;
        }
      }

      const user = await manager.findOne(User, { where: { id: userId } });

      lockedCard.currentBalance = roundMoney(
        Number(lockedCard.currentBalance) + Number(amount),
      );
      const savedGiftCard = await giftCardRepo.save(lockedCard);

      await transactionRepo.save(
        transactionRepo.create({
          giftCardId: savedGiftCard.id,
          orderId: savedOrder.id,
          type: GiftCardTransactionType.RELOAD,
          amount: amount,
        }),
      );

      // Process Cashback
      if (user?.email) {
        try {
          await this.centralIntegrationService.processCashback(
            user.email,
            Number(amount),
            CashbackEvent.GIFT_CARD_PURCHASE, // Treat reload as purchase for now, or add specific event
            transactionId,
          );
        } catch (error) {
          this.logger.error(
            `Failed to process cashback for gift card reload ${transactionId}: ${error.message}`,
          );
        }
      }

      return savedGiftCard;
    });
  }

  async findMyPurchasedCards(userId: string): Promise<PurchasedGiftCardDto[]> {
    const [giftCards, user] = await Promise.all([
      this.giftCardRepository.find({
        where: { purchaserId: userId },
        relations: ['purchaseBusiness', 'template', 'shares'],
        order: { created_at: 'DESC' },
      }),
      this.dataSource.manager.findOne(User, { where: { id: userId } }),
    ]);
    const userEmail = this.normalizeEmail(user?.email);

    return giftCards.map((card) => {
      const masked = maskInstrumentForResponse(card);
      const isGift =
        Boolean(card.recipientEmail) &&
        this.normalizeEmail(card.recipientEmail) !== userEmail;
      return {
        ...masked,
        isReloadable: card.template ? card.template.allowReloading : false,
        isGift,
        sentToName: isGift
          ? card.recipientName || card.recipientEmail || 'Recipient'
          : null,
        sentToEmail: isGift ? card.recipientEmail || null : null,
      } as PurchasedGiftCardDto;
    });
  }

  async findMyPurchaseById(id: string, userId: string): Promise<GiftCard> {
    const [giftCard, user] = await Promise.all([
      this.giftCardRepository.findOne({
        where: [
          { id, purchaserId: userId },
          { id, ownerId: userId },
        ],
        relations: ['purchaseBusiness', 'template', 'shares'],
      }),
      this.dataSource.manager.findOne(User, { where: { id: userId } }),
    ]);
    if (!giftCard) {
      throw new NotFoundException('Gift card not found.');
    }
    const masked = maskInstrumentForResponse(giftCard);
    const userEmail = this.normalizeEmail(user?.email);
    const isGift =
      Boolean(giftCard.recipientEmail) &&
      this.normalizeEmail(giftCard.recipientEmail) !== userEmail;
    return {
      ...masked,
      isGift,
      sentToName: isGift
        ? giftCard.recipientName || giftCard.recipientEmail || 'Recipient'
        : null,
      sentToEmail: isGift ? giftCard.recipientEmail || null : null,
    } as GiftCard;
  }

  /**
   * Load a gift card and verify that the caller may view/reveal its code
   * (purchaser, owner, gift recipient or an accepted share).
   */
  private async findCardForCodeAccess(
    id: string,
    user: Pick<User, 'id' | 'email'>,
  ): Promise<GiftCard> {
    const giftCard = await this.giftCardRepository.findOne({
      where: { id },
      relations: ['template', 'shares', 'purchaseBusiness'],
    });
    if (!giftCard) {
      throw new NotFoundException('Gift card not found.');
    }
    const shares = giftCard.shares ?? [];
    const userEmail =
      this.normalizeEmail(user.email) || (await this.getUserEmail(user.id));
    const access = this.evaluateShareAccess(
      giftCard,
      user.id,
      userEmail,
      shares,
    );
    if (access === 'pending') {
      throw new ForbiddenException(
        'Please accept the share invitation before viewing this gift card code.',
      );
    }
    if (access !== 'allowed') {
      throw new ForbiddenException(
        'You do not have permission to view this gift card.',
      );
    }
    return giftCard;
  }

  async requestGiftCardCodeReveal(id: string, user: User) {
    const giftCard = await this.findCardForCodeAccess(id, user);
    return this.instrumentCodeAccessService.revealForUser(user, {
      instrumentType: 'gift_card',
      instrumentId: giftCard.id,
      code: giftCard.code,
      balance: giftCard.currentBalance,
      instrumentLabel: giftCard.template?.name || 'gift card',
    });
  }

  async verifyGiftCardCodeReveal(id: string, user: User, otp: string) {
    const giftCard = await this.findCardForCodeAccess(id, user);
    return this.instrumentCodeAccessService.verifyOtpForUser(user, {
      instrumentType: 'gift_card',
      instrumentId: giftCard.id,
      code: giftCard.code,
      balance: giftCard.currentBalance,
      instrumentLabel: giftCard.template?.name || 'gift card',
      otp,
    });
  }

  async getTransactionsForCard(id: string, user: User) {
    const giftCard = await this.findCardForCodeAccess(id, user);
    const transactions = await this.transactionRepository
      .createQueryBuilder('transaction')
      .leftJoinAndSelect('transaction.spentBy', 'spentBy')
      .leftJoinAndSelect('transaction.processedBy', 'processedBy')
      .leftJoinAndSelect('transaction.business', 'business')
      .leftJoinAndSelect('transaction.order', 'order')
      .where('transaction.giftCardId = :id', { id: giftCard.id })
      .orderBy('transaction.created_at', 'DESC')
      .getMany();

    return transactions.map((transaction) => ({
      id: transaction.id,
      type: transaction.type,
      amount: Number(transaction.amount),
      notes: transaction.notes,
      createdAt: transaction.created_at,
      orderId: transaction.orderId ?? null,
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

  private async findCardForShareManagement(
    id: string,
    userId: string,
  ): Promise<GiftCard> {
    const giftCard = await this.giftCardRepository.findOne({
      where: { id },
      relations: ['template', 'shares', 'purchaseBusiness'],
    });
    if (!giftCard) {
      throw new NotFoundException('Gift card not found.');
    }
    if (giftCard.purchaserId !== userId && giftCard.ownerId !== userId) {
      throw new ForbiddenException(
        'You do not have permission to manage this gift card.',
      );
    }
    return giftCard;
  }

  async listGiftCardShares(id: string, userId: string): Promise<GiftCardShare[]> {
    await this.findCardForShareManagement(id, userId);
    return this.giftCardShareRepository.find({
      where: { giftCardId: id },
      relationLoadStrategy: 'query',
      relations: ['user'],
      order: { created_at: 'ASC' },
    });
  }

  async inviteGiftCardShare(
    id: string,
    email: string,
    userId: string,
  ): Promise<GiftCardShare> {
    const giftCard = await this.findCardForShareManagement(id, userId);
    if (!giftCard.template?.allowSharing) {
      throw new BadRequestException(
        'Sharing is not enabled for this gift card template.',
      );
    }
    const normalizedEmail = this.normalizeEmail(email);
    if (!normalizedEmail) {
      throw new BadRequestException('A valid email is required.');
    }

    const inviter = await this.dataSource.manager.findOne(User, {
      where: { id: userId },
    });
    if (this.normalizeEmail(inviter?.email) === normalizedEmail) {
      throw new BadRequestException('You cannot share a card with yourself.');
    }
    if (
      this.normalizeEmail(giftCard.recipientEmail) === normalizedEmail &&
      giftCard.purchaserId === userId
    ) {
      throw new ConflictException('This person already has access.');
    }

    const invitedUser = await this.findUserByEmail(normalizedEmail);
    let share = await this.giftCardShareRepository.findOne({
      where: { giftCardId: id, email: normalizedEmail },
    });
    const alreadyCounted =
      share &&
      (share.status === InstrumentShareStatus.PENDING ||
        share.status === InstrumentShareStatus.ACCEPTED);
    if (!alreadyCounted) {
      const maxSharers = giftCard.template?.maxSharers;
      if (maxSharers != null) {
        const activeShareCount = await this.giftCardShareRepository.count({
          where: {
            giftCardId: id,
            role: InstrumentShareRole.SHARED,
            status: In([
              InstrumentShareStatus.PENDING,
              InstrumentShareStatus.ACCEPTED,
            ]),
          },
        });
        if (activeShareCount >= Number(maxSharers)) {
          throw new BadRequestException(
            `Sharing limit reached. You can share this gift card with up to ${Number(maxSharers)} ${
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
      share = await this.giftCardShareRepository.save(share);
    } else {
      share = await this.giftCardShareRepository.save(
        this.giftCardShareRepository.create({
          giftCardId: id,
          giftCard: { id } as GiftCard,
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
      instrumentType: 'gift card' as const,
      instrumentName: giftCard.template?.name,
      businessName: giftCard.purchaseBusiness?.businessName,
      acceptUrl: `${frontendUrl}/dashboard/history/gift-card`,
    };
    try {
      if (this.emailQueueService) {
        await this.emailQueueService.enqueueInstrumentShareInvite({
          ...invitePayload,
          dedupeKey: `share-invite:gift-card:${share.id}:${Date.now()}`,
        });
      } else {
        await this.emailService.sendInstrumentShareInvite(invitePayload);
      }
    } catch (err: any) {
      this.logger.warn(
        `Share invite email failed for gift card ${giftCard.id}: ${err?.message}`,
      );
    }

    return share;
  }

  private async findShareForRecipient(
    shareId: string,
    user: User,
  ): Promise<GiftCardShare> {
    const share = await this.giftCardShareRepository.findOne({
      where: { id: shareId },
      relations: ['giftCard', 'giftCard.template', 'giftCard.purchaseBusiness'],
    });
    if (!share) {
      throw new NotFoundException('Share invitation not found.');
    }
    const userEmail = this.normalizeEmail(user.email);
    const matchesUser =
      (share.userId && share.userId === user.id) ||
      (userEmail && this.normalizeEmail(share.email) === userEmail);
    if (!matchesUser) {
      throw new ForbiddenException(
        'This share invitation belongs to another account.',
      );
    }
    return share;
  }

  async acceptGiftCardShare(
    shareId: string,
    user: User,
  ): Promise<{ share: GiftCardShare; giftCard: GiftCard }> {
    const share = await this.findShareForRecipient(shareId, user);
    if (share.status !== InstrumentShareStatus.PENDING) {
      throw new BadRequestException(
        'This share invitation is no longer pending.',
      );
    }
    const giftCard = share.giftCard;
    if (!giftCard || !giftCard.isActive || giftCard.deletedAt) {
      throw new BadRequestException('This gift card is not active.');
    }
    if (giftCard.expiryDate && new Date() > giftCard.expiryDate) {
      throw new BadRequestException('This gift card has expired.');
    }
    share.status = InstrumentShareStatus.ACCEPTED;
    share.userId = user.id;
    share.user = user;
    share.acceptedAt = new Date();
    const saved = await this.giftCardShareRepository.save(share);
    const maskedGiftCard = maskInstrumentForResponse(giftCard) as unknown as GiftCard;
    saved.giftCard = maskedGiftCard;
    return {
      share: saved,
      giftCard: maskedGiftCard,
    };
  }

  async declineGiftCardShare(
    shareId: string,
    user: User,
  ): Promise<GiftCardShare> {
    const share = await this.findShareForRecipient(shareId, user);
    if (share.status !== InstrumentShareStatus.PENDING) {
      throw new BadRequestException(
        'This share invitation is no longer pending.',
      );
    }
    share.status = InstrumentShareStatus.DECLINED;
    share.userId = user.id;
    const saved = await this.giftCardShareRepository.save(share);
    if (saved.giftCard) {
      saved.giftCard = maskInstrumentForResponse(
        saved.giftCard,
      ) as unknown as GiftCard;
    }
    return saved;
  }

  async revokeGiftCardShare(
    cardId: string,
    shareId: string,
    userId: string,
  ): Promise<GiftCardShare> {
    await this.findCardForShareManagement(cardId, userId);
    const share = await this.giftCardShareRepository.findOne({
      where: { id: shareId, giftCardId: cardId },
    });
    if (!share) {
      throw new NotFoundException('Share not found.');
    }
    share.status = InstrumentShareStatus.REVOKED;
    return this.giftCardShareRepository.save(share);
  }

  async findIncomingGiftCardShares(user: User): Promise<any[]> {
    const email = this.normalizeEmail(user.email);
    if (!email) return [];
    const shares = await this.giftCardShareRepository
      .createQueryBuilder('share')
      .leftJoinAndSelect('share.giftCard', 'giftCard')
      .leftJoinAndSelect('giftCard.template', 'template')
      .leftJoinAndSelect('giftCard.purchaseBusiness', 'purchaseBusiness')
      .where('LOWER(share.email) = :email', { email })
      .andWhere('share.status = :status', {
        status: InstrumentShareStatus.PENDING,
      })
      .orderBy('share.created_at', 'DESC')
      .getMany();

    // Never expose the spendable code or full card internals before acceptance.
    return shares.map((share) => ({
      id: share.id,
      email: share.email,
      role: share.role,
      status: share.status,
      createdAt: share.created_at,
      giftCard: share.giftCard
        ? {
            id: share.giftCard.id,
            currentBalance: share.giftCard.currentBalance,
            currency: share.giftCard.currency,
            expiryDate: share.giftCard.expiryDate,
            template: share.giftCard.template
              ? {
                  id: share.giftCard.template.id,
                  name: share.giftCard.template.name,
                  description: share.giftCard.template.description,
                  backgroundImageUrl: share.giftCard.template.backgroundImageUrl,
                  backgroundColor: share.giftCard.template.backgroundColor,
                  textColor: share.giftCard.template.textColor,
                }
              : null,
            purchaseBusiness: share.giftCard.purchaseBusiness
              ? {
                  id: share.giftCard.purchaseBusiness.id,
                  businessName:
                    share.giftCard.purchaseBusiness.businessName,
                }
              : null,
          }
        : null,
    }));
  }

  async findGiftCardsSharedWithMe(user: User): Promise<GiftCard[]> {
    const email = this.normalizeEmail(user.email);
    const acceptedShares = await this.giftCardShareRepository
      .createQueryBuilder('share')
      .leftJoinAndSelect('share.giftCard', 'giftCard')
      .leftJoinAndSelect('giftCard.template', 'template')
      .leftJoinAndSelect('giftCard.purchaseBusiness', 'purchaseBusiness')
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

    const cards: GiftCard[] = [];
    for (const share of acceptedShares) {
      if (
        share.giftCard &&
        !cards.some((existing) => existing.id === share.giftCard.id)
      ) {
        cards.push(maskInstrumentForResponse(share.giftCard) as unknown as GiftCard);
      }
    }

    // Legacy gifted cards issued before share rows existed: recipient email
    // matches and buyer is someone else.
    if (email) {
      const legacyGifts = await this.giftCardRepository
        .createQueryBuilder('giftCard')
        .leftJoinAndSelect('giftCard.template', 'template')
        .leftJoinAndSelect('giftCard.purchaseBusiness', 'purchaseBusiness')
        .where('LOWER(giftCard.recipientEmail) = :email', { email })
        .andWhere('giftCard.purchaserId IS NOT NULL')
        .andWhere('giftCard.purchaserId != :userId', { userId: user.id })
        .getMany();
      for (const card of legacyGifts) {
        if (!cards.some((existing) => existing.id === card.id)) {
          cards.push(maskInstrumentForResponse(card) as unknown as GiftCard);
        }
      }
    }

    return cards;
  }

  async getPublicTemplates(
    businessId: string,
  ): Promise<Partial<GiftCardTemplate>[]> {
    const business = await this.businessRepository.findOne({
      where: { id: businessId },
      relations: ['user'],
    });
    if (
      !business ||
      business.status !== BusinessStatus.PUBLISHED ||
      business.user?.isActive === false ||
      business.user?.centralDeletedAt
    ) {
      throw new NotFoundException('Business not found.');
    }
    const ownerId = business.user.id;

    const templates = await this.templateRepository.find({
      where: {
        ownerId,
        isActive: true,
        approvalStatus: ApprovalStatus.APPROVED,
        adminDisabled: false,
      },
    });
    const logoUrl =
      business.logoUrl || business.user?.profilePictureUrl || null;
    if (logoUrl) {
      templates.forEach((template) => {
        if (!template.logoUrl) template.logoUrl = logoUrl;
      });
    }
    templates.forEach((template) => {
      template.businessName = business.businessName;
    });
    const locked = await this.quotaLockService.getLockedIdSetForUser(ownerId, [
      'gift_card_template',
    ]);
    return templates.filter((template) => !locked.has(template.id));
  }

  async purchaseGiftCard(
    purchaseDto: PurchaseGiftCardDto,
    business: Business,
    purchaseOrder: Order,
    externalManager?: EntityManager,
    options?: {
      skipEarningsCredit?: boolean;
      skipEmail?: boolean;
      buyerId?: string;
    },
  ): Promise<GiftCard> {
    const ownerId = business.user.id;

    const template = await this.templateRepository.findOne({
      where: {
        id: purchaseDto.templateId,
        ownerId: ownerId,
        isActive: true,
        approvalStatus: ApprovalStatus.APPROVED,
        adminDisabled: false,
      },
    });
    if (!template) {
      throw new NotFoundException(
        'Gift card template not found or is inactive.',
      );
    }

    const lockedTemplates = await this.quotaLockService.getLockedIdSetForUser(
      ownerId,
      ['gift_card_template'],
    );
    if (lockedTemplates.has(template.id)) {
      throw new NotFoundException(
        'Gift card template not found or is inactive.',
      );
    }

    this.validatePurchaseAmount(purchaseDto.amount, template);

    const deliveryDate = purchaseDto.deliveryDate || new Date();
    const isScheduled = deliveryDate > new Date();

    let finalAmount = purchaseDto.amount;
    if (
      template.bonusThreshold &&
      template.bonusAmount &&
      purchaseDto.amount >= template.bonusThreshold
    ) {
      finalAmount = Number(purchaseDto.amount) + Number(template.bonusAmount);
    }

    const expiryDate = template.expiryPeriodDays
      ? new Date(
          new Date().setDate(new Date().getDate() + template.expiryPeriodDays),
        )
      : null;

    const execute = async (manager: EntityManager) => {
      const buyerId = options?.buyerId || purchaseOrder.user?.id;
      if (!buyerId) {
        throw new BadRequestException('Gift card purchaser could not be resolved.');
      }
      const purchaseRecipient = await this.resolvePurchaseRecipient(
        template,
        buyerId,
        {
          recipientEmail: purchaseDto.recipientEmail,
          recipientName: purchaseDto.recipientName,
        },
        manager,
      );
      const normalizedPurchase = {
        ...purchaseDto,
        recipientEmail: purchaseRecipient.recipientEmail,
        recipientName: purchaseRecipient.recipientName,
        senderName:
          purchaseDto.senderName?.trim() ||
          (purchaseRecipient.isGift
            ? purchaseRecipient.buyerName
            : purchaseDto.senderName),
        senderEmail:
          purchaseDto.senderEmail?.trim() ||
          (purchaseRecipient.isGift
            ? purchaseRecipient.buyerEmail
            : purchaseDto.senderEmail),
      };

      const dv = await this.digitalValueService.create(
        {
          type: DigitalValueType.GIFT_CARD,
          initialValue: finalAmount,
          ownerId,
          metadata: {
            ...normalizedPurchase,
            templateId: template.id,
          },
          expiryDate: expiryDate ? expiryDate.toISOString() : null,
        },
        ownerId,
        manager,
      );

      const giftCard = this.giftCardRepository.create({
        ...normalizedPurchase,
        code: dv.code,
        initialBalance: finalAmount,
        currentBalance: finalAmount,
        currency: 'GBP',
        ownerId,
        purchaserId: buyerId,
        purchaseBusinessId: business.id,
        templateId: template.id,
        purchaseOrderId: purchaseOrder.id,
        deliveryDate,
        deliveryStatus: isScheduled
          ? GiftCardDeliveryStatus.PENDING
          : GiftCardDeliveryStatus.DELIVERED,
        isActive: !isScheduled,
        expiryDate,
      });

      const savedGiftCard = await manager.save(giftCard);
      if (purchaseRecipient.isGift) {
        await this.ensureRecipientShare(
          manager,
          savedGiftCard.id,
          purchaseRecipient.recipientEmail,
          buyerId,
        );
      }
      await manager.save(
        this.transactionRepository.create({
          giftCardId: savedGiftCard.id,
          orderId: purchaseOrder.id,
          type: GiftCardTransactionType.PURCHASE,
          amount: savedGiftCard.initialBalance,
        }),
      );

      if (!isScheduled && !options?.skipEmail) {
        // Queued post-commit by the caller; never send SMTP inside the DB tx.
      }

      if (!options?.skipEarningsCredit) {
        await this.walletService.creditEarning(
          {
            userId: ownerId,
            amount: purchaseDto.amount,
            type: WalletTransactionType.EARNING_GIFT_CARD,
            description: `Gift card purchase - ${savedGiftCard.code}`,
          },
          manager,
        );
      }

      return savedGiftCard;
    };

    if (externalManager) {
      return execute(externalManager);
    }
    return this.dataSource.transaction(execute);
  }

  async checkBalance(code: string): Promise<CheckBalanceResponseDto> {
    const giftCard = await this.findActiveCardByCode(code);
    return {
      currentBalance: this.toMoney(giftCard.currentBalance),
      currency: giftCard.currency,
      expiryDate: giftCard.expiryDate,
      initialBalance: this.toMoney(giftCard.initialBalance),
    };
  }

  private toCheckoutBalanceResponse(
    giftCard: GiftCard,
  ): CheckBalanceResponseDto & { requiresOtp: false } {
    return {
      requiresOtp: false,
      currentBalance: this.toMoney(giftCard.currentBalance),
      currency: giftCard.currency,
      expiryDate: giftCard.expiryDate,
      initialBalance: this.toMoney(giftCard.initialBalance),
    };
  }

  private async loadGiftCardForCheckout(code: string): Promise<GiftCard> {
    const active = await this.findActiveCardByCode(code);
    const full = await this.giftCardRepository.findOne({
      where: { id: active.id },
      relations: ['template', 'shares', 'purchaser', 'purchaseBusiness'],
    });
    return full ?? active;
  }

  /**
   * Who should receive the checkout authorisation OTP for a card that does
   * not belong to the shopper? The buyer/account holder comes first, then the
   * registered recipient email, then the stored owner.
   */
  private async resolveGiftCardOtpRecipient(
    giftCard: GiftCard,
  ): Promise<{ userId?: string | null; email: string; name?: string }> {
    const userRepo = this.giftCardRepository.manager.getRepository(User);

    if (giftCard.purchaserId) {
      const purchaser =
        giftCard.purchaser ??
        (await userRepo.findOne({ where: { id: giftCard.purchaserId } }));
      if (purchaser?.email) {
        return {
          userId: purchaser.id,
          email: purchaser.email,
          name:
            `${purchaser.firstName ?? ''} ${purchaser.lastName ?? ''}`.trim() ||
            purchaser.email,
        };
      }
    }

    if (giftCard.recipientEmail) {
      const recipientUser = await this.findUserByEmail(giftCard.recipientEmail);
      return {
        userId: recipientUser?.id ?? null,
        email: giftCard.recipientEmail,
        name:
          giftCard.recipientName ||
          `${recipientUser?.firstName ?? ''} ${recipientUser?.lastName ?? ''}`.trim() ||
          recipientUser?.email ||
          giftCard.recipientEmail,
      };
    }

    if (giftCard.ownerId) {
      const owner = await userRepo.findOne({
        where: { id: giftCard.ownerId },
      });
      if (owner?.email) {
        return {
          userId: owner.id,
          email: owner.email,
          name:
            `${owner.firstName ?? ''} ${owner.lastName ?? ''}`.trim() ||
            owner.email,
        };
      }
    }

    throw new BadRequestException(
      'No owner email is registered for this gift card.',
    );
  }

  /**
   * Checkout balance lookup with ownership guard.
   *
   * If the signed-in shopper is entitled to the card (buyer, recipient,
   * accepted share) the balance is returned immediately. Otherwise an OTP is
   * sent to the card's owner and the caller must verify it before the balance
   * is revealed or the card can be applied.
   */
  async requestGiftCardCheckoutBalance(
    code: string,
    user: Pick<User, 'id' | 'email' | 'firstName' | 'lastName'>,
  ): Promise<GiftCardCheckoutBalanceResult> {
    const giftCard = await this.loadGiftCardForCheckout(code);
    const shares = giftCard.shares ?? (await this.loadSharesForCard(giftCard.id));
    const userEmail =
      this.normalizeEmail(user.email) || (await this.getUserEmail(user.id));
    const access = this.evaluateShareAccess(
      giftCard,
      user.id,
      userEmail,
      shares,
    );
    if (access === 'allowed') {
      return this.toCheckoutBalanceResponse(giftCard);
    }

    const recipient = await this.resolveGiftCardOtpRecipient(giftCard);
    return this.instrumentCodeAccessService.requestCheckoutOtp({
      instrumentType: 'gift_card',
      instrumentId: giftCard.id,
      requester: user,
      ownerId: recipient.userId ?? null,
      ownerEmail: recipient.email,
      ownerName: recipient.name,
      instrumentLabel: giftCard.template?.name || 'gift card',
    });
  }

  async verifyGiftCardCheckoutBalance(
    code: string,
    otp: string,
    user: Pick<User, 'id'>,
  ): Promise<CheckBalanceResponseDto & { requiresOtp: false }> {
    const giftCard = await this.loadGiftCardForCheckout(code);
    await this.instrumentCodeAccessService.verifyCheckoutOtp({
      instrumentType: 'gift_card',
      instrumentId: giftCard.id,
      requesterId: user.id,
      otp,
    });
    return this.toCheckoutBalanceResponse(giftCard);
  }

  async getTransactionHistory(code: string): Promise<GiftCardTransaction[]> {
    const giftCard = await this.findActiveCardByCode(code);
    return this.transactionRepository.find({
      where: { giftCardId: giftCard.id },
      order: { created_at: 'DESC' },
    });
  }

  async redeem(
    redeemDto: RedeemGiftCardDto,
    order: Order,
    redeemingBusinessId?: string,
    manager?: EntityManager,
    /**
     * Pre-instrument payable total (line subtotal + shipping). `order.total`
     * is already net of every instrument, so comparing against it capped a
     * gift card at roughly half the order. Defaults to `order.total` for
     * callers that have not been updated yet.
     */
    orderTotalOverride?: number,
  ): Promise<GiftCardTransaction> {
    const preloadedCard = await this.findActiveCardByCode(redeemDto.code);
    const amount = this.toMoney(redeemDto.amount);
    if (amount <= 0) {
      throw new BadRequestException('Redemption amount must be positive.');
    }
    const orderTotal = this.toMoney(orderTotalOverride ?? order.total);
    if (orderTotal < amount) {
      throw new BadRequestException(
        'Redemption amount cannot exceed order total.',
      );
    }
    const settings = await this.getSettings(preloadedCard.ownerId);

    const entityManager = manager || this.dataSource.manager;

    const result = await entityManager.transaction(
      async (transactionalManager) => {
        const lockedCard = await transactionalManager.findOne(GiftCard, {
          where: { id: preloadedCard.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!lockedCard || !lockedCard.isActive) {
          throw new BadRequestException('This gift card is not active.');
        }
        if (lockedCard.expiryDate && new Date() > lockedCard.expiryDate) {
          throw new BadRequestException('This gift card has expired.');
        }

        await this.assertRedemptionOwnership(
          lockedCard,
          {
            businessId:
              redeemingBusinessId ?? (order as any)?.business?.id ?? null,
            userId: (order as any)?.user?.id || (order as any)?.userId,
          },
          transactionalManager,
        );

        this.validateRedemptionRules(settings, order);

        const lockedBalance = this.toMoney(lockedCard.currentBalance);
        if (amount > lockedBalance) {
          throw new BadRequestException('Redemption amount exceeds balance.');
        }

        // Update Digital Value Master (also row-locked inside its transaction)
        try {
          const dv = await this.digitalValueService.getByCode(redeemDto.code);
          await this.digitalValueService.redeem(
            dv.id,
            {
              amount,
              merchantId: redeemingBusinessId,
            },
            transactionalManager,
          );
        } catch (e) {
          if (e instanceof NotFoundException) {
            // Ignore if DV missing (legacy)
          } else {
            throw e;
          }
        }

        lockedCard.currentBalance = roundMoney(lockedBalance - amount);

        const spenderId =
          (order as any)?.user?.id || (order as any)?.userId || null;
        const spentAtBusinessId =
          redeemingBusinessId ?? (order as any)?.business?.id ?? null;
        const transaction = this.transactionRepository.create({
          giftCardId: lockedCard.id,
          orderId: order.id,
          type: GiftCardTransactionType.REDEEM,
          amount: -amount,
          spentById: spenderId,
          businessId: spentAtBusinessId,
          notes: `Spent on order ${order.id}`,
        });

        await transactionalManager.save(lockedCard);
        return transactionalManager.save(transaction);
      },
    );

    if (!manager && preloadedCard.issuanceId) {
      this.eventEmitter?.emit(PARTNER_INSTRUMENT_CONSUMED_EVENT, {
        issuanceId: preloadedCard.issuanceId,
        code: preloadedCard.code,
        instrumentType: InstrumentType.GIFT_CARD,
        instrumentId: preloadedCard.id,
        amount,
        note: 'gift_card_redeemed_at_checkout',
      });
    }

    return result;
  }

  /**
   * Consume a gift card against a service booking. Mirrors `redeem()` but
   * does not require an `Order` row (bookings have their own payment model).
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
    const amount = this.toMoney(input.amount);
    if (amount <= 0) {
      throw new BadRequestException('Redemption amount must be positive.');
    }
    const preloadedCard = await this.findActiveCardByCode(input.code);

    const entityManager = manager || this.dataSource.manager;
    await entityManager.transaction(async (transactionalManager) => {
      const locked = await transactionalManager.findOne(GiftCard, {
        where: { id: preloadedCard.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked || !locked.isActive) {
        throw new BadRequestException('This gift card is not active.');
      }
      if (locked.expiryDate && new Date() > locked.expiryDate) {
        throw new BadRequestException('This gift card has expired.');
      }
      await this.assertRedemptionOwnership(
        locked,
        {
          businessId: input.businessId ?? null,
          userId: input.userId,
        },
        transactionalManager,
      );
      const balance = this.toMoney(locked.currentBalance);
      if (amount > balance) {
        throw new BadRequestException('Redemption amount exceeds balance.');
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
      locked.currentBalance = roundMoney(balance - amount);
      await transactionalManager.save(locked);
      await transactionalManager.save(
        this.transactionRepository.create({
          giftCardId: locked.id,
          type: GiftCardTransactionType.REDEEM,
          amount: -amount,
          spentById: input.userId,
          businessId: input.businessId ?? null,
          notes: `Spent on booking ${input.bookingId ?? ''}`.trim(),
        }),
      );
    });

    if (!manager && preloadedCard.issuanceId) {
      this.eventEmitter?.emit(PARTNER_INSTRUMENT_CONSUMED_EVENT, {
        issuanceId: preloadedCard.issuanceId,
        code: preloadedCard.code,
        instrumentType: InstrumentType.GIFT_CARD,
        instrumentId: preloadedCard.id,
        amount,
        note: 'gift_card_redeemed_for_booking',
      });
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async handleScheduledDeliveryCron(): Promise<void> {
    try {
      await this.processScheduledDeliveries();
    } catch (err: any) {
      this.logger.error(
        `Scheduled gift card delivery sweep failed: ${err?.message || err}`,
      );
    }
  }

  async processScheduledDeliveries(): Promise<{
    delivered: number;
    failed: number;
  }> {
    const cardsToDeliver = await this.giftCardRepository.find({
      where: {
        deliveryStatus: GiftCardDeliveryStatus.PENDING,
        deliveryDate: LessThanOrEqual(new Date()),
      },
    });

    let delivered = 0;
    let failed = 0;
    const toUpdate: typeof cardsToDeliver = [];

    for (const card of cardsToDeliver) {
      try {
        // The queue worker performs the actual send; this sweep activates the
        // card and guarantees a queue row exists at the scheduled time.
        await this.enqueueGiftCardDeliveryEmail({
          ...card,
          deliveryStatus: GiftCardDeliveryStatus.DELIVERED,
        });
        card.deliveryStatus = GiftCardDeliveryStatus.DELIVERED;
        card.isActive = true;
        delivered++;
      } catch (error) {
        card.deliveryStatus = GiftCardDeliveryStatus.FAILED;
        failed++;
        this.logger.error(
          `Failed to queue gift card ${card.id}: ${(error as Error).message}`,
        );
      }
      toUpdate.push(card);
    }

    if (toUpdate.length > 0) {
      await this.giftCardRepository.save(toUpdate);
    }

    return { delivered, failed };
  }

  private isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    );
  }

  async findActiveCardByCode(code: string): Promise<GiftCard> {
    const giftCard = await this.giftCardRepository.findOne({
      where: this.isUuid(code) ? [{ code }, { id: code }] : { code },
    });
    if (!giftCard) {
      throw new NotFoundException('Gift card not found.');
    }
    if (!giftCard.isActive) {
      throw new BadRequestException('This gift card is not active.');
    }
    if (giftCard.expiryDate && new Date() > giftCard.expiryDate) {
      throw new BadRequestException('This gift card has expired.');
    }
    if (giftCard.deletedAt) {
      throw new NotFoundException('Gift card not found.');
    }
    return giftCard;
  }

  public async getSettings(ownerId: string): Promise<GiftCardSettings> {
    const settings = await this.settingsRepository.findOne({
      where: { ownerId },
    });
    if (!settings) {
      return this.settingsRepository.save(
        this.settingsRepository.create({ ownerId, isEnabled: false }),
      );
    }
    return settings;
  }

  private validateReloadAmountLimit(
    amount: number,
    template: GiftCardTemplate,
  ): void {
    if (!template.allowReloading) {
      throw new BadRequestException('This gift card cannot be reloaded.');
    }
    if (
      template.maxReloadAmount !== null &&
      template.maxReloadAmount !== undefined &&
      Number(amount) > Number(template.maxReloadAmount)
    ) {
      throw new BadRequestException(
        `Maximum reload amount is £${Number(template.maxReloadAmount).toFixed(2)}.`,
      );
    }
  }

  private assertReloadAmountAllowed(
    amount: number,
    template: GiftCardTemplate,
  ): void {
    this.validateReloadAmountLimit(amount, template);
  }

  private validatePurchaseAmount(
    amount: number,
    template: GiftCardTemplate,
  ): void {
    const {
      fixedAmounts,
      allowCustomAmount,
      minCustomAmount,
      maxCustomAmount,
    } = template;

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
        return 'This gift card template is not configured for purchasing.';
      }

      return `Invalid amount. Must be ${validOptions.join(' or ')}.`;
    };

    throw new BadRequestException(buildErrorMessage());
  }

  /**
   * Coerce decimal columns (Postgres returns `numeric` as strings) to a
   * two-decimal number before any comparison or arithmetic.
   */
  private toMoney(value: unknown): number {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      throw new BadRequestException('Invalid monetary amount.');
    }
    return roundMoney(numeric);
  }

  /**
   * Business a card is bound to, for scope fallback when no explicit
   * `instrument_scopes` row exists. Platform cards return null.
   */
  async getBusinessBinding(
    giftCard: Pick<GiftCard, 'templateId' | 'purchaseBusinessId'>,
  ): Promise<string | null> {
    if (!this.isBusinessBoundCard(giftCard)) return null;
    if (giftCard.purchaseBusinessId) return giftCard.purchaseBusinessId;
    const ids = await this.businessBoundBusinessIds(giftCard);
    return ids.values().next().value ?? null;
  }

  /** Public consumption check shared by checkout and booking initiation. */
  async assertCanRedeem(
    giftCard: GiftCard,
    context: { businessId?: string | null; userId?: string | null },
  ): Promise<void> {
    await this.assertRedemptionOwnership(giftCard, context);
  }

  private isBusinessBoundCard(
    giftCard: Pick<GiftCard, 'templateId' | 'purchaseBusinessId'>,
  ): boolean {
    return Boolean(giftCard.templateId || giftCard.purchaseBusinessId);
  }

  /**
   * Businesses that may redeem a templated/business-bound card. Business cards
   * are authorised by the *business*, never by the recipient customer's
   * `ownerId` (partners set ownerId to the recipient).
   */
  private async businessBoundBusinessIds(
    giftCard: Pick<GiftCard, 'templateId' | 'purchaseBusinessId'>,
  ): Promise<Set<string>> {
    const ids = new Set<string>();
    if (giftCard.purchaseBusinessId) ids.add(giftCard.purchaseBusinessId);

    if (giftCard.templateId) {
      const template = await this.templateRepository.findOne({
        where: { id: giftCard.templateId },
        relations: ['owner'],
      });
      const ownerId = template?.ownerId ?? template?.owner?.id;
      if (ownerId) {
        const business = await this.businessRepository.findOne({
          where: { user: { id: ownerId } },
        });
        if (business?.id) ids.add(business.id);
      }
    }
    return ids;
  }

  /**
   * Shared checkout/booking rule:
   *  - templated or business-bound card → caller's business must own it and
   *    the spender must be the buyer, gift recipient or an accepted share
   *    member (or have a valid owner-approved checkout OTP).
   *  - platform/system card → owner/buyer/accepted share only.
   */
  private async assertRedemptionOwnership(
    giftCard: GiftCard,
    context: { businessId?: string | null; userId?: string | null },
    manager?: EntityManager,
  ): Promise<void> {
    const shares = await this.loadSharesForCard(giftCard.id, manager);

    if (this.isBusinessBoundCard(giftCard)) {
      const ids = await this.businessBoundBusinessIds(giftCard);
      if (!context.businessId || !ids.has(context.businessId)) {
        throw new ForbiddenException(
          'This gift card cannot be redeemed at this business.',
        );
      }
      await this.assertIssuerIsLive(context.businessId, [...ids]);
      // Even at the issuing business, the spender must be the buyer,
      // recipient or an accepted share — or have passed the owner OTP guard.
      await this.assertShareMembership(giftCard, context, manager);
      return;
    }

    const userEmail = await this.getUserEmail(context.userId, manager);
    const access = this.evaluateShareAccess(
      giftCard,
      context.userId,
      userEmail,
      shares,
    );
    if (access !== 'allowed') {
      if (await this.hasCheckoutOtpVerification(giftCard.id, context.userId)) {
        // Owner-approved via checkout OTP; continue to the liveness check.
      } else if (access === 'pending') {
        throw new ForbiddenException(
          'Please accept the share invitation before using this gift card.',
        );
      } else {
        throw new ForbiddenException(
          'This gift card cannot be redeemed for this order.',
        );
      }
    }

    const userRepo =
      manager && typeof manager.getRepository === 'function'
        ? manager.getRepository(User)
        : this.giftCardRepository.manager.getRepository(User);
    const owner = await userRepo.findOne({
      where: { id: giftCard.ownerId },
    });
    if (!owner || owner.isActive === false || owner.centralDeletedAt) {
      throw new ForbiddenException(
        'This gift card belongs to an account that is no longer active.',
      );
    }
  }

  /**
   * A business-bound card issued by a Central-deleted (or admin-suspended)
   * business must stop being redeemable. Existing rows are retained for audit.
   */
  private async assertIssuerIsLive(
    redeemingBusinessId: string | null | undefined,
    businessIds: string[],
  ): Promise<void> {
    const targetId =
      (redeemingBusinessId && businessIds.includes(redeemingBusinessId)
        ? redeemingBusinessId
        : businessIds[0]) ?? null;
    if (!targetId) return;

    const business = await this.businessRepository.findOne({
      where: { id: targetId },
      relations: ['user'],
    });
    const issuerIsLive =
      !!business &&
      business.status === BusinessStatus.PUBLISHED &&
      business.user?.isActive !== false &&
      !business.user?.centralDeletedAt &&
      !business.centralDeletedAt;

    if (!issuerIsLive) {
      throw new BadRequestException(
        'This gift card is no longer redeemable because the issuing business is inactive.',
      );
    }
  }

  private validateRedemptionRules(settings: GiftCardSettings, order: Order) {
    const rules = settings.redemptionRules;
    if (!rules) return;
    if (order.appliedOffer && !rules.canBeUsedWithDiscounts) {
      throw new BadRequestException(
        'Gift card cannot be used with discount coupons.',
      );
    }
  }

  public async sendGiftCardEmail(giftCardId: string): Promise<void> {
    const giftCard = await this.giftCardRepository.findOne({
      where: { id: giftCardId },
      relations: ['purchaseBusiness', 'template', 'purchaser'],
    });
    if (!giftCard) return;
    const recipientEmail = giftCard.recipientEmail;
    if (!recipientEmail) return;

    const purchaserName =
      `${giftCard.purchaser?.firstName ?? ''} ${giftCard.purchaser?.lastName ?? ''}`.trim() ||
      giftCard.purchaser?.name ||
      undefined;
    const purchaserEmail = this.normalizeEmail(giftCard.purchaser?.email);
    const isGiftCard = Boolean(
      purchaserEmail &&
        recipientEmail &&
        purchaserEmail !== this.normalizeEmail(recipientEmail),
    );

    await this.emailService.sendGiftCardEmail({
      to: recipientEmail,
      recipientName: giftCard.recipientName,
      senderName:
        giftCard.senderName ||
        (isGiftCard ? purchaserName : undefined) ||
        giftCard.purchaseBusiness?.businessName,
      businessName: giftCard.purchaseBusiness?.businessName,
      amount: Number(giftCard.initialBalance),
      currency: giftCard.currency,
      code: giftCard.code,
      personalMessage: giftCard.personalMessage,
      expiryDate: giftCard.expiryDate,
      htmlBody: giftCard.htmlBody,
    });
  }

  private generateUniqueCode(): string {
    return generateNanoId();
  }
  // --- Merchant/Owner-Facing Methods ---

  async createTemplate(
    createDto: CreateGiftCardTemplateDto,
    ownerId: string,
  ): Promise<GiftCardTemplate> {
    const business = await this.businessRepository.findOne({
      where: { user: { id: ownerId } },
      relations: ['user'],
    });
    if (!business) {
      throw new NotFoundException('Business not found for this user.');
    }

    // Check capability using ownerId
    const currentTemplateCount = await this.templateRepository.count({
      where: { owner: { id: ownerId } },
    });
    await this.capabilityService.checkPermission(
      ownerId,
      ActionType.CREATE_GIFT_CARD_TEMPLATE,
      { currentCount: currentTemplateCount },
    );

    const payload = stripModerationFields({
      ...createDto,
    } as Record<string, any>);
    // Templates always carry the verified business logo, never a free-text URL.
    delete payload.logoUrl;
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

    const template = this.templateRepository.create({
      ...payload,
      maxReloadAmount,
      maxSharers,
      logoUrl:
        business.logoUrl || business.user?.profilePictureUrl || undefined,
      owner: { id: ownerId } as User,
      // New merchant templates must be approved by an admin before shoppers
      // can see or purchase them.
      approvalStatus: ApprovalStatus.PENDING,
      adminDisabled: false,
    });
    return this.templateRepository.save(template);
  }

  async updateTemplate(
    templateId: string,
    updateDto: UpdateGiftCardTemplateDto,
    ownerId: string,
  ): Promise<GiftCardTemplate> {
    const template = await this.findTemplateByIdForOwner(templateId, ownerId);
    const business = await this.businessRepository.findOne({
      where: { user: { id: ownerId } },
      relations: ['user'],
    });
    const payload = stripModerationFields({
      ...updateDto,
    } as Record<string, any>);
    delete payload.logoUrl;
    Object.assign(template, payload);
    if (
      template.allowReloading &&
      (!template.maxReloadAmount || Number(template.maxReloadAmount) <= 0)
    ) {
      template.maxReloadAmount = 500;
    }
    if (
      template.allowSharing &&
      (!template.maxSharers || Number(template.maxSharers) < 1)
    ) {
      template.maxSharers = 3;
    }
    const businessLogo =
      business?.logoUrl || business?.user?.profilePictureUrl;
    if (businessLogo) {
      template.logoUrl = businessLogo;
    }
    if (template.approvalStatus === ApprovalStatus.REJECTED) {
      resubmitForApproval(template);
    }
    return this.templateRepository.save(template);
  }

  async setTemplateActive(
    templateId: string,
    ownerId: string,
    isActive: boolean,
  ): Promise<GiftCardTemplate> {
    const template = await this.findTemplateByIdForOwner(templateId, ownerId);
    template.isActive = isActive;
    return this.templateRepository.save(template);
  }

  async deleteTemplate(templateId: string, ownerId: string): Promise<void> {
    // Templates are never hard-deleted. Deleting is interpreted as
    // deactivation so already-issued cards keep working.
    const template = await this.findTemplateByIdForOwner(templateId, ownerId);
    template.isActive = false;
    await this.templateRepository.save(template);
  }

  async bulkCreateGiftCards(
    bulkCreateDto: BulkCreateGiftCardDto,
    ownerId: string,
  ): Promise<GiftCard[]> {
    const { templateId, amount, quantity } = bulkCreateDto;

    const template = await this.findTemplateByIdForOwner(templateId, ownerId);
    this.validatePurchaseAmount(amount, template);

    const business = await this.businessRepository.findOne({
      where: { user: { id: ownerId } },
    });
    if (!business) {
      throw new NotFoundException(
        'Business associated with the owner not found.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const giftCardRepo = manager.getRepository(GiftCard);
      const transactionRepo = manager.getRepository(GiftCardTransaction);
      const createdGiftCards: GiftCard[] = [];

      for (let i = 0; i < quantity; i++) {
        const giftCard = giftCardRepo.create({
          code: this.generateUniqueCode(),
          initialBalance: amount,
          currentBalance: amount,
          currency: 'GBP',
          ownerId,
          templateId,
          isActive: true,
          purchaseBusinessId: business.id,
          recipientEmail: null, // Explicitly set for bulk-created cards
          deliveryDate: new Date(), // Set delivery date to now
          deliveryStatus: GiftCardDeliveryStatus.DELIVERED, // Manually created
          expiryDate: template.expiryPeriodDays
            ? new Date(
                new Date().setDate(
                  new Date().getDate() + template.expiryPeriodDays,
                ),
              )
            : null,
        });
        const savedGiftCard = await giftCardRepo.save(giftCard);

        await transactionRepo.save(
          transactionRepo.create({
            giftCardId: savedGiftCard.id,
            type: GiftCardTransactionType.PURCHASE,
            amount: savedGiftCard.initialBalance,
            notes: 'Bulk generation',
          }),
        );
        createdGiftCards.push(savedGiftCard);
      }
      return createdGiftCards;
    });
  }

  async importGiftCardsFromJson(
    giftCardDtos: ImportGiftCardDto[],
    ownerId: string,
    templateId: string,
  ): Promise<{
    successCount: number;
    errorCount: number;
    errors: string[];
  }> {
    const template = await this.findTemplateByIdForOwner(templateId, ownerId);
    const business = await this.businessRepository.findOne({
      where: { user: { id: ownerId } },
    });
    if (!business) {
      throw new NotFoundException(
        'Business associated with the owner not found.',
      );
    }

    const giftCardsToCreate = [];
    const errors = [];

    for (let i = 0; i < giftCardDtos.length; i++) {
      const cardData = giftCardDtos[i];
      const rowNumber = i + 1;

      try {
        this.validatePurchaseAmount(cardData.amount, template);
      } catch (e) {
        errors.push(`Row ${rowNumber}: ${e.message}`);
        continue;
      }

      giftCardsToCreate.push({
        ...cardData,
        rowNumber,
      });
    }

    if (errors.length > 0 && giftCardsToCreate.length === 0) {
      return { successCount: 0, errorCount: errors.length, errors };
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        const giftCardRepo = manager.getRepository(GiftCard);
        const transactionRepo = manager.getRepository(GiftCardTransaction);

        // Build all entities first, then save in two batch operations
        const giftCardEntities = giftCardsToCreate.map((cardData) =>
          giftCardRepo.create({
            code: this.generateUniqueCode(),
            initialBalance: cardData.amount,
            currentBalance: cardData.amount,
            currency: 'GBP',
            ownerId,
            templateId,
            isActive: true,
            purchaseBusinessId: business.id,
            recipientEmail: cardData.recipientEmail,
            recipientName: cardData.recipientName,
            senderName: cardData.senderName,
            personalMessage: cardData.personalMessage,
            deliveryStatus: GiftCardDeliveryStatus.DELIVERED,
            expiryDate: template.expiryPeriodDays
              ? new Date(
                  new Date().setDate(
                    new Date().getDate() + template.expiryPeriodDays,
                  ),
                )
              : null,
          }),
        );

        // Batch save all gift cards (1 INSERT instead of N)
        const savedGiftCards = await giftCardRepo.save(giftCardEntities);

        // Build all transactions, then batch save (1 INSERT instead of N)
        const transactionEntities = savedGiftCards.map((savedCard, idx) =>
          transactionRepo.create({
            giftCardId: savedCard.id,
            type: GiftCardTransactionType.PURCHASE,
            amount: savedCard.initialBalance,
            notes: `JSON Import - Row ${giftCardsToCreate[idx].rowNumber}`,
          }),
        );

        await transactionRepo.save(transactionEntities);
      });
    } catch (e) {
      return {
        successCount: 0,
        errorCount: giftCardDtos.length,
        errors: [...errors, `Database transaction failed: ${e.message}`],
      };
    }

    return {
      successCount: giftCardsToCreate.length,
      errorCount: errors.length,
      errors,
    };
  }

  async findAllTemplatesForOwner(ownerId: string): Promise<GiftCardTemplate[]> {
    const templates = await this.templateRepository.find({ where: { ownerId } });
    const business = await this.businessRepository.findOne({
      where: { user: { id: ownerId } },
      relations: ['user'],
    });
    const logoUrl =
      business?.logoUrl || business?.user?.profilePictureUrl || null;
    if (logoUrl) {
      templates.forEach((template) => {
        if (!template.logoUrl) template.logoUrl = logoUrl;
      });
    }
    return this.quotaLockService.annotateRows(
      ownerId,
      ['gift_card_template'],
      templates,
    );
  }

  async findAssetsByTemplateId(
    templateId: string,
    ownerId: string,
  ): Promise<GiftCardAsset[]> {
    const template = await this.findTemplateByIdForOwner(templateId, ownerId);
    return this.giftCardAssetService.findAssetsByOwner(template.ownerId);
  }

  /**
   * Public design assets for an approved template.
   *
   * Shoppers must not call the merchant-only endpoint, but they still need the
   * owner's published designs when personalising a card. Only approved
   * templates are resolved here, so unapproved/delisted catalog items cannot
   * leak their assets.
   */
  async findPublicAssetsByTemplateId(
    templateId: string,
  ): Promise<GiftCardAsset[]> {
    const template = await this.findTemplateById(templateId);
    return this.giftCardAssetService.findAssetsByOwner(template.ownerId);
  }

  async findAllGiftCardsForOwner(
    ownerId: string,
    paginationQueryDto: PaginationQueryDto,
    search?: string,
  ): Promise<PageDto<GiftCard>> {
    const { page, limit } = paginationQueryDto;

    const query = this.giftCardRepository
      .createQueryBuilder('giftCard')
      .where('giftCard.ownerId = :ownerId', { ownerId });

    if (search) {
      query.andWhere(
        '(giftCard.code ILIKE :search OR giftCard.recipientEmail ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const [data, totalItems] = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('giftCard.created_at', 'DESC')
      .getManyAndCount();

    const pageMetaDto = new PageMetaDto({
      itemCount: data.length,
      totalItems,
      pageOptionsDto: paginationQueryDto,
    });

    return new PageDto(data, pageMetaDto);
  }

  async findGiftCardDetailsForOwner(
    id: string,
    ownerId: string,
  ): Promise<GiftCard> {
    const giftCard = await this.giftCardRepository.findOne({
      where: { id, ownerId },
      relations: ['transactions', 'purchaseOrder', 'purchaseBusiness'],
    });
    if (!giftCard) {
      throw new NotFoundException('Gift card not found.');
    }
    return giftCard;
  }

  async adjustBalance(
    id: string,
    ownerId: string,
    amount: number,
    notes: string,
    processedById: string,
  ): Promise<GiftCard> {
    const transactionAmount = this.toMoney(amount);
    if (!Number.isFinite(transactionAmount) || transactionAmount === 0) {
      throw new BadRequestException('Adjustment amount must be non-zero.');
    }

    return this.dataSource.transaction(async (manager) => {
      const giftCard = await manager.findOne(GiftCard, {
        where: { id, ownerId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!giftCard) {
        throw new NotFoundException('Gift card not found.');
      }

      const previousBalance = Number(giftCard.currentBalance ?? 0);
      const newBalance = roundMoney(previousBalance + transactionAmount);
      if (newBalance < 0) {
        throw new BadRequestException(
          'Balance cannot be reduced below zero.',
        );
      }

      giftCard.currentBalance = newBalance;
      await manager.save(giftCard);
      await manager.save(
        manager.create(GiftCardTransaction, {
          giftCardId: giftCard.id,
          type: GiftCardTransactionType.ADJUSTMENT,
          amount: transactionAmount,
          notes,
          processedById,
        }),
      );
      return giftCard;
    });
  }

  async cancelGiftCard(id: string, ownerId: string): Promise<GiftCard> {
    const giftCard = await this.findGiftCardDetailsForOwner(id, ownerId);
    giftCard.isActive = false;
    return this.giftCardRepository.save(giftCard);
  }

  async resendGiftCardEmail(id: string, ownerId: string): Promise<void> {
    const giftCard = await this.findGiftCardDetailsForOwner(id, ownerId);
    if (!giftCard.isActive) {
      throw new BadRequestException('Cannot resend a disabled gift card.');
    }
    await this.enqueueGiftCardDeliveryEmail(giftCard, { force: true });
  }

  async updateSettings(
    ownerId: string,
    updateDto: UpdateGiftCardSettingsDto,
  ): Promise<GiftCardSettings> {
    const settings = await this.getSettings(ownerId);
    Object.assign(settings, updateDto);
    return this.settingsRepository.save(settings);
  }

  async getOwnerStats(ownerId: string): Promise<GiftCardStatsDto> {
    const liabilityResult = await this.giftCardRepository
      .createQueryBuilder('giftCard')
      .select('SUM(giftCard.currentBalance) / 100.0', 'sum')
      .where('giftCard.ownerId = :ownerId', { ownerId })
      .andWhere('giftCard.isActive = true')
      .getRawOne();

    const transactionsResult = await this.transactionRepository
      .createQueryBuilder('transaction')
      .leftJoin('transaction.giftCard', 'giftCard')
      .select('transaction.type', 'type')
      .addSelect('SUM(transaction.amount) / 100.0', 'sum')
      .where('giftCard.ownerId = :ownerId', { ownerId })
      .groupBy('transaction.type')
      .getRawMany();

    const activeCards = await this.giftCardRepository.count({
      where: { ownerId, isActive: true },
    });

    let totalSold = 0;
    let totalRedeemed = 0;

    for (const t of transactionsResult) {
      if (
        t.type === GiftCardTransactionType.PURCHASE ||
        t.type === GiftCardTransactionType.RELOAD
      ) {
        totalSold += parseFloat(t.sum);
      }
      if (t.type === GiftCardTransactionType.REDEEM) {
        totalRedeemed += Math.abs(parseFloat(t.sum));
      }
    }

    return {
      totalSold,
      totalRedeemed,
      outstandingLiability: parseFloat(liabilityResult.sum) || 0,
      activeCards,
    };
  }

  async getSalesVsRedemptionsChartData(
    ownerId: string,
  ): Promise<GiftCardChartDataDto> {
    const rawData = await this.transactionRepository
      .createQueryBuilder('transaction')
      .leftJoin('transaction.giftCard', 'giftCard')
      .select(`to_char(transaction.created_at, 'YYYY-MM')`, 'month')
      .addSelect('transaction.type', 'type')
      .addSelect('SUM(transaction.amount) / 100.0', 'amount')
      .where('giftCard.ownerId = :ownerId', { ownerId })
      .andWhere(`transaction.type IN (:...types)`, {
        types: [
          GiftCardTransactionType.PURCHASE,
          GiftCardTransactionType.RELOAD,
          GiftCardTransactionType.REDEEM,
        ],
      })
      .groupBy(`month, transaction.type`)
      .orderBy('month', 'ASC')
      .getRawMany();

    const aggregatedData: {
      [month: string]: { sales: number; redemptions: number };
    } = {};

    for (const item of rawData) {
      const month = item.month;
      if (!aggregatedData[month]) {
        aggregatedData[month] = { sales: 0, redemptions: 0 };
      }

      if (
        item.type === GiftCardTransactionType.PURCHASE ||
        item.type === GiftCardTransactionType.RELOAD
      ) {
        aggregatedData[month].sales += parseFloat(item.amount);
      } else if (item.type === GiftCardTransactionType.REDEEM) {
        aggregatedData[month].redemptions += Math.abs(parseFloat(item.amount));
      }
    }

    const data = Object.entries(aggregatedData).map(([month, values]) => ({
      month,
      ...values,
    }));

    return { data };
  }

  private endOfDay(value: string): Date {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime()) && !value.includes('T')) {
      date.setHours(23, 59, 59, 999);
    }
    return date;
  }

  async getTransactionHistoryForOwner(
    ownerId: string,
    startDate?: string,
    endDate?: string,
  ): Promise<GiftCardTransactionHistoryDto[]> {
    const query = this.transactionRepository
      .createQueryBuilder('transaction')
      .leftJoinAndSelect('transaction.giftCard', 'giftCard')
      .leftJoinAndSelect('giftCard.purchaser', 'purchaser')
      .leftJoinAndSelect('transaction.order', 'order')
      .leftJoinAndSelect('order.user', 'orderUser')
      .where('giftCard.ownerId = :ownerId', { ownerId })
      .orderBy('transaction.created_at', 'DESC');

    if (startDate && endDate) {
      query.andWhere({
        created_at: Between(new Date(startDate), this.endOfDay(endDate)),
      });
    } else if (startDate) {
      query.andWhere({
        created_at: MoreThanOrEqual(new Date(startDate)),
      });
    }

    const transactions = await query.getMany();

    return transactions.map((t) => {
      let customerName = 'N/A';
      let customerEmail = 'N/A';

      if (
        t.type === GiftCardTransactionType.REDEEM ||
        t.type === GiftCardTransactionType.RELOAD
      ) {
        if (t.order?.user) {
          customerName = t.order.user.name;
          customerEmail = t.order.user.email;
        }
      } else if (t.type === GiftCardTransactionType.PURCHASE) {
        if (t.giftCard?.purchaser) {
          customerName = t.giftCard.purchaser.name;
          customerEmail = t.giftCard.purchaser.email;
        } else {
          customerName = t.giftCard.recipientName;
          customerEmail = t.giftCard.recipientEmail;
        }
      }

      return {
        id: t.id,
        type: t.type,
        amount: t.amount,
        createdAt: t.created_at,
        customerName,
        customerEmail,
        giftCardCode: t.giftCard.code,
      };
    });
  }

  async getSummaryStatistics(ownerId: string): Promise<SummaryStatisticsDto> {
    const stats = await this.getOwnerStats(ownerId);
    const chartData = await this.getSalesVsRedemptionsChartData(ownerId);

    return {
      summary: {
        totalGiftCards: stats.activeCards,
        totalLiability: stats.outstandingLiability,
      },
      chartData,
    };
  }

  async findTemplateByIdForOwner(
    id: string,
    ownerId: string,
  ): Promise<GiftCardTemplate> {
    const template = await this.templateRepository.findOneBy({ id, ownerId });
    if (!template) {
      throw new NotFoundException('Gift card template not found.');
    }
    return template;
  }

  async countTemplatesForOwner(ownerId: string): Promise<number> {
    return this.templateRepository.count({ where: { owner: { id: ownerId } } });
  }

  // --- Admin-Facing Methods ---

  async getPlatformStats(): Promise<{
    totalLiability: number;
    totalRedeemed: number;
    totalIssued: number;
  }> {
    const totalLiabilityResult = await this.giftCardRepository
      .createQueryBuilder('giftCard')
      .select('SUM(giftCard.currentBalance) / 100.0', 'sum')
      .getRawOne();
    const redeemedResult = await this.transactionRepository
      .createQueryBuilder('transaction')
      .select('SUM(transaction.amount) / 100.0', 'sum')
      .where('transaction.type = :type', {
        type: GiftCardTransactionType.REDEEM,
      })
      .getRawOne();
    const issuedResult = await this.transactionRepository
      .createQueryBuilder('transaction')
      .select('SUM(transaction.amount) / 100.0', 'sum')
      .where('transaction.type = :type', {
        type: GiftCardTransactionType.PURCHASE,
      })
      .getRawOne();
    return {
      totalLiability: parseFloat(totalLiabilityResult.sum) || 0,
      totalRedeemed: Math.abs(parseFloat(redeemedResult.sum)) || 0,
      totalIssued: parseFloat(issuedResult.sum) || 0,
    };
  }

  async findGiftCardByCodeAsAdmin(code: string): Promise<GiftCard> {
    const giftCard = await this.giftCardRepository.findOne({
      where: { code },
      relations: ['owner', 'transactions', 'purchaseBusiness'],
    });
    if (!giftCard) {
      throw new NotFoundException('Gift card not found.');
    }
    return giftCard;
  }

  async toggleGiftCardFeatureForOwner(
    ownerId: string,
    isEnabled: boolean,
  ): Promise<GiftCardSettings> {
    const settings = await this.getSettings(ownerId);
    settings.isEnabled = isEnabled;
    return this.settingsRepository.save(settings);
  }

  async findAllPublicTemplates(
    searchDto: GiftCardTemplateSearchDto,
  ): Promise<PageDto<GiftCardTemplate>> {
    const {
      page,
      limit,
      search,
      minAmount,
      maxAmount,
      businessId,
      businessName,
    } = searchDto;

    const queryBuilder = this.templateRepository.createQueryBuilder('template');

    queryBuilder
      .leftJoinAndSelect('template.owner', 'owner')
      .leftJoin('owner.businesses', 'business')
      .where('template.isActive = :isActive', { isActive: true })
      .andWhere('template.approvalStatus = :approvalStatus', {
        approvalStatus: ApprovalStatus.APPROVED,
      })
      .andWhere('template.adminDisabled = false')
      .andWhere('owner.isActive = :ownerActive', { ownerActive: true })
      .andWhere(
        `EXISTS (
          SELECT 1 FROM "businesses" template_owner
          WHERE template_owner."userId" = "template"."ownerId"
            AND template_owner."status" = :templateOwnerStatus
            AND template_owner."deleted_at" IS NULL
        )`,
        { templateOwnerStatus: BusinessStatus.PUBLISHED },
      );

    this.quotaLockService.applyLockExclusion(
      queryBuilder,
      'template',
      'gift_card_template',
    );

    if (search) {
      queryBuilder.andWhere(
        '(template.name ILIKE :search OR template.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    if (minAmount !== undefined) {
      queryBuilder.andWhere('template.minCustomAmount >= :minAmount', {
        minAmount,
      });
    }

    if (maxAmount !== undefined) {
      queryBuilder.andWhere('template.maxCustomAmount <= :maxAmount', {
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

    applySellerLocationFilter(queryBuilder, 'template', 'ownerId', searchDto);
    applySellerNearOrder(queryBuilder, 'template', 'ownerId', searchDto);

    queryBuilder
      .addOrderBy('template.created_at', 'DESC')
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

  async findGiftCardDetailsByCode(code: string): Promise<GiftCard> {
    const giftCard = await this.giftCardRepository.findOne({
      where: { code },
      relations: ['template', 'template.owner', 'purchaseBusiness'],
    });

    if (!giftCard) {
      throw new NotFoundException('Gift card not found.');
    }

    // Attempt to link to a business if not explicitly present
    if (!giftCard.purchaseBusiness && giftCard.template?.ownerId) {
      giftCard.purchaseBusiness = await this.businessRepository.findOne({
        where: { user: { id: giftCard.template.ownerId } },
      });
    }

    return giftCard;
  }

  async findTemplateById(id: string): Promise<GiftCardTemplate> {
    const template = await this.templateRepository.findOne({
      where: {
        id,
        isActive: true,
        approvalStatus: ApprovalStatus.APPROVED,
        adminDisabled: false,
      },
      relations: ['owner'],
    });

    if (!template) {
      throw new NotFoundException('Gift card template not found.');
    }

    const ownerIsLive =
      template.owner?.isActive !== false && !template.owner?.centralDeletedAt;
    const business = await this.businessRepository.findOne({
      where: { user: { id: template.ownerId } },
    });
    if (
      !ownerIsLive ||
      !business ||
      business.status !== BusinessStatus.PUBLISHED ||
      business.centralDeletedAt
    ) {
      throw new NotFoundException('Gift card template not found.');
    }

    if (!template.logoUrl) {
      template.logoUrl =
        business.logoUrl || template.owner?.profilePictureUrl || null;
    }
    template.businessName = business.businessName;
    return template;
  }

  async findAllThemes(
    category?: string,
    ownerId?: string,
  ): Promise<GiftCardTheme[]> {
    const query = this.themeRepository.createQueryBuilder('theme');
    if (ownerId) {
      query.where('(theme.isPublic = true OR theme.ownerId = :ownerId)', {
        ownerId,
      });
    } else {
      query.where('theme.isPublic = true');
    }
    if (category) {
      query.andWhere('theme.category = :category', { category });
    }
    return query.orderBy('theme.created_at', 'DESC').getMany();
  }

  async createTheme(
    dto: CreateGiftCardThemeDto,
    ownerId?: string,
  ): Promise<GiftCardTheme> {
    if (ownerId) {
      await this.capabilityService.checkPermission(
        ownerId,
        ActionType.USE_CUSTOM_BRANDING,
      );
    }
    const theme = this.themeRepository.create({
      ...dto,
      ownerId: ownerId ?? null,
      isPublic: ownerId ? (dto.isPublic ?? false) : true,
    });
    return this.themeRepository.save(theme);
  }

  async updateTheme(
    id: string,
    dto: Partial<CreateGiftCardThemeDto>,
    ownerId: string,
  ): Promise<GiftCardTheme> {
    await this.capabilityService.checkPermission(
      ownerId,
      ActionType.USE_CUSTOM_BRANDING,
    );
    const theme = await this.themeRepository.findOne({ where: { id } });
    if (!theme) {
      throw new NotFoundException(`Gift card theme with ID ${id} not found.`);
    }
    if (theme.ownerId !== ownerId) {
      throw new ForbiddenException(
        'You are not authorized to update this theme.',
      );
    }
    Object.assign(theme, dto);
    return this.themeRepository.save(theme);
  }

  async deleteTheme(id: string, ownerId: string): Promise<void> {
    const theme = await this.themeRepository.findOne({ where: { id } });
    if (!theme) {
      throw new NotFoundException(`Gift card theme with ID ${id} not found.`);
    }
    if (theme.ownerId !== ownerId) {
      throw new ForbiddenException(
        'You are not authorized to delete this theme.',
      );
    }
    await this.themeRepository.remove(theme);
  }

  async checkBalanceWithPin(
    code: string,
    pin?: string,
  ): Promise<CheckBalanceResponseDto> {
    const giftCard = await this.giftCardRepository.findOne({
      where: { code },
    });

    if (!giftCard) {
      throw new NotFoundException(`Gift card with code ${code} was not found.`);
    }

    const isExpired = giftCard.expiryDate
      ? new Date() > new Date(giftCard.expiryDate)
      : false;

    if (!giftCard.isActive || isExpired) {
      throw new BadRequestException('Gift card is inactive or has expired.');
    }

    return {
      initialBalance: Number(giftCard.initialBalance),
      currentBalance: Number(giftCard.currentBalance),
      currency: giftCard.currency,
      expiryDate: giftCard.expiryDate ?? null,
    };
  }
}

function roundMoney(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}
