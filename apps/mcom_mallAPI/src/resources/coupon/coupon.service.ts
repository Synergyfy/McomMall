import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
  forwardRef,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager, In } from 'typeorm';
import * as crypto from 'crypto';

import { Coupon } from './entities/coupon.entity';
import { CouponStatus, CouponSourceType, DiscountType, TransactionType } from './coupon.enum';
import { UserRole } from '../../common/role.enum';
import {
  RedemptionLog,
  RedemptionStatus,
} from './entities/redemption-log.entity';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';
import { MarketingCampaign } from '../campaign/entities/marketing-campaign.entity';
import { Business } from '../listings/entities/listing.entity';
import { BusinessStatus } from '../listings/listing.enum';
import { BrandingAssociation } from './entities/branding-association.entity';
import { computeCouponDiscount } from '../partner-instruments/pricing';
import { User } from '../users/entities/user.entity';
import {
  ApprovalStatus,
  resubmitForApproval,
  stripModerationFields,
} from '../../common/moderation/catalog-approval';
import {
  MarketingCampaignStatus,
  MarketingCampaignType,
} from '../campaign/marketing-campaign.enum';
import { Order } from '../order/entities/order.entity';
import { OrderStatus } from '../order/enums/order-status.enum';
import {
  CapabilityService,
  ActionType,
} from '../capability/capability.service';
import { QuotaLockService } from '../capability/quota-lock.service';
import { ShippingAddress } from '../shipping-address/entities/shipping-address.entity';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { PageDto } from '../../common/dto/page.dto';
import { PageMetaDto } from '../../common/dto/page-meta.dto';

import { SavedCoupon } from './entities/saved-coupon.entity';
import { CouponProduct } from './entities/coupon-product.entity';
import { PaymentProviderService } from '../payments/services/payment-provider.service';
import { PaymentOrchestratorService } from '../payments/services/payment-orchestrator.service';
import type { ConfirmPaymentResult } from '../payments/services/payment-orchestrator.service';
import { OrderPayment, PaymentMethod } from '../order/entities/order-payment.entity';
import { CouponStatsDto } from './dto/coupon-stats.dto';
import { CouponChartDataDto } from './dto/coupon-chart-data.dto';
import { CouponTransactionHistoryDto } from './dto/coupon-transaction-history.dto';
import { InstrumentScopeService } from '../partner-instruments/instrument-scope.service';
import {
  InstrumentType,
  PARTNER_INSTRUMENT_CONSUMED_EVENT,
} from '../partner-instruments/enums';
import { InstrumentScopeDto } from '../partner-instruments/dto/instrument-scope.dto';
import { PartnerRequestContext } from '../partner-instruments/instrument-scope.service';
import { markReplayed } from '../partner-instruments/replay';
import { FeatureFlagsService } from '../../common/feature-flags/feature-flags.service';

@Injectable()
export class CouponService {
  constructor(
    @InjectRepository(Coupon)
    private readonly couponRepository: Repository<Coupon>,
    @InjectRepository(MarketingCampaign)
    private readonly campaignRepository: Repository<MarketingCampaign>,
    @InjectRepository(Business)
    private readonly businessRepository: Repository<Business>,
    @InjectRepository(BrandingAssociation)
    private readonly brandingRepository: Repository<BrandingAssociation>,
    @InjectRepository(RedemptionLog)
    private readonly redemptionLogRepository: Repository<RedemptionLog>,
    @InjectRepository(ShippingAddress)
    private readonly addressRepository: Repository<ShippingAddress>,
    @InjectRepository(SavedCoupon)
    private readonly savedCouponRepository: Repository<SavedCoupon>,
    @InjectRepository(CouponProduct)
    private readonly couponProductRepository: Repository<CouponProduct>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(OrderPayment)
    private readonly orderPaymentRepository: Repository<OrderPayment>,
    private readonly paymentProviderService: PaymentProviderService,
    private readonly paymentOrchestrator: PaymentOrchestratorService,
    private readonly dataSource: DataSource,
    @Inject(forwardRef(() => CapabilityService))
    private readonly capabilityService: CapabilityService,
    private readonly quotaLockService: QuotaLockService,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
    @Optional()
    private readonly instrumentScopeService?: InstrumentScopeService,
    @Optional()
    private readonly featureFlags?: FeatureFlagsService,
  ) {}

  private readonly logger = new Logger(CouponService.name);

  /**
   * Legacy coupon products stored a reloadable balance in `coupon.metadata`.
   * Phase 4b retires new purchases of that shape; balance instruments must be
   * issued as vouchers (or money-engine wallets) instead.
   */
  private assertLegacyCouponProductsDisabled(): void {
    if (this.featureFlags?.isLedgerConsolidationEnabled()) {
      throw new BadRequestException(
        'Coupon products are retired. Use vouchers for balance-based instruments.',
      );
    }
  }

  async create(dto: CreateCouponDto, creator?: User): Promise<Coupon> {
    const moderationSafeDto = stripModerationFields({
      ...dto,
    } as Record<string, any>) as CreateCouponDto;
    const {
      title,
      description,
      code,
      sourceType,
      discountValue,
      discountType,
      usageLimit,
      perUserLimit,
      startDate,
      expiresAt,
      campaignId,
      businessId,
      brandingBusinessId,
      status,
      backgroundImageUrl,
      individualUseOnly,
      minSpend,
      maxSpend,
      allowedEmails,
    } = moderationSafeDto;

    if (
      sourceType === CouponSourceType.PLATFORM &&
      creator &&
      creator.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException(
        'Only platform admins can create platform coupons.',
      );
    }

    // Validate Business and Capability
    let business: Business | null = null;
    if (businessId) {
      business = await this.businessRepository.findOne({
        where: { id: businessId },
        relations: ['user'],
      });
      if (!business) throw new NotFoundException('Business not found');

      if (
        sourceType === CouponSourceType.BUSINESS &&
        creator &&
        creator.role !== UserRole.ADMIN &&
        business.user.id !== creator.id
      ) {
        throw new ForbiddenException(
          'You can only create coupons for a business that you own.',
        );
      }

      if (sourceType === CouponSourceType.BUSINESS) {
        await this.capabilityService.checkPermission(
          business.user.id,
          ActionType.CREATE_COUPON_TEMPLATE,
        );
      }
    }

    // Validate Campaign
    let campaign: MarketingCampaign | null = null;
    if (campaignId) {
      campaign = await this.campaignRepository.findOne({
        where: { id: campaignId },
      });
      if (!campaign) throw new NotFoundException('Campaign not found');
    }

    const coupon = this.couponRepository.create({
      title,
      description,
      code,
      sourceType,
      discountValue,
      discountType,
      usageLimit: usageLimit || 0,
      perUserLimit: perUserLimit || 1,
      startDate: startDate || campaign?.startDate || null,
      expiresAt: expiresAt || campaign?.endDate || null,
      status:
        status ??
        (sourceType === CouponSourceType.BUSINESS
          ? CouponStatus.ACTIVE
          : CouponStatus.DRAFT),
      backgroundImageUrl: backgroundImageUrl ?? null,
      individualUseOnly: individualUseOnly ?? false,
      minSpend: minSpend ?? null,
      maxSpend: maxSpend ?? null,
      allowedEmails: allowedEmails ?? null,
      campaign,
      business,
      // Platform coupons and admin-authored coupons are immediately usable.
      // Business-authored coupons need admin approval before shoppers see them.
      approvalStatus:
        sourceType === CouponSourceType.PLATFORM ||
        creator?.role === UserRole.ADMIN
          ? ApprovalStatus.APPROVED
          : ApprovalStatus.PENDING,
      adminDisabled: false,
    });

    const savedCoupon = await this.couponRepository.save(coupon);

    if (brandingBusinessId) {
      const brandingBusiness = await this.businessRepository.findOne({
        where: { id: brandingBusinessId },
      });
      if (brandingBusiness) {
        const branding = this.brandingRepository.create({
          coupon: savedCoupon,
          business: brandingBusiness,
        });
        await this.brandingRepository.save(branding);
      }
    }

    return savedCoupon;
  }

  async findAll(pagination: PaginationQueryDto): Promise<PageDto<Coupon>> {
    const { page, limit } = pagination;
    const skip = (page - 1) * limit;

    const queryBuilder = this.couponRepository
      .createQueryBuilder('coupon')
      .leftJoinAndSelect('coupon.campaign', 'campaign')
      .leftJoinAndSelect('coupon.business', 'business')
      .leftJoinAndSelect('coupon.branding', 'branding')
      .leftJoinAndSelect('branding.business', 'brandingBusiness')
      .where('coupon.approvalStatus = :approvalStatus', {
        approvalStatus: ApprovalStatus.APPROVED,
      })
      .andWhere('coupon.adminDisabled = false')
      .andWhere('coupon.status IN (:...statuses)', {
        statuses: [CouponStatus.ACTIVE, CouponStatus.SCHEDULED],
      })
      .orderBy('coupon.created_at', 'DESC')
      .skip(skip)
      .take(limit);

    this.quotaLockService.applyLockExclusion(queryBuilder, 'coupon', 'coupon');

    const [items, total] = await queryBuilder.getManyAndCount();

    const pageMetaDto = new PageMetaDto({
      itemCount: items.length,
      totalItems: total,
      pageOptionsDto: pagination as any,
    });

    return new PageDto(items, pageMetaDto);
  }

  // Pre-check only (no row lock): final usageLimit/perUserLimit enforcement
  // happens atomically inside redeem()/redeemForOrder() under
  // SELECT ... FOR UPDATE. Never treat this as a reservation.
  async validateCoupon(
    code: string,
    user: User,
    existingCouponCode?: string,
    subtotal?: number,
  ): Promise<Coupon & { discountAmount: number | null }> {
    const coupon = await this.couponRepository.findOne({
      where: { code },
      relations: [
        'campaign',
        'business',
        'business.user',
        'branding',
        'branding.business',
      ],
    });

    if (!coupon) throw new NotFoundException('Coupon not found');

    if (
      coupon.approvalStatus !== ApprovalStatus.APPROVED ||
      coupon.adminDisabled
    ) {
      throw new BadRequestException('Coupon is not available.');
    }

    if (existingCouponCode && existingCouponCode !== code) {
      const label = coupon.individualUseOnly ? 'individual-use coupon' : 'coupon';
      throw new BadRequestException(`This ${label} cannot be combined with other coupons.`);
    }

    if (
      coupon.status === CouponStatus.DISABLED ||
      coupon.status === CouponStatus.ARCHIVED ||
      coupon.status === CouponStatus.EXPIRED
    ) {
      throw new BadRequestException('Coupon is not active.');
    }
    if (coupon.status === CouponStatus.DRAFT) {
      throw new BadRequestException('Coupon is not yet active.');
    }

    const userEmail = (user?.email || '').trim().toLowerCase();
    const allowedEmails = Array.isArray(coupon.allowedEmails)
      ? coupon.allowedEmails
          .map((email) => String(email || '').trim().toLowerCase())
          .filter(Boolean)
      : [];
    if (allowedEmails.length > 0 && !allowedEmails.includes(userEmail)) {
      throw new BadRequestException(
        'This coupon is not available for your account.',
      );
    }

    if (typeof subtotal === 'number' && Number.isFinite(subtotal)) {
      if (
        coupon.minSpend != null &&
        subtotal < Number(coupon.minSpend)
      ) {
        throw new BadRequestException(
          `This coupon requires a minimum order spend of £${Number(coupon.minSpend).toFixed(2)}.`,
        );
      }
      if (
        coupon.maxSpend != null &&
        subtotal > Number(coupon.maxSpend)
      ) {
        throw new BadRequestException(
          `This coupon is only valid for orders up to £${Number(coupon.maxSpend).toFixed(2)}.`,
        );
      }
    }

    const now = new Date();
    if (coupon.expiresAt && now > coupon.expiresAt)
      throw new BadRequestException('Coupon has expired.');
    if (coupon.campaign) {
      if (coupon.campaign.endDate && now > coupon.campaign.endDate)
        throw new BadRequestException('Campaign has ended.');
      if (coupon.campaign.startDate && now < coupon.campaign.startDate)
        throw new BadRequestException('Campaign has not started yet.');
      if (coupon.campaign.status !== MarketingCampaignStatus.ACTIVE)
        throw new BadRequestException('Campaign is not active.');

      if (
        coupon.campaign.type === MarketingCampaignType.HYPERLOCAL &&
        coupon.campaign.targetPostalCodes?.length > 0
      ) {
        const userAddress = await this.addressRepository.findOne({
          where: { user: { id: user.id }, isMain: true },
        });
        if (!userAddress || !userAddress.postalCode) {
          throw new BadRequestException(
            'A valid shipping address with postal code is required for this hyperlocal offer.',
          );
        }

        const normalizedUserCode = userAddress.postalCode
          .toUpperCase()
          .replace(/\s/g, '');
        const isMatch = coupon.campaign.targetPostalCodes.some((target) => {
          const normalizedTarget = target.toUpperCase().replace(/\s/g, '');
          return normalizedUserCode.startsWith(normalizedTarget);
        });

        if (!isMatch)
          throw new BadRequestException(
            'This coupon is not available in your area.',
          );
      }
    }

    if (coupon.usageLimit > 0) {
      const totalRedemptions = await this.redemptionLogRepository.count({
        where: { coupon: { id: coupon.id }, status: RedemptionStatus.REDEEMED },
      });
      if (totalRedemptions >= coupon.usageLimit)
        throw new BadRequestException('Coupon usage limit reached.');
    }

    const userRedemptions = await this.redemptionLogRepository.count({
      where: {
        coupon: { id: coupon.id },
        user: { id: user.id },
        status: RedemptionStatus.REDEEMED,
      },
    });
    if (userRedemptions >= coupon.perUserLimit) {
      throw new BadRequestException(
        'You have already used this coupon the maximum number of times.',
      );
    }

    if (coupon.sourceType === CouponSourceType.BUSINESS && coupon.business) {
      if (coupon.business.status !== BusinessStatus.PUBLISHED) {
        throw new BadRequestException(
          `Business "${coupon.business.businessName}" is not currently active. Coupon cannot be used.`,
        );
      }
      if (!coupon.business.user || !coupon.business.user.isActive) {
        throw new BadRequestException(
          `The owner of business "${coupon.business.businessName}" is not currently active. Coupon cannot be used.`,
        );
      }

      try {
        await this.capabilityService.checkPermission(
          coupon.business.user.id,
          ActionType.CREATE_COUPON_TEMPLATE,
        );
      } catch (_e) {
        throw new BadRequestException(
          'The business providing this coupon does not have an active tier allowing coupon distribution.',
        );
      }
    }

    // The storefront uses this response to render the discount line before
    // checkout. Compute the amount server-side so the client never has to
    // re-implement coupon maths (and can pass the cart subtotal, if known).
    const validated = coupon as Coupon & { discountAmount: number | null };
    const cartSubtotal = Number(subtotal);
    validated.discountAmount =
      Number.isFinite(cartSubtotal) && cartSubtotal > 0
        ? computeCouponDiscount({
            base: cartSubtotal,
            discountType: coupon.discountType,
            discountValue: Number(coupon.discountValue) || 0,
            maxDiscount: (coupon as any).maxDiscount,
          })
        : null;

    return validated;
  }

  /**
   * Lock the coupon row without joins, then load its (nullable) relations in a
   * separate read. Postgres cannot apply `FOR UPDATE` to the nullable side of
   * an outer join, which `relations: [...]` + `pessimistic_write` produces.
   */
  private async lockAndLoadCoupon(
    couponRepo: Repository<Coupon>,
    code: string,
  ): Promise<Coupon | null> {
    const locked = await couponRepo.findOne({
      where: { code },
      lock: { mode: 'pessimistic_write' },
    });
    if (!locked) return null;
    return (
      (await couponRepo.findOne({
        where: { id: locked.id },
        relations: ['campaign', 'business', 'business.user'],
      })) ?? locked
    );
  }

  private async assertCouponEligibleForRedemption(
    coupon: Coupon,
    user: User,
    logRepo: Repository<RedemptionLog>,
  ): Promise<void> {
    if (
      coupon.approvalStatus !== ApprovalStatus.APPROVED ||
      coupon.adminDisabled
    ) {
      throw new BadRequestException('Coupon is not available.');
    }

    if (coupon.sourceType === CouponSourceType.BUSINESS && coupon.business) {
      if (coupon.business.status !== BusinessStatus.PUBLISHED) {
        throw new BadRequestException(
          `Business "${coupon.business.businessName}" is not currently active. Coupon cannot be redeemed.`,
        );
      }
      if (!coupon.business.user || !coupon.business.user.isActive) {
        throw new BadRequestException(
          `The owner of business "${coupon.business.businessName}" is not currently active. Coupon cannot be redeemed.`,
        );
      }
    }

    const redeemedUserEmail = (user?.email || '').trim().toLowerCase();
    const allowedEmails = Array.isArray(coupon.allowedEmails)
      ? coupon.allowedEmails
          .map((email) => String(email || '').trim().toLowerCase())
          .filter(Boolean)
      : [];
    if (
      allowedEmails.length > 0 &&
      !allowedEmails.includes(redeemedUserEmail)
    ) {
      throw new BadRequestException(
        'This coupon is not available for your account.',
      );
    }

    const now = new Date();
    if (
      coupon.status !== CouponStatus.ACTIVE &&
      coupon.status !== CouponStatus.SCHEDULED
    ) {
      throw new BadRequestException('Coupon is not active.');
    }
    if (coupon.expiresAt && now > coupon.expiresAt)
      throw new BadRequestException('Coupon has expired.');
    if (coupon.campaign) {
      if (coupon.campaign.status !== MarketingCampaignStatus.ACTIVE)
        throw new BadRequestException('Campaign is not active.');
      if (coupon.campaign.endDate && now > coupon.campaign.endDate)
        throw new BadRequestException('Campaign has ended.');
    }

    if (coupon.usageLimit > 0) {
      const totalRedemptions = await logRepo.count({
        where: {
          coupon: { id: coupon.id },
          status: RedemptionStatus.REDEEMED,
        },
      });
      if (totalRedemptions >= coupon.usageLimit)
        throw new BadRequestException('Coupon usage limit reached.');
    }

    const userRedemptions = await logRepo.count({
      where: {
        coupon: { id: coupon.id },
        user: { id: user.id },
        status: RedemptionStatus.REDEEMED,
      },
    });
    if (userRedemptions >= coupon.perUserLimit) {
      throw new BadRequestException(
        'You have already used this coupon the maximum number of times.',
      );
    }
  }

  async redeem(
    code: string,
    user: User,
    order?: Order,
    externalManager?: EntityManager,
  ): Promise<RedemptionLog> {
    let consumedCoupon: Coupon | null = null;
    const run = async (manager: EntityManager) => {
      const couponRepo = manager.getRepository(Coupon);
      const logRepo = manager.getRepository(RedemptionLog);

      if (order?.id) {
        const existingLog = await logRepo.findOne({
          where: {
            coupon: { code },
            orderId: order.id,
            status: RedemptionStatus.REDEEMED,
          },
        });
        if (existingLog) return existingLog;
      }

      const coupon = await this.lockAndLoadCoupon(couponRepo, code);

      if (!coupon) throw new NotFoundException('Coupon not found');

      await this.assertCouponEligibleForRedemption(coupon, user, logRepo);
      consumedCoupon = coupon;

      const redemptionLog = logRepo.create({
        coupon,
        user,
        orderId: order?.id || null,
        status: RedemptionStatus.REDEEMED,
      });
      return await logRepo.save(redemptionLog);
    };

    const log = externalManager
      ? await run(externalManager)
      : await this.dataSource.transaction(run);

    if (consumedCoupon?.issuanceId) {
      this.eventEmitter?.emit(PARTNER_INSTRUMENT_CONSUMED_EVENT, {
        issuanceId: consumedCoupon.issuanceId,
        code: consumedCoupon.code,
        instrumentType: InstrumentType.COUPON,
        instrumentId: consumedCoupon.id,
        amount: Number(consumedCoupon.discountValue),
        note: 'coupon_redeemed',
      });
    }

    return log;
  }

  async findCouponByCode(code: string): Promise<Coupon> {
    const coupon = await this.couponRepository.findOne({
      where: {
        code,
        approvalStatus: ApprovalStatus.APPROVED,
        adminDisabled: false,
      },
      relations: ['campaign', 'business', 'business.user'],
    });
    if (!coupon) throw new NotFoundException('Coupon not found');

    if (coupon.sourceType === CouponSourceType.BUSINESS && coupon.business) {
      if (
        coupon.business.status !== BusinessStatus.PUBLISHED ||
        coupon.business.user?.isActive === false ||
        coupon.business.user?.centralDeletedAt
      ) {
        throw new NotFoundException('Coupon not found');
      }
    }

    return coupon;
  }

  async redeemForOrder(
    payload: {
      code: string;
      amount?: number;
      eligibleSubtotal?: number;
      appliedAmount?: number;
      issuanceId?: string | null;
      metadata?: Record<string, any>;
    },
    order: Order,
    manager?: any,
  ): Promise<void> {
    const user = order.user;
    if (manager) {
      const couponRepo = manager.getRepository(Coupon);
      const logRepo = manager.getRepository(RedemptionLog);

      if (order?.id) {
        const existingLog = await logRepo.findOne({
          where: {
            coupon: { code: payload.code },
            orderId: order.id,
            status: RedemptionStatus.REDEEMED,
          },
        });
        if (existingLog) return;
      }

      const coupon = await this.lockAndLoadCoupon(couponRepo, payload.code);
      if (!coupon) throw new NotFoundException('Coupon not found');

      await this.assertCouponEligibleForRedemption(coupon, user, logRepo);

      const log = logRepo.create({
        coupon,
        user,
        orderId: order?.id || null,
        status: RedemptionStatus.REDEEMED,
        issuanceId: payload.issuanceId ?? coupon.issuanceId ?? null,
        eligibleSubtotal:
          payload.eligibleSubtotal !== undefined
            ? roundMoney(payload.eligibleSubtotal)
            : null,
        appliedAmount:
          payload.appliedAmount !== undefined
            ? roundMoney(payload.appliedAmount)
            : null,
        metadata: payload.metadata ?? null,
      });
      await logRepo.save(log);
    } else {
      await this.redeem(payload.code, user, order);
    }
  }

  private async getOwnerBusinessIds(userId: string): Promise<string[]> {
    const businesses = await this.businessRepository.find({
      where: { user: { id: userId } },
    });
    return businesses.map((b) => b.id);
  }

  async getSummaryStatistics(ownerId: string): Promise<{
    totalSold: number;
    totalRedeemed: number;
    outstandingLiability: number;
  }> {
    const stats = await this.getOwnerStats(ownerId);
    return {
      totalSold: stats.totalSold,
      totalRedeemed: stats.totalRedeemed,
      outstandingLiability: stats.outstandingLiability,
    };
  }

  async getOwnerStats(userId: string): Promise<CouponStatsDto> {
    const businessIds = await this.getOwnerBusinessIds(userId);
    if (businessIds.length === 0) {
      return {
        totalSold: 0,
        totalRedeemed: 0,
        outstandingLiability: 0,
        activeCoupons: 0,
      };
    }

    const activeCoupons = await this.couponRepository.count({
      where: {
        business: { id: In(businessIds) },
        status: CouponStatus.ACTIVE,
      },
    });

    const { rawTotalRedeemed } = await this.redemptionLogRepository
      .createQueryBuilder('log')
      .innerJoin('log.coupon', 'coupon')
      .where('coupon.businessId IN (:...businessIds)', { businessIds })
      .andWhere('log.status = :status', { status: RedemptionStatus.REDEEMED })
      .select('SUM(coupon.discountValue) / 100.0', 'rawTotalRedeemed')
      .getRawOne();

    const totalRedeemed = Number(rawTotalRedeemed || 0);

    const { rawTotalSold } = await this.couponRepository
      .createQueryBuilder('coupon')
      .where('coupon.businessId IN (:...businessIds)', { businessIds })
      .andWhere('coupon.status != :draft', { draft: CouponStatus.DRAFT })
      .select('SUM(coupon.discountValue) / 100.0', 'rawTotalSold')
      .getRawOne();

    const totalSold = Number(rawTotalSold || 0);
    const outstandingLiability = Math.max(0, totalSold - totalRedeemed);

    return {
      totalSold,
      totalRedeemed,
      outstandingLiability,
      activeCoupons,
    };
  }

  async getSalesVsRedemptionsChartData(
    userId: string,
  ): Promise<CouponChartDataDto> {
    const businessIds = await this.getOwnerBusinessIds(userId);
    if (businessIds.length === 0) {
      return { data: [] };
    }

    const [redemptionRows, salesRows] = await Promise.all([
      this.redemptionLogRepository
        .createQueryBuilder('log')
        .innerJoin('log.coupon', 'coupon')
        .where('coupon.businessId IN (:...businessIds)', { businessIds })
        .andWhere('log.status = :status', { status: RedemptionStatus.REDEEMED })
        .select('SUBSTRING(CAST(log.timestamp AS VARCHAR), 1, 7)', 'month')
        .addSelect('COUNT(log.id)', 'redemptions')
        .groupBy('SUBSTRING(CAST(log.timestamp AS VARCHAR), 1, 7)')
        .orderBy('month', 'ASC')
        .getRawMany(),
      this.couponRepository
        .createQueryBuilder('coupon')
        .where('coupon.businessId IN (:...businessIds)', { businessIds })
        .andWhere('coupon.status != :draft', { draft: CouponStatus.DRAFT })
        .select('SUBSTRING(CAST(coupon.created_at AS VARCHAR), 1, 7)', 'month')
        .addSelect('COUNT(coupon.id)', 'sales')
        .groupBy('SUBSTRING(CAST(coupon.created_at AS VARCHAR), 1, 7)')
        .orderBy('month', 'ASC')
        .getRawMany(),
    ]);

    const months = Array.from(
      new Set([
        ...redemptionRows.map((row) => row.month),
        ...salesRows.map((row) => row.month),
      ]),
    ).sort();

    const data = months.map((month) => ({
      month,
      sales: Number(
        salesRows.find((row) => row.month === month)?.sales ?? 0,
      ),
      redemptions: Number(
        redemptionRows.find((row) => row.month === month)?.redemptions ?? 0,
      ),
    }));

    return { data };
  }

  async getTransactionHistoryForOwner(
    userId: string,
    startDate?: string,
    endDate?: string,
  ): Promise<CouponTransactionHistoryDto[]> {
    const businessIds = await this.getOwnerBusinessIds(userId);
    if (businessIds.length === 0) {
      return [];
    }

    const query = this.redemptionLogRepository
      .createQueryBuilder('log')
      .innerJoinAndSelect('log.coupon', 'coupon')
      .leftJoinAndSelect('log.user', 'user')
      .where('coupon.businessId IN (:...businessIds)', { businessIds })
      .orderBy('log.timestamp', 'DESC');

    if (startDate) {
      query.andWhere('log.timestamp >= :startDate', {
        startDate: new Date(startDate),
      });
    }
    if (endDate) {
      const inclusiveEnd = new Date(endDate);
      if (!Number.isNaN(inclusiveEnd.getTime()) && !endDate.includes('T')) {
        inclusiveEnd.setHours(23, 59, 59, 999);
      }
      query.andWhere('log.timestamp <= :endDate', {
        endDate: inclusiveEnd,
      });
    }

    const logs = await query.getMany();

    return logs.map((log) => ({
      id: log.id,
      type: TransactionType.REDEMPTION,
      amount: Number(log.coupon?.discountValue || 0),
      createdAt: log.timestamp,
      customerName: log.user
        ? `${log.user.firstName || ''} ${log.user.lastName || ''}`.trim() ||
          log.user.fullName ||
          'N/A'
        : 'N/A',
      customerEmail: log.user?.email || 'N/A',
      couponCode: log.coupon?.code || '',
    }));
  }

  async countForUser(userId: string): Promise<number> {
    return this.couponRepository.count({
      where: { business: { user: { id: userId } } },
      relations: ['business', 'business.user'],
    });
  }

  // ==== Consumer endpoints for saved coupons ====

  async saveCoupon(code: string, user: User): Promise<SavedCoupon> {
    const coupon = await this.couponRepository.findOne({ where: { code } });
    if (!coupon) throw new NotFoundException('Coupon not found');

    const existing = await this.savedCouponRepository.findOne({
      where: { user: { id: user.id }, coupon: { id: coupon.id } },
    });

    if (existing) {
      throw new BadRequestException('Coupon is already saved');
    }

    const savedCoupon = this.savedCouponRepository.create({
      user,
      coupon,
    });

    return await this.savedCouponRepository.save(savedCoupon);
  }

  async removeSavedCoupon(code: string, user: User): Promise<void> {
    const coupon = await this.couponRepository.findOne({ where: { code } });
    if (!coupon) throw new NotFoundException('Coupon not found');

    const savedCoupon = await this.savedCouponRepository.findOne({
      where: { user: { id: user.id }, coupon: { id: coupon.id } },
    });

    if (!savedCoupon) {
      throw new NotFoundException('Coupon was not saved');
    }

    await this.savedCouponRepository.remove(savedCoupon);
  }

  async getSavedCoupons(user: User): Promise<SavedCoupon[]> {
    const savedCoupons = await this.savedCouponRepository.find({
      where: { user: { id: user.id } },
      relations: ['coupon', 'coupon.campaign', 'coupon.business'],
      order: { savedAt: 'DESC' },
    });

    // Delisted or unapproved coupons must disappear from the customer's saved
    // list as well as from the public catalogue.
    return savedCoupons.filter(
      (saved) =>
        saved.coupon &&
        saved.coupon.approvalStatus === ApprovalStatus.APPROVED &&
        !saved.coupon.adminDisabled,
    );
  }

  async findProductById(id: string): Promise<Coupon> {
    const coupon = await this.couponRepository.findOne({
      where: {
        id,
        approvalStatus: ApprovalStatus.APPROVED,
        adminDisabled: false,
      },
      relations: ['business', 'campaign'],
    });

    if (!coupon) {
      throw new NotFoundException('Coupon not found.');
    }

    return coupon;
  }

  async findAllForUser(
    user: User,
    pagination: PaginationQueryDto,
  ): Promise<PageDto<Coupon>> {
    const { page, limit } = pagination;
    const skip = (page - 1) * limit;

    const [items, total] = await this.couponRepository.findAndCount({
      where: { business: { user: { id: user.id } } },
      skip,
      take: limit,
      relations: ['campaign', 'business', 'branding', 'branding.business'],
      order: { created_at: 'DESC' },
    });

    const annotated = await this.quotaLockService.annotateRows(
      user.id,
      ['coupon'],
      items,
    );

    const pageMetaDto = new PageMetaDto({
      itemCount: items.length,
      totalItems: total,
      pageOptionsDto: pagination as any,
    });

    return new PageDto(annotated, pageMetaDto);
  }

  async findOneForUser(id: string, user: User): Promise<Coupon> {
    const coupon = await this.couponRepository.findOne({
      where: { id },
      relations: ['business', 'business.user', 'campaign', 'branding'],
    });
    if (!coupon) {
      throw new NotFoundException(`Coupon with ID ${id} not found.`);
    }
    if (
      user.role !== UserRole.ADMIN &&
      coupon.business?.user?.id !== user.id
    ) {
      throw new ForbiddenException(
        'You are not authorized to view this coupon.',
      );
    }
    const annotated = await this.quotaLockService.annotateRows(
      user.id,
      ['coupon'],
      [coupon],
    );
    return annotated[0];
  }

  async updateForUser(
    id: string,
    dto: UpdateCouponDto,
    user: User,
  ): Promise<Coupon> {
    const coupon = await this.findOneForUser(id, user);

    const {
      businessId,
      campaignId,
      brandingBusinessId,
      sourceType,
      ...rest
    } = dto;

    Object.assign(coupon, stripModerationFields(rest as Record<string, any>));

    if (
      user.role !== UserRole.ADMIN &&
      coupon.approvalStatus === ApprovalStatus.REJECTED
    ) {
      resubmitForApproval(coupon);
    }

    if (businessId) {
      const business = await this.businessRepository.findOne({
        where: { id: businessId },
        relations: ['user'],
      });
      if (!business) {
        throw new NotFoundException('Business not found');
      }
      if (user.role !== UserRole.ADMIN && business.user?.id !== user.id) {
        throw new ForbiddenException(
          'You can only update coupons for a business that you own.',
        );
      }
      coupon.business = business;
    }

    if (campaignId) {
      const campaign = await this.campaignRepository.findOne({
        where: { id: campaignId },
      });
      if (!campaign) {
        throw new NotFoundException('Campaign not found');
      }
      coupon.campaign = campaign;
    }

    return this.couponRepository.save(coupon);
  }

  async updateStatusForUser(
    id: string,
    status: CouponStatus,
    user: User,
  ): Promise<Coupon> {
    const coupon = await this.findOneForUser(id, user);
    coupon.status = status;
    if (
      user.role !== UserRole.ADMIN &&
      coupon.approvalStatus === ApprovalStatus.REJECTED
    ) {
      resubmitForApproval(coupon);
    }
    return this.couponRepository.save(coupon);
  }

  async removeForUser(id: string, user: User): Promise<void> {
    const coupon = await this.findOneForUser(id, user);
    await this.couponRepository.softRemove(coupon);
    await this.capabilityService.recomputeQuotaLocks(user.id);
  }

  async redeemManual(
    code: string,
    requester: { id: string; role?: string },
  ): Promise<{ success: boolean; message: string; coupon: Coupon }> {
    const coupon = await this.couponRepository.findOne({
      where: { code },
      relations: ['business', 'business.user'],
    });
    if (!coupon) {
      throw new NotFoundException(`Coupon with code ${code} not found.`);
    }

    if (
      coupon.approvalStatus !== ApprovalStatus.APPROVED ||
      coupon.adminDisabled
    ) {
      throw new BadRequestException('Coupon is not available.');
    }

    // Authorization: only the issuing merchant or a platform admin may
    // manually redeem a coupon. Coupons are otherwise bearer tokens usable
    // by shoppers, but merchants must not be able to burn others' coupons.
    const isAdmin = requester.role === UserRole.ADMIN;
    const ownerId = (coupon.business as any)?.user?.id;
    const isOwner = !!ownerId && ownerId === requester.id;
    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'You are not authorized to redeem this coupon.',
      );
    }

    // Route through the locked transactional path so usageLimit/perUserLimit
    // are enforced atomically under SELECT ... FOR UPDATE (see redeem()).
    const user = { id: requester.id } as User;
    const log = await this.redeem(code, user);
    void log;
    return {
      success: true,
      message: `Coupon ${code} redeemed successfully.`,
      coupon,
    };
  }

  // --- System Integration Methods ---

  /**
   * Create a single-use coupon on behalf of an ecosystem partner (e.g. MCOM
   * Rewards issuing a coupon-type reward). Mirrors the gift card / voucher
   * partner integration: the caller supplies a value and an optional shared
   * `code`. Platform-sourced, so no business capability check is required.
   * Called over the zero-hop service mesh — the caller is authenticated by an
   * RS256 service token, never a shared secret.
   *
   * Idempotent on `code`: re-delivering the same code returns the existing
   * coupon instead of failing on the unique constraint.
   */
  async createPartnerCoupon(payload: {
    amount: number;
    recipientEmail?: string;
    recipientName?: string;
    message?: string;
    businessName?: string;
    code?: string;
    expiresAt?: string | Date;
    usageLimit?: number;
    perUserLimit?: number;
    issuanceId?: string;
    templateId?: string;
    businessId?: string;
    scope?: InstrumentScopeDto;
    metadata?: Record<string, any>;
    context?: PartnerRequestContext;
  }): Promise<Coupon> {
    const amount = roundMoney(Number(payload.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Coupon amount must be a positive number.');
    }
    const sourceApp = 'mcom-rewards';
    const issuanceId = payload.issuanceId ?? null;

    if (issuanceId) {
      const existing = await this.couponRepository.findOne({
        where: { sourceApp, issuanceId },
      });
      if (existing) return markReplayed(existing);
    }

    const providedCode = (payload.code || '').trim();
    if (providedCode) {
      const existing = await this.couponRepository.findOne({
        where: { code: providedCode },
      });
      if (existing) {
        if (issuanceId && existing.issuanceId !== issuanceId) {
          throw new ConflictException(
            'CODE_ALREADY_USED: this code belongs to a different issuance.',
          );
        }
        return markReplayed(existing);
      }
    }

    let template: Coupon | null = null;
    if (payload.templateId) {
      template = await this.couponRepository.findOne({
        where: { id: payload.templateId },
        relations: ['business', 'business.user'],
      });
      if (!template) throw new NotFoundException('Coupon template not found.');
      if (template.status === CouponStatus.ARCHIVED) {
        throw new UnprocessableEntityException('TEMPLATE_INACTIVE');
      }
    }

    let business: Business | null = template?.business ?? null;
    if (payload.businessId) {
      business = await this.businessRepository.findOne({
        where: { id: payload.businessId },
        relations: ['user'],
      });
      if (!business) throw new NotFoundException('Business not found.');
    }

    if (
      template?.business?.id &&
      business?.id &&
      template.business.id !== business.id
    ) {
      throw new ForbiddenException(
        'TEMPLATE_NOT_OWNED: the coupon template is not owned by the bound business.',
      );
    }

    const code = (
      providedCode || `MC${crypto.randomBytes(6).toString('hex').toUpperCase()}`
    ).slice(0, 20);

    const expiresAt = payload.expiresAt
      ? new Date(payload.expiresAt)
      : (template?.expiresAt ?? null) ||
        new Date(new Date().setFullYear(new Date().getFullYear() + 1));

    const coupon = this.couponRepository.create({
      code,
      title:
        payload.message ||
        template?.title ||
        `Reward from ${payload.businessName || business?.businessName || 'MCOM Rewards'}`,
      description:
        payload.message ||
        template?.description ||
        `Reward coupon from ${payload.businessName || business?.businessName || 'MCOM Rewards'}`,
      sourceType:
        template?.sourceType ??
        (business ? CouponSourceType.BUSINESS : CouponSourceType.PLATFORM),
      discountType: template?.discountType ?? DiscountType.FIXED,
      discountValue: amount,
      usageLimit: payload.usageLimit ?? template?.usageLimit ?? 1,
      perUserLimit: payload.perUserLimit ?? template?.perUserLimit ?? 1,
      startDate: template?.startDate ?? new Date(),
      expiresAt,
      status: template?.status ?? CouponStatus.ACTIVE,
      // Issued coupons are already-approved entitlements, not templates.
      approvalStatus: ApprovalStatus.APPROVED,
      adminDisabled: false,
      business: business ?? undefined,
      issuanceId,
      sourceApp: issuanceId ? sourceApp : null,
      metadata: {
        ...(payload.metadata ?? {}),
        recipientEmail: payload.recipientEmail ?? null,
        recipientName: payload.recipientName ?? null,
        businessName: payload.businessName ?? business?.businessName ?? null,
        templateId: template?.id ?? null,
      },
    });

    let savedCoupon: Coupon;
    try {
      savedCoupon = await this.couponRepository.save(coupon);
    } catch (err: any) {
      if (err?.code === '23505') {
        const existing = issuanceId
          ? await this.couponRepository.findOne({
              where: { sourceApp, issuanceId },
            })
          : await this.couponRepository.findOne({ where: { code } });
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

    if (
      this.instrumentScopeService &&
      payload.context?.scopeEnabled !== false &&
      (payload.scope || business || template?.scopeConfig)
    ) {
      await this.instrumentScopeService.saveScope({
        instrumentType: InstrumentType.COUPON,
        instrumentId: savedCoupon.id,
        businessId: business?.id ?? null,
        scope: payload.scope,
        context: payload.context,
        templateScope: (template?.scopeConfig as any) ?? null,
        tenantBusinessId: business?.id ?? null,
      });
    }

    return savedCoupon;
  }
  // ─── Customer coupon-product purchases (MCOM Pay) ─────────────────────────

  private normalizeCouponPaymentMethod(method: string): PaymentMethod {
    const normalized = (method || '').toLowerCase();
    if (normalized === 'stripe') return PaymentMethod.STRIPE;
    if (normalized === 'paypal') return PaymentMethod.PAYPAL;
    if (normalized === 'mcom_wallet' || normalized === 'wallet') {
      return PaymentMethod.MCOM_WALLET;
    }
    throw new BadRequestException('Invalid payment provider specified.');
  }

  private validateReloadAmountLimit(
    product: CouponProduct,
    amount: number,
  ): void {
    if (
      product.maxReloadAmount !== null &&
      product.maxReloadAmount !== undefined &&
      amount > Number(product.maxReloadAmount)
    ) {
      throw new BadRequestException(
        `Maximum reload amount is £${Number(product.maxReloadAmount).toFixed(2)}.`,
      );
    }
  }

  private validateCouponProductAmount(
    product: CouponProduct,
    amount: number,
  ): void {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Enter a valid coupon amount.');
    }
    const fixed = (product.fixedAmounts ?? []).map(Number);
    const matchesFixed = fixed.some((value) => Math.abs(value - amount) < 0.01);
    if (matchesFixed) return;
    if (!product.allowCustomAmount) {
      throw new BadRequestException(
        `Choose one of the available amounts: ${fixed.join(', ')}.`,
      );
    }
    const min = Number(product.minCustomAmount ?? 0);
    const max = Number(product.maxCustomAmount ?? Number.MAX_SAFE_INTEGER);
    if (amount < min || amount > max) {
      throw new BadRequestException(
        `Amount must be between £${min.toFixed(2)} and £${max.toFixed(2)}.`,
      );
    }
  }

  private async getCentralUserId(userId: string): Promise<string> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user?.centralUserId) {
      throw new BadRequestException(
        'MCOM Wallet is not linked for this account. Please re-authenticate via SSO.',
      );
    }
    return user.centralUserId;
  }

  async initiateCouponPurchase(
    dto: {
      couponProductId: string;
      amount: number;
      paymentMethod: string;
      returnUrl?: string;
      cancelUrl?: string;
    },
    userId: string,
  ) {
    this.assertLegacyCouponProductsDisabled();
    const product = await this.couponProductRepository.findOne({
      where: { id: dto.couponProductId, isEnabled: true },
      relations: ['user'],
    });
    if (!product) {
      throw new NotFoundException('Coupon product not found or inactive.');
    }
    if (!product.user?.isActive) {
      throw new BadRequestException(
        'This coupon is not currently available for purchase.',
      );
    }
    const amount = Number(dto.amount);
    this.validateCouponProductAmount(product, amount);
    const method = this.normalizeCouponPaymentMethod(dto.paymentMethod);
    const metadata = {
      reference: `coupon-purchase-${product.id}-${userId}`,
      userId,
      idempotencyKey: `coupon-${product.id}-${userId}-${crypto.randomUUID()}`,
      description: `MCOM Mall coupon purchase — ${product.name}`,
      intent: 'PURCHASE',
      splits: this.paymentProviderService.buildSellerSplits(amount, {
        userId: product.user.id,
        centralUserId: product.user.centralUserId,
        externalId: `user:${product.user.id}`,
      }),
      returnUrl: dto.returnUrl,
      cancelUrl: dto.cancelUrl,
      localContext: {
        purpose: 'COUPON',
        userId,
        purchaseDetails: {
          couponProductId: product.id,
          amount: dto.amount,
        },
      },
    };

    const centralUserId = await this.getCentralUserId(userId);
    const initiated = await this.paymentOrchestrator.initiate({
      rail: method,
      amount,
      currency: 'GBP',
      payer: { mallUserId: userId, centralUserId },
      metadata,
      reference: metadata.reference,
      idempotencyKey: metadata.idempotencyKey,
      walletIdempotencyKey: this.paymentProviderService.buildWalletKey(
        'coupon-hold',
        product.id,
        userId,
        metadata.idempotencyKey,
      ),
      walletHoldMetadata: {
        purpose: 'COUPON',
        productId: product.id,
        userId,
      },
      description: `MCOM Mall coupon purchase — ${product.name}`,
      intent: 'PURCHASE',
      splits: metadata.splits,
      walletMode: 'hold',
    });

    if (initiated.rail === 'mcom_wallet') {
      return {
        provider: method,
        transactionId: initiated.holdId,
        holdId: initiated.holdId,
        expiresAt: initiated.expiresAt,
        amount,
      };
    }
    if (initiated.rail === 'stripe') {
      return {
        provider: method,
        clientSecret: initiated.clientSecret,
        amount,
      };
    }
    return {
      provider: method,
      orderId: initiated.orderId,
      approvalUrl: initiated.approvalUrl,
      amount,
    };
  }

  private async verifyCouponPayment(
    method: PaymentMethod,
    transactionId: string,
    amount: number,
    userId?: string,
    reference?: string,
    walletOptions?: {
      intent?: 'PURCHASE';
      splits?: import('../payments/services/mcom-pay.service').McomPaySplit[];
      localContext?: Record<string, any>;
    },
  ): Promise<ConfirmPaymentResult> {
    if (!transactionId) {
      throw new BadRequestException('A payment reference is required.');
    }
    const centralUserId = userId
      ? await this.getCentralUserId(userId)
      : undefined;
    const result = await this.paymentOrchestrator.confirm({
      rail: method,
      reference: transactionId,
      amount,
      currency: 'GBP',
      payer: { mallUserId: userId, centralUserId },
      holdId:
        method === PaymentMethod.MCOM_WALLET ? transactionId : undefined,
      contextReference: reference,
      intent: walletOptions?.intent,
      splits: walletOptions?.splits,
      localContext: walletOptions?.localContext,
      idempotencyKey: this.paymentProviderService.buildWalletKey(
        'coupon-capture',
        transactionId,
      ),
    });
    if (!result.ok) {
      throw new BadRequestException(
        `Payment verification failed: ${result.reason}`,
      );
    }
    return result;
  }

  async verifyAndCompleteCouponPurchase(
    dto: {
      paymentProvider: string;
      transactionId: string;
      purchaseDetails: { couponProductId: string; amount: number };
    },
    userId: string,
  ): Promise<any> {
    this.assertLegacyCouponProductsDisabled();
    const method = this.normalizeCouponPaymentMethod(dto.paymentProvider);
    const amount = Number(dto.purchaseDetails?.amount);
    const productId = dto.purchaseDetails?.couponProductId;
    const product = await this.couponProductRepository.findOne({
      where: { id: productId, isEnabled: true },
      relations: ['user', 'user.businesses'],
    });
    if (!product) {
      throw new NotFoundException('Coupon product not found or inactive.');
    }
    this.validateCouponProductAmount(product, amount);
    const expectedSplits = this.paymentProviderService.buildSellerSplits(
      amount,
      {
        userId: product.user.id,
        centralUserId: product.user.centralUserId,
        externalId: `user:${product.user.id}`,
      },
    );
    const verification = await this.verifyCouponPayment(
      method,
      dto.transactionId,
      amount,
      userId,
      `coupon-purchase-${product.id}-${userId}`,
      {
        intent: 'PURCHASE',
        splits: expectedSplits,
        localContext: {
          purpose: 'COUPON',
          userId,
          purchaseDetails: { couponProductId: product.id, amount },
        },
      },
    );
    const paymentReference = verification.transactionId || dto.transactionId;
    const paidChargeId = verification.chargeId;
    const paidProviderRef = verification.providerRef;
    const paidFeeMinor = verification.feeMinor;
    const paidNetMinor = verification.netMinor;

    const existingPayment = await this.orderPaymentRepository.findOne({
      where: [
        { transactionId: paymentReference },
        ...(paidChargeId ? [{ mcomChargeId: paidChargeId }] : []),
      ],
    });
    if (existingPayment) {
      const existing = await this.findPurchasedCouponForBuyer(userId);
      if (existing) return this.toCustomerCoupon(existing);
    }

    const business = product.user?.businesses?.[0] ?? null;
    const expiresAt = product.expiryDays
      ? new Date(Date.now() + product.expiryDays * 24 * 60 * 60 * 1000)
      : null;

    try {
      return await this.dataSource.transaction(async (manager) => {
      const paymentRepo = manager.getRepository(OrderPayment);
      const orderRepo = manager.getRepository(Order);
      const couponRepo = manager.getRepository(Coupon);

      // Serialise browser confirmation and the MCOM Pay webhook for the same
      // user so one payment can only ever issue one coupon.
      await manager.findOne(User, {
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });
      const reusedPayment = await paymentRepo.findOne({
        where: [
          { transactionId: paymentReference },
          ...(paidChargeId ? [{ mcomChargeId: paidChargeId }] : []),
        ],
        relations: ['order'],
      });
      if (reusedPayment) {
        const existingCoupon = (reusedPayment as any).order?.id
          ? await couponRepo.findOne({
              where: { order: { id: (reusedPayment as any).order.id } },
            })
          : null;
        if (existingCoupon) return this.toCustomerCoupon(existingCoupon);
        throw new BadRequestException(
          'This payment has already been used for another purchase.',
        );
      }

      const payment = await paymentRepo.save(
        paymentRepo.create({
          user: { id: userId } as User,
          amount,
          currency: 'GBP',
          transactionId: paymentReference,
          paymentMethod: method,
          mcomChargeId: paidChargeId,
          providerRef: paidProviderRef,
          feeMinor: paidFeeMinor,
          netMinor: paidNetMinor,
          status: 'paid',
        }),
      );
      const order = await orderRepo.save(
        orderRepo.create({
          user: { id: userId } as User,
          total: amount,
          payment,
          status: OrderStatus.COMPLETED,
        }),
      );

      await this.paymentProviderService.allocateCharge(
        {
          mcomChargeId: paidChargeId || `wallet:${paymentReference}`,
          purpose: 'COUPON',
          entityType: 'order',
          entityId: order.id,
          userId,
          amountMinor: String(Math.round(Number(amount) * 100)),
          currency: 'GBP',
        },
        manager,
      );

      let code = this.generateCouponCode();
      for (let i = 0; i < 5; i++) {
        const clash = await couponRepo.findOne({ where: { code } });
        if (!clash) break;
        code = this.generateCouponCode();
      }

      const coupon = couponRepo.create({
        code,
        title: product.name,
        description: product.description,
        sourceType: CouponSourceType.BUSINESS,
        discountValue: amount,
        discountType: DiscountType.FIXED,
        usageLimit: 1,
        perUserLimit: 1,
        status: CouponStatus.ACTIVE,
        // Purchased coupons are customer entitlements, not merchant templates.
        approvalStatus: ApprovalStatus.APPROVED,
        adminDisabled: false,
        startDate: new Date(),
        expiresAt,
        business: business ?? undefined,
        order,
        metadata: {
          buyerId: userId,
          couponProductId: product.id,
          couponProductName: product.name,
          backgroundImage: product.backgroundImage ?? null,
          textColor: product.textColor ?? null,
          initialValue: amount,
          balance: amount,
        },
      });
      const saved = await couponRepo.save(coupon);
      return this.toCustomerCoupon(saved);
      });
    } catch (dbErr) {
      // Concurrent webhook/browser completion may have already issued the
      // coupon for this payment — return it instead of refunding.
      try {
        const existingPayment = await this.orderPaymentRepository.findOne({
          where: [
            { transactionId: paymentReference },
            ...(paidChargeId ? [{ mcomChargeId: paidChargeId }] : []),
          ],
          relations: ['order'],
        });
        if (existingPayment) {
          const existingCoupon = await this.couponRepository.findOne({
            where: { order: { id: (existingPayment as any).order?.id } },
          });
          if (existingCoupon) return this.toCustomerCoupon(existingCoupon);
        }
      } catch {
        // Fall through to the compensating refund.
      }

      this.logger.error(
        `Database transaction failed for coupon purchase after payment was captured. Initiating compensating refund.`,
        dbErr,
      );
      await this.refundCouponPaymentOnFailure(
        paidChargeId || verification.transactionId || dto.transactionId,
        amount,
      );
      throw new InternalServerErrorException(
        'An error occurred while creating your coupon. If your account was charged, a refund has been initiated.',
      );
    }
  }

  async initiateCouponReload(
    code: string,
    dto: {
      amount: number;
      paymentMethod: string;
      returnUrl?: string;
      cancelUrl?: string;
    },
    userId: string,
  ) {
    this.assertLegacyCouponProductsDisabled();
    const coupon = await this.findCouponByCode(code);
    const metadata = (coupon.metadata ?? {}) as Record<string, any>;
    if (metadata.buyerId !== userId) {
      throw new ForbiddenException('This coupon does not belong to you.');
    }
    const product = await this.couponProductRepository.findOne({
      where: { id: metadata.couponProductId },
      relations: ['user'],
    });
    if (!product?.allowReloading) {
      throw new BadRequestException('This coupon cannot be reloaded.');
    }
    const amount = Number(dto.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Enter a valid reload amount.');
    }
    const method = this.normalizeCouponPaymentMethod(dto.paymentMethod);
    this.validateCouponProductAmount(product, amount);
    this.validateReloadAmountLimit(product, amount);
    const paymentMetadata = {
      reference: `coupon-reload-${coupon.id}-${userId}`,
      userId,
      idempotencyKey: `coupon-reload-${coupon.id}-${userId}-${crypto.randomUUID()}`,
      description: `MCOM Mall coupon reload — ${product.name}`,
      intent: 'PURCHASE',
      splits: this.paymentProviderService.buildSellerSplits(amount, {
        userId: product.user.id,
        centralUserId: product.user.centralUserId,
        externalId: `user:${product.user.id}`,
      }),
      returnUrl: dto.returnUrl,
      cancelUrl: dto.cancelUrl,
      localContext: {
        purpose: 'COUPON_RELOAD',
        userId,
        couponId: coupon.id,
        code: coupon.code,
        amount,
      },
    };

    const centralUserId = await this.getCentralUserId(userId);
    const initiated = await this.paymentOrchestrator.initiate({
      rail: method,
      amount,
      currency: 'GBP',
      payer: { mallUserId: userId, centralUserId },
      metadata: paymentMetadata,
      reference: paymentMetadata.reference,
      idempotencyKey: paymentMetadata.idempotencyKey,
      walletIdempotencyKey: this.paymentProviderService.buildWalletKey(
        'coupon-reload-hold',
        coupon.id,
        userId,
        paymentMetadata.idempotencyKey,
      ),
      walletHoldMetadata: {
        purpose: 'COUPON',
        couponId: coupon.id,
        userId,
      },
      description: `MCOM Mall coupon reload — ${product.name}`,
      intent: 'PURCHASE',
      splits: paymentMetadata.splits,
      walletMode: 'hold',
    });

    if (initiated.rail === 'mcom_wallet') {
      return {
        provider: method,
        transactionId: initiated.holdId,
        holdId: initiated.holdId,
        expiresAt: initiated.expiresAt,
        amount,
      };
    }
    if (initiated.rail === 'stripe') {
      return {
        provider: method,
        clientSecret: initiated.clientSecret,
        amount,
      };
    }
    return {
      provider: method,
      orderId: initiated.orderId,
      approvalUrl: initiated.approvalUrl,
      amount,
    };
  }

  async verifyAndCompleteCouponReload(
    code: string,
    dto: {
      amount: number;
      paymentProvider: string;
      transactionId: string;
    },
    userId: string,
  ): Promise<any> {
    this.assertLegacyCouponProductsDisabled();
    const coupon = await this.findCouponByCode(code);
    const metadata = (coupon.metadata ?? {}) as Record<string, any>;
    if (metadata.buyerId !== userId) {
      throw new ForbiddenException('This coupon does not belong to you.');
    }
    const product = await this.couponProductRepository.findOne({
      where: { id: metadata.couponProductId },
      relations: ['user'],
    });
    if (!product?.allowReloading) {
      throw new BadRequestException('This coupon cannot be reloaded.');
    }
    const amount = Number(dto.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Enter a valid reload amount.');
    }
    this.validateReloadAmountLimit(product, amount);
    const method = this.normalizeCouponPaymentMethod(dto.paymentProvider);
    const expectedSplits = this.paymentProviderService.buildSellerSplits(
      amount,
      {
        userId: product.user.id,
        centralUserId: product.user.centralUserId,
        externalId: `user:${product.user.id}`,
      },
    );
    const verification = await this.verifyCouponPayment(
      method,
      dto.transactionId,
      amount,
      userId,
      `coupon-reload-${coupon.id}-${userId}`,
      {
        intent: 'PURCHASE',
        splits: expectedSplits,
        localContext: {
          purpose: 'COUPON_RELOAD',
          userId,
          code,
          amount,
        },
      },
    );
    const paymentReference = verification.transactionId || dto.transactionId;
    const paidChargeId = verification.chargeId;
    const paidProviderRef = verification.providerRef;
    const paidFeeMinor = verification.feeMinor;
    const paidNetMinor = verification.netMinor;

    const existingPayment = await this.orderPaymentRepository.findOne({
      where: [
        { transactionId: paymentReference },
        ...(paidChargeId ? [{ mcomChargeId: paidChargeId }] : []),
      ],
    });
    if (existingPayment) return this.toCustomerCoupon(coupon);

    try {
      return await this.dataSource.transaction(async (manager) => {
      const paymentRepo = manager.getRepository(OrderPayment);
      const orderRepo = manager.getRepository(Order);
      const couponRepo = manager.getRepository(Coupon);

      // Serialise browser confirmation and the MCOM Pay webhook for the same
      // user so one reload payment is only ever applied once.
      await manager.findOne(User, {
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });
      const reusedPayment = await paymentRepo.findOne({
        where: [
          { transactionId: paymentReference },
          ...(paidChargeId ? [{ mcomChargeId: paidChargeId }] : []),
        ],
      });
      if (reusedPayment) return this.toCustomerCoupon(coupon);

      const payment = await paymentRepo.save(
        paymentRepo.create({
          user: { id: userId } as User,
          amount,
          currency: 'GBP',
          transactionId: paymentReference,
          paymentMethod: method,
          mcomChargeId: paidChargeId,
          providerRef: paidProviderRef,
          feeMinor: paidFeeMinor,
          netMinor: paidNetMinor,
          status: 'paid',
        }),
      );
      const order = await orderRepo.save(
        orderRepo.create({
          user: { id: userId } as User,
          total: amount,
          payment,
          status: OrderStatus.COMPLETED,
        }),
      );

      await this.paymentProviderService.allocateCharge(
        {
          mcomChargeId: paidChargeId || `wallet:${paymentReference}`,
          purpose: 'COUPON',
          entityType: 'order',
          entityId: order.id,
          userId,
          amountMinor: String(Math.round(Number(amount) * 100)),
          currency: 'GBP',
        },
        manager,
      );

      // Lock the coupon row before changing its balance so a reload and a
      // redemption cannot overwrite each other.
      const lockedCoupon = await manager.findOne(Coupon, {
        where: { id: coupon.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lockedCoupon) throw new NotFoundException('Coupon not found.');

      const lockedMetadata = (lockedCoupon.metadata ?? {}) as Record<
        string,
        any
      >;
      const currentBalance = Number(
        lockedMetadata.balance ?? lockedCoupon.discountValue ?? 0,
      );
      const nextBalance = roundMoney(currentBalance + amount);
      lockedCoupon.discountValue = nextBalance;
      lockedCoupon.metadata = {
        ...lockedMetadata,
        balance: nextBalance,
        lastReloadAt: new Date().toISOString(),
      };
      const saved = await couponRepo.save(lockedCoupon);
      return this.toCustomerCoupon(saved);
      });
    } catch (dbErr) {
      // Concurrent completion already applied this reload payment.
      try {
        const existingPayment = await this.orderPaymentRepository.findOne({
          where: [
            { transactionId: paymentReference },
            ...(paidChargeId ? [{ mcomChargeId: paidChargeId }] : []),
          ],
        });
        if (existingPayment) return this.toCustomerCoupon(coupon);
      } catch {
        // Fall through to the compensating refund.
      }

      this.logger.error(
        `Database transaction failed for coupon reload after payment was captured. Initiating compensating refund.`,
        dbErr,
      );
      await this.refundCouponPaymentOnFailure(
        paidChargeId || verification.transactionId || dto.transactionId,
        amount,
      );
      throw new InternalServerErrorException(
        'An error occurred while reloading your coupon. If your account was charged, a refund has been initiated.',
      );
    }
  }

  private async refundCouponPaymentOnFailure(
    reference: string,
    amount: number,
  ): Promise<void> {
    try {
      await this.paymentOrchestrator.refundCharge(
        reference,
        amount,
        'MCOM Mall coupon purchase failed',
      );
    } catch (refundErr) {
      this.logger.error(
        `Compensating refund also failed for coupon transaction ${reference}: ${refundErr.message}`,
      );
    }
  }

  async findPurchasedCouponsForUser(userId: string): Promise<any[]> {
    const coupons = await this.couponRepository
      .createQueryBuilder('coupon')
      .leftJoinAndSelect('coupon.business', 'business')
      .where("coupon.metadata ->> 'buyerId' = :userId", { userId })
      .orderBy('coupon.created_at', 'DESC')
      .getMany();
    return coupons.map((coupon) => this.toCustomerCoupon(coupon));
  }

  private async findPurchasedCouponForBuyer(
    userId: string,
  ): Promise<Coupon | null> {
    return this.couponRepository
      .createQueryBuilder('coupon')
      .where("coupon.metadata ->> 'buyerId' = :userId", { userId })
      .orderBy('coupon.created_at', 'DESC')
      .getOne();
  }

  private toCustomerCoupon(coupon: Coupon): any {
    const metadata = (coupon.metadata ?? {}) as Record<string, any>;
    const balance = Number(metadata.balance ?? coupon.discountValue ?? 0);
    return {
      ...coupon,
      initialValue: Number(metadata.initialValue ?? coupon.discountValue ?? 0),
      balance,
      couponProduct: metadata.couponProductId
        ? {
            id: metadata.couponProductId,
            name: metadata.couponProductName ?? coupon.title,
            allowReloading: true,
            backgroundImage: metadata.backgroundImage ?? null,
            textColor: metadata.textColor ?? null,
          }
        : null,
      buyer: { id: metadata.buyerId ?? null },
      owner: coupon.business?.user ? { id: coupon.business.user.id } : null,
    };
  }

  private generateCouponCode(): string {
    return `CPN-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  }
}

function roundMoney(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}
